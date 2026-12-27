// Sketchfab (https://sketchfab.com): downloadable models. Search is public; downloads need the user's API token.
const fs = require('fs'), path = require('path');
const { execFile } = require('child_process');
const { sceneHtml } = require('./polyhaven');
const API = 'https://api.sketchfab.com/v3';

const safeUid = uid => { if (!/^[a-f0-9]{32}$/i.test(uid || '')) throw new Error('Invalid model uid: use one returned by sketchfab_search'); return uid; };
// Signed archives and thumbnails only; the token is never sent to these hosts
const fileHost = url => {
  const u = new URL(url);
  return u.protocol === 'https:' && (/(^|\.)sketchfab\.com$/.test(u.hostname) || /^sketchfab[\w.-]*\.amazonaws\.com$/.test(u.hostname));
};

module.exports = ({ app, ipcMain, safeStorage }) => {
  const keyFile = () => path.join(app.getPath('userData'), 'sketchfab.key');
  // Stored encrypted with the Windows account (DPAPI)
  const readKey = () => { try { return safeStorage.decryptString(fs.readFileSync(keyFile())); } catch { return ''; } };

  async function api(p, token) {
    const res = await fetch(API + p, { headers: token ? { authorization: 'Token ' + token } : {}, signal: AbortSignal.timeout(60000) });
    if (res.status === 401) throw new Error('Sketchfab rejected the API token');
    if (res.status === 403) throw new Error('Sketchfab does not allow this account to download that model');
    if (res.status === 429) throw new Error('Sketchfab rate limit reached: wait a moment');
    if (!res.ok) throw new Error('Sketchfab answered ' + res.status);
    return res.json();
  }
  async function file(url) {
    if (!fileHost(url)) throw new Error('Unexpected download host');
    const res = await fetch(url, { signal: AbortSignal.timeout(300000) });
    if (!res.ok) throw new Error('Download failed: ' + res.status);
    return Buffer.from(await res.arrayBuffer());
  }
  // Windows includes bsdtar, which reads zip files and refuses paths with ".."
  const unzip = (zip, dir) => new Promise((ok, fail) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', dir], e => e ? fail(new Error('Could not unzip the model')) : ok()));

  async function fetchModel(uid, dir, token) {
    for (const name of ['model.glb', 'scene.gltf']) if (fs.existsSync(path.join(dir, name))) return name;
    const links = await api(`/models/${uid}/download`, token);
    const tmp = dir + '.part';
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    try {
      let name = 'model.glb';
      if (links.glb?.url) {
        const data = await file(links.glb.url);
        if (data.toString('ascii', 0, 4) !== 'glTF') throw new Error('The download is not a GLB file');
        fs.writeFileSync(path.join(tmp, name), data);
      } else {
        if (!links.gltf?.url) throw new Error('This model has no glTF download');
        const zip = path.join(tmp, 'model.zip');
        fs.writeFileSync(zip, await file(links.gltf.url));
        await unzip(zip, tmp);
        fs.rmSync(zip);
        name = 'scene.gltf';
        if (!fs.existsSync(path.join(tmp, name))) throw new Error('The archive has no scene.gltf');
      }
      fs.rmSync(dir, { recursive: true, force: true });
      fs.renameSync(tmp, dir);
      return name;
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }

  const ops = {
    status: () => ({ saved: !!readKey() }),
    async saveKey({ key = '' }) {
      key = key.trim();
      if (!/^[\w-]{16,200}$/.test(key)) throw new Error('That does not look like an API token');
      if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows encryption is not available');
      const me = await api('/me', key);
      fs.writeFileSync(keyFile(), safeStorage.encryptString(key));
      return { saved: true, user: me.displayName || me.username };
    },
    removeKey: () => { fs.rmSync(keyFile(), { force: true }); return { saved: false }; },
    async search({ query = '', limit = 20 }) {
      const q = new URLSearchParams({ type: 'models', downloadable: 'true', q: query, count: String(Math.max(1, Math.min(limit, 24))) });
      const { results } = await api('/search?' + q);
      return { source: 'Sketchfab', assets: results.map(m => ({ uid: m.uid, name: m.name, author: m.user?.displayName || m.user?.username, license: m.license?.label, faces: m.faceCount })) };
    },
    async preview({ uid }) {
      const info = await api('/models/' + safeUid(uid));
      const images = [...(info.thumbnails?.images || [])].sort((a, b) => a.width - b.width);
      const image = images.find(i => i.width >= 400) || images.at(-1);
      if (!image) throw new Error('This model has no thumbnail');
      return { image: (await file(image.url)).toString('base64'), mimeType: 'image/jpeg' };
    },
    async download({ folder, uid, motion = true, transparent = false, color = '#1b2233', compose = false }) {
      safeUid(uid);
      if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('color must look like #1b2233');
      const token = readKey();
      if (!token) throw new Error('Save your Sketchfab API token first (Settings / Ajustes window)');
      const info = await api('/models/' + uid);
      const credit = `"${info.name}" by ${info.user?.displayName || info.user?.username} (${info.license?.label || 'see license'}) https://sketchfab.com/3d-models/${uid}`.replace(/[<>]|--/g, ' ');
      const name = await fetchModel(uid, path.join(folder, 'sketchfab', uid), token);
      const model = `sketchfab/${uid}/${name}`;
      if (compose) return { kind: 'asset', src: model, credit };
      const scene = `sketchfab_${uid}${transparent ? '_overlay' : ''}.html`;
      fs.writeFileSync(path.join(folder, scene), sceneHtml({ type: 'models', src: model, motion, transparent, color, credit }));
      return { kind: 'scene', file: scene, model, credit };
    },
  };
  ipcMain.handle('sketchfab', async (_, { op, args }) => {
    if (!Object.hasOwn(ops, op)) throw new Error('Unknown operation');
    return ops[op](args || {});
  });
};
