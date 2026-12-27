// Shared professional stage for ThreeFrame scenes. Everything is a pure function of time.
// Scenes import it as 'app://ed/tf_kit.js' (needs "three" and "three/addons/" in the importmap).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { registerCamera } from './tf_fx.js';
export * from './tf_fx.js';

const BASE = { exposure: 1, bloom: .15, bloomRadius: .35, bloomThreshold: .9, horizon: '#c9d4df', zenith: '#3d6db5', fogNear: 45, fogFar: 180, sunColor: '#fff2dd', sunIntensity: 2.2, ambient: .35, hdri: null, hdriBackground: false, grade: { saturation: 1.06, contrast: 1.05, warmth: 0, vignette: .16 } };
export const LOOKS = {
  neutro: { bloom: 0, grade: null },
  cine: { grade: { saturation: 1.04, contrast: 1.08, warmth: .03, vignette: .22 }, exposure: .95, bloom: .25, horizon: '#d9a27a', zenith: '#27406e', sunColor: '#ffd9a8' },
  atardecer: { grade: { saturation: 1.1, contrast: 1.05, warmth: .05, vignette: .18 }, exposure: 1.05, bloom: .4, horizon: '#f29c5c', zenith: '#283c78', sunColor: '#ffb066', sunIntensity: 2.6 },
  noche: { grade: { saturation: .95, contrast: 1.1, warmth: -.04, vignette: .28 }, exposure: .9, bloom: .7, bloomThreshold: .7, horizon: '#1b2440', zenith: '#050814', sunColor: '#8fa8ff', sunIntensity: .8, ambient: .15, fogNear: 25, fogFar: 120 },
  estudio: { bloom: .08, horizon: '#2a2d33', zenith: '#0e1014', fogNear: 30, fogFar: 90, ambient: .5 },
};

// "look" lives in the tf-parts block: a preset name or { preset, ...overrides }
export function readLook() {
  let raw = null;
  try { raw = JSON.parse(document.getElementById('tf-parts').textContent).look; } catch {}
  const own = typeof raw === 'string' ? { preset: raw } : raw || {};
  return { ...BASE, ...LOOKS[own.preset || 'cine'], ...own };
}

export async function createStage({ fov = 50 } = {}) {
  const look = readLook(), ratio = window.devicePixelRatio;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look.exposure;
  document.querySelector('#stage').append(renderer.domElement);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, .1, 500);
  scene.background = new THREE.Color(look.horizon);
  scene.fog = new THREE.Fog(look.horizon, look.fogNear, look.fogFar);

  const pmrem = new THREE.PMREMGenerator(renderer);
  if (look.hdri) {
    const hdr = await new RGBELoader().loadAsync(look.hdri);
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    if (look.hdriBackground) scene.background = hdr;
  } else scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;

  scene.add(new THREE.HemisphereLight(look.horizon, 0x4a4035, look.ambient));
  const sun = new THREE.DirectionalLight(look.sunColor, look.sunIntensity);
  sun.position.set(-12, 18, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004;
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 });
  scene.add(sun);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(ratio); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  if (look.bloom > 0) composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), look.bloom, look.bloomRadius, look.bloomThreshold));
  composer.addPass(new OutputPass());
  if (look.grade) composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, saturation: { value: look.grade.saturation ?? 1 }, contrast: { value: look.grade.contrast ?? 1 }, warmth: { value: look.grade.warmth ?? 0 }, vignette: { value: look.grade.vignette ?? 0 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float saturation; uniform float contrast; uniform float warmth; uniform float vignette; varying vec2 u; void main(){ vec4 c = texture2D(tDiffuse, u); vec3 k = mix(vec3(dot(c.rgb, vec3(.2126, .7152, .0722))), c.rgb, saturation); k = (k - .5) * contrast + .5; k += vec3(warmth, 0., -warmth); k *= 1. - vignette * smoothstep(.35, .8, distance(u, vec2(.5))); gl_FragColor = vec4(k, c.a); }'
  }));
  registerCamera(camera);
  // The editor lowers the resolution while playing
  let quality = ratio;
  window.__quality = r => { if (r !== quality) { quality = r; renderer.setPixelRatio(r); composer.setPixelRatio(r); } };

  // Sky dome whose horizon is exactly the fog colour. Add it to the group of the sky part.
  const skyDome = () => new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { horizon: { value: new THREE.Color(look.horizon) }, zenith: { value: new THREE.Color(look.zenith) } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 horizon; uniform vec3 zenith; varying vec3 p; void main(){ gl_FragColor = vec4(mix(horizon, zenith, clamp(p.y / 90., 0., 1.)), 1.); }'
  }));

  return { renderer, scene, camera, sun, look, skyDome, render: () => composer.render(0) };
}

