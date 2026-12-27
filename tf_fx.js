// Quality tools for scenes: instancing, PBR, reflections, light beams, natural motion and quality checks.
// Everything is a pure function of time. Imported through 'app://ed/tf_kit.js'.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

// Many copies in one draw call. place(dummy, i, random, t) sets position, rotation and scale.
export function instanced(parent, geometry, material, count, place) {
  const mesh = new THREE.InstancedMesh(geometry, material, count), dummy = new THREE.Object3D();
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  const update = (t = 0) => {
    for (let i = 0; i < count; i++) {
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      place(dummy, i, k => hash(i * 31 + k), t);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0); parent.add(mesh);
  return { mesh, update };
}

// PBR material from the maps returned by polyhaven_add({ compose: true }) on a texture
export async function pbr(maps, { repeat = 1, ...extra } = {}) {
  const load = async (url, color) => {
    if (!url) return null;
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 8;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const [map, normalMap, roughnessMap, aoMap] = await Promise.all([load(maps.color, true), load(maps.normal), load(maps.roughness), load(maps.ao)]);
  return new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, aoMap, roughness: 1, ...extra });
}

// Emissive material: the bloom of the look makes it glow
export const glow = (color, intensity = 2.5) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity });

// Flat mirror floor (wet street, water, showroom). Costs a second render of the scene: use one at most.
export function reflectiveFloor(parent, { width = 40, depth = 40, y = .02, color = 0x14181f, strength = .35 } = {}) {
  const geometry = new THREE.PlaneGeometry(width, depth), ratio = window.devicePixelRatio;
  const mirror = new Reflector(geometry, { textureWidth: innerWidth * ratio, textureHeight: innerHeight * ratio, color: 0x889099, clipBias: .003 });
  const tint = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: .5, transparent: true, opacity: 1 - strength, depthWrite: false }));
  tint.receiveShadow = true;
  for (const [o, lift] of [[mirror, 0], [tint, .003]]) { o.rotation.x = -Math.PI / 2; o.position.y = y + lift; parent.add(o); }
  return { mirror, tint };
}

// Visible light shaft (headlight, lamp, sun ray). A light imitation, not a real volumetric simulation.
export function lightBeam(parent, { from, to, radius = 1.2, color = 0xfff0c8, intensity = .35 }) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), length = a.distanceTo(b);
  const geometry = new THREE.CylinderGeometry(radius * .08, radius, length, 32, 1, true).translate(0, -length / 2, 0);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color(color) }, intensity: { value: intensity }, length_: { value: length } },
    vertexShader: 'uniform float length_; varying vec3 n; varying vec3 v; varying float k; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = -p.xyz; k = clamp(-position.y / length_, 0., 1.); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 color; uniform float intensity; varying vec3 n; varying vec3 v; varying float k; void main(){ float soft = pow(abs(dot(normalize(n), normalize(v))), 2.); gl_FragColor = vec4(color, intensity * soft * (1. - k)); }'
  });
  const beam = new THREE.Mesh(geometry, material);
  beam.position.copy(a); beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), b.sub(a).normalize());
  beam.userData.tfIgnore = true; parent.add(beam);
  return beam;
}

// Smooth route through keyframes [[time, x, y, z], ...]: eases in at the start and out at the end.
export function track(keys) {
  const t = keys.map(k => k[0]), p = keys.map(k => new THREE.Vector3(k[1], k[2], k[3]));
  const m = p.map((_, i) => i && i < p.length - 1 ? p[i + 1].clone().sub(p[i - 1]).divideScalar(t[i + 1] - t[i - 1]) : new THREE.Vector3());
  return time => {
    if (time <= t[0]) return p[0].clone();
    if (time >= t[t.length - 1]) return p[p.length - 1].clone();
    const i = t.findIndex(v => v > time) - 1, d = t[i + 1] - t[i], u = (time - t[i]) / d, u2 = u * u, u3 = u2 * u;
    return p[i].clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(m[i], (u3 - 2 * u2 + u) * d)
      .addScaledVector(p[i + 1], -2 * u3 + 3 * u2).addScaledVector(m[i + 1], (u3 - u2) * d);
  };
}

// Moves a loaded character or vehicle along a route, facing where it goes. pace = meters per second
// that the walk animation covers, so the feet do not slide. forward = turn (radians) if the model faces elsewhere.
export function follow(object, route, t, { model, clip, idle, pace = 1.4, forward = 0 } = {}) {
  object.position.copy(route(t));
  const speed = route(t + .05).distanceTo(route(t - .05)) / .1;
  for (let back = 0; back <= t + .5; back += .1) {   // last moment it moved, so it keeps facing that way when stopped
    const d = route(t - back + .1).sub(route(t - back));
    if (Math.hypot(d.x, d.z) > .002) { object.rotation.y = Math.atan2(d.x, d.z) + forward; break; }
  }
  if (!model) return;
  if (speed < .05 && idle) return model.update(t, idle);
  let distance = 0;
  for (let s = 0; s < t; s += .05) distance += route(Math.min(t, s + .05)).distanceTo(route(s));
  model.update(distance / pace, clip);
}

// ---------- Quality checks: the editor samples these and rejects broken scenes ----------
const solids = [];
// Declare every character, vehicle and large prop. touch: true allows contact with others.
export function solid(object, { name = 'object ' + (solids.length + 1), ground = 0, float = false, touch = false, maxSpeed = 30 } = {}) {
  solids.push({ object, name, ground, float, touch, maxSpeed });
  return object;
}
function boxOf(object) {
  const box = new THREE.Box3(), one = new THREE.Box3();
  object.updateWorldMatrix(true, true);
  const visit = o => {
    if (!o.visible || o.userData.tfIgnore) return;
    if (o.isMesh) {
      if (o.isSkinnedMesh || o.isInstancedMesh) { o.computeBoundingBox(); one.copy(o.boundingBox); }
      else { o.geometry.computeBoundingBox(); one.copy(o.geometry.boundingBox); }
      box.union(one.applyMatrix4(o.matrixWorld));
    }
    o.children.forEach(visit);
  };
  visit(object);
  return box;
}
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
export function registerCamera(camera) {
  window.__tfCheck = () => ({
    camera: { pos: camera.position.toArray(), rot: camera.quaternion.toArray() },
    solids: solids.filter(s => shown(s.object)).map(s => {
      const box = boxOf(s.object), { object, ...options } = s;
      return { ...options, id: solids.indexOf(s), min: box.min.toArray(), max: box.max.toArray(), pos: object.getWorldPosition(new THREE.Vector3()).toArray(), rot: object.getWorldQuaternion(new THREE.Quaternion()).toArray(), empty: box.isEmpty() };
    }).filter(s => !s.empty),
  });
}
