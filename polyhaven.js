// Poly Haven (https://polyhaven.com): CC0 assets through the public API. "Powered by Poly Haven"
const fs = require('fs'), path = require('path');
const HEADERS = { 'user-agent': 'ThreeFrameEditor/1.0 (github.com/AstraxOf)' };
const HOSTS = ['api.polyhaven.com', 'dl.polyhaven.org', 'cdn.polyhaven.com'];
const TYPES = ['hdris', 'textures', 'models'];

async function get(url) {
  if (!HOSTS.includes(new URL(url).hostname)) throw new Error('Unexpected download host');
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(180000) });
  if (!res.ok) throw new Error('Poly Haven answered ' + res.status);
  return res;
}
const api = async p => (await get('https://api.polyhaven.com' + p)).json();
const safeId = id => { if (!/^[\w-]+$/.test(id || '')) throw new Error('Invalid asset id'); return id; };

async function save(url, dir, name) {
  const file = path.resolve(dir, name);
  if (!file.startsWith(path.resolve(dir) + path.sep)) throw new Error('Invalid file name');
  if (fs.existsSync(file)) return file;
  const data = Buffer.from(await (await get(url)).arrayBuffer());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  return file;
}

function shrink(file, width) {
  const img = require('electron').nativeImage.createFromPath(file);
  if (img.getSize().width > width) fs.writeFileSync(file, img.resize({ width, quality: 'best' }).toJPEG(90));
}
// A scene the editor can seek: it starts drawing only once its assets are loaded
function sceneHtml({ type, src, motion, transparent, color, credit = 'Powered by Poly Haven' }) {
  const setup = type === 'hdris'
    ? `const map = await new THREE.TextureLoader().loadAsync(${JSON.stringify(src)});
map.colorSpace = THREE.SRGBColorSpace; map.mapping = THREE.EquirectangularReflectionMapping;
scene.background = map; camera.fov = 75; camera.updateProjectionMatrix();
const frame = s => { const a = ${motion ? 's * .12' : '0'}; camera.lookAt(Math.sin(a), 0, -Math.cos(a)); };`
    : `const { scene: model } = await new GLTFLoader().loadAsync(${JSON.stringify(src)});
const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
model.position.sub(center); scene.add(model);
${transparent ? '' : `scene.background = new THREE.Color(${JSON.stringify(color)});`}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, .8));
const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(3, 5, 4); scene.add(sun);
const radius = Math.max(size.length() / 2, .01), far = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2 * camera.aspect) * 1.1;
camera.near = far / 100; camera.far = far * 10; camera.updateProjectionMatrix();
const frame = s => { const a = .6 + ${motion ? 's * .5' : '0'}; camera.position.set(Math.sin(a) * far, far * .3, Math.cos(a) * far); camera.lookAt(0, 0, 0); };`;
  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8">
<style>html,body{margin:0;background:transparent}#stage{width:100vw;height:100vh}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}</script>
</head><body><div id="stage"></div><!-- ${credit} -->
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio); renderer.setSize(innerWidth, innerHeight);
document.querySelector('#stage').append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, .1, 1000);
${setup}
const animate = () => { requestAnimationFrame(animate); frame(performance.now() / 1000); renderer.render(scene, camera); };
animate();
</script></body></html>`;
}

module.exports = ({ ipcMain }) => {
  const ops = {
    async search({ type, query = '', limit = 20 }) {
      if (!TYPES.includes(type)) throw new Error('type must be hdris, textures or models');
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const all = Object.entries(await api('/assets?type=' + type))
        .filter(([id, a]) => { const text = [id, a.name, ...(a.tags || []), ...(a.categories || [])].join(' ').toLowerCase(); return words.every(w => text.includes(w)); })
        .sort((a, b) => b[1].download_count - a[1].download_count);
      return { source: 'Poly Haven (CC0)', found: all.length, assets: all.slice(0, Math.min(limit, 50)).map(([id, a]) => ({ id, name: a.name, categories: a.categories })) };
    },
    async preview({ id }) {
      const info = await api('/info/' + safeId(id));
      const res = await get(info.thumbnail_url.replace('format=webp', 'format=png'));
      return { image: Buffer.from(await res.arrayBuffer()).toString('base64'), mimeType: 'image/png' };
    },
    // Downloads into <folder>/polyhaven/<id>/ and returns what the editor should load
    async download({ folder, id, resolution = '1k', sky = '2k', motion = true, transparent = false, color = '#1b2233', compose = false }) {
      safeId(id);
      if (!['1k', '2k', '4k'].includes(resolution)) throw new Error('resolution must be 1k, 2k or 4k');
      if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('color must look like #1b2233');
      const info = await api('/info/' + id), files = await api('/files/' + id), type = TYPES[info.type];
      const dir = path.join(folder, 'polyhaven', id);
      if (type === 'textures' && compose) {
        const src = {};
        for (const [key, names] of Object.entries({ color: ['Diffuse', 'diffuse', 'col1'], normal: ['nor_gl'], roughness: ['Rough', 'rough'], ao: ['AO', 'ao'] })) {
          const url = names.map(n => files[n]?.[resolution]?.jpg?.url).find(Boolean);
          if (!url) continue;
          await save(url, dir, `${id}_${key}_${resolution}.jpg`);
          src[key] = `polyhaven/${id}/${id}_${key}_${resolution}.jpg`;
        }
        if (!src.color) throw new Error('This texture has no colour image at that resolution');
        return { kind: 'asset', src, credit: 'Poly Haven (CC0)' };
      }
      if (type === 'textures') {
        const map = files.Diffuse || files.diffuse || files.col1;
        if (!map?.[resolution]?.jpg) throw new Error('This texture has no colour image at that resolution');
        return { kind: 'image', file: await save(map[resolution].jpg.url, dir, `${id}_${resolution}.jpg`) };
      }
      let src, width;
      if (type === 'hdris' && compose) {
        const size = sky === '4k' ? '4k' : '2k', hdr = files.hdri?.[size]?.hdr;
        if (!hdr) throw new Error('No .hdr at that resolution');
        await save(hdr.url, dir, id + '_' + size + '.hdr');
        return { kind: 'asset', src: `polyhaven/${id}/${id}_${size}.hdr`, credit: 'Poly Haven (CC0)' };
      }
      if (type === 'hdris') {
        width = sky === '4k' ? 4096 : 2048;
        const old = path.join(dir, id + '.jpg');
        if (fs.existsSync(old) && require('electron').nativeImage.createFromPath(old).getSize().width < width) fs.rmSync(old);
        shrink(await save(files.tonemapped.url, dir, id + '.jpg'), width);
        src = `polyhaven/${id}/${id}.jpg`;
      } else {
        const gltf = files.gltf?.[resolution]?.gltf;
        if (!gltf) throw new Error('No glTF at that resolution');
        for (const [name, f] of Object.entries(gltf.include || {})) await save(f.url, path.join(dir, resolution), name);
        await save(gltf.url, path.join(dir, resolution), id + '.gltf');
        src = `polyhaven/${id}/${resolution}/${id}.gltf`;
      }
      if (compose) return { kind: 'asset', src, credit: 'Poly Haven (CC0)' };
      const name = `polyhaven_${id}${transparent ? '_overlay' : ''}.html`;
      fs.writeFileSync(path.join(folder, name), sceneHtml({ type, src, motion, transparent, color }));
      return { kind: 'scene', file: name, width };
    },
  };
  ipcMain.handle('polyhaven', async (_, { op, args }) => {
    if (!Object.hasOwn(ops, op)) throw new Error('Unknown operation');
    return ops[op](args);
  });
};
module.exports.sceneHtml = sceneHtml;