export const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, envMapIntensity: .6, ...extra });
export function mesh(group, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; group.add(m);
  return m;
}

// Soft ground shadow under a vehicle. Add it to the vehicle group (x = length, z = width).
export function contactShadow(vehicle, { x = 3.6, z = 2, y = .1, opacity = .65 } = {}) {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d');
  const fade = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(.6, 'rgba(0,0,0,.6)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x, z), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.userData.tfIgnore = true; vehicle.add(m);
  return m;
}

// Camera damping without state: weighted average of the recent path. fn(time) returns a new Vector3.
export function smooth(fn, t, lag = .35, samples = 8) {
  const sum = new THREE.Vector3(); let total = 0;
  for (let k = 0; k < samples; k++) { const w = samples - k; sum.addScaledVector(fn(t - lag * k / samples), w); total += w; }
  return sum.divideScalar(total);
}

const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
// Deterministic particles. emitter(time) returns a new Vector3; returns update(t).
export function particles(parent, { emitter, count = 40, size = .16, color = 0xcbb89a, opacity = .55, life = .8, velocity = [-3, 1, 0], spread = .7, grow = 2 }) {
  const geometry = new THREE.SphereGeometry(size, 8, 6);
  const list = Array.from({ length: count }, () => {
    const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, transparent: true, depthWrite: false }));
    parent.add(m); return m;
  });
  return t => list.forEach((m, i) => {
    const age = ((t / life + i / count) % 1 + 1) % 1, birth = t - age * life;
    m.visible = birth >= 0;
    m.position.copy(emitter(birth));
    m.position.x += velocity[0] * age * life + (hash(i) - .5) * spread * age;
    m.position.y += velocity[1] * age * life + (hash(i + 101) - .5) * spread * age;
    m.position.z += velocity[2] * age * life + (hash(i + 202) - .5) * spread * age;
    m.scale.setScalar(.4 + age * grow); m.material.opacity = opacity * (1 - age);
  });
}

// .glb/.gltf ready to put inside a part: longest horizontal side = size, standing on y = 0.
export async function loadModel(url, { size } = {}) {
  const gltf = await new GLTFLoader().loadAsync(url), model = gltf.scene, object = new THREE.Group();
  const box = new THREE.Box3().setFromObject(model), dim = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const k = size ? size / Math.max(dim.x, dim.z, .001) : 1;
  model.scale.multiplyScalar(k);
  model.position.set((model.position.x - center.x) * k, (model.position.y - box.min.y) * k, (model.position.z - center.z) * k);
  model.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  object.add(model);
  const mixer = gltf.animations.length ? new THREE.AnimationMixer(model) : null;
  const clips = gltf.animations.map(a => a.name);
  let playing = null;
  // clip = name (or part of the name) of the animation; default: the first one
  const update = (t, clip) => {
    if (!mixer) return;
    const next = (clip && gltf.animations.find(a => a.name.toLowerCase().includes(clip.toLowerCase()))) || gltf.animations[0];
    if (next !== playing) { mixer.stopAllAction(); mixer.clipAction(next).play(); playing = next; }
    mixer.setTime(Math.max(0, t));
  };
  update(0);
  return { object, clips, update };
}
