// Builds a whole scene from the small JSON description used by Lite mode (see lite.js).
// The model only describes objects and cameras; all the Three.js code lives here.
import * as THREE from 'three';
import { createStage, mat, mesh, contactShadow, smooth, track, glow } from 'app://ed/tf_kit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export async function build() {
  const spec = JSON.parse(document.getElementById('tf-spec').textContent);
  const stage = await createStage();
  const { scene, camera, sun } = stage;
  scene.add(sun.target);
  const T = spec.segundos;

  const box = (g, w, h, d, m, x = 0, y = 0, z = 0) => mesh(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const cyl = (g, a, b, h, m, x = 0, y = 0, z = 0, n = 20) => mesh(g, new THREE.CylinderGeometry(a, b, h, n), m, x, y, z);
  const ball = (g, r, m, x = 0, y = 0, z = 0) => mesh(g, new THREE.SphereGeometry(r, 24, 16), m, x, y, z);
  const cone = (g, r, h, m, x = 0, y = 0, z = 0, n = 20) => mesh(g, new THREE.ConeGeometry(r, h, n), m, x, y, z);
  const paint = c => mat(c, { metalness: .5, roughness: .3, envMapIntensity: 1.1 });
  const dark = mat('#15171b'), glassM = mat('#16222e', { metalness: .8, roughness: .1, envMapIntensity: 1.3 });

  // every builder draws an object standing on y = 0, facing +x
  const MAKE = {
    caja: (g, c) => box(g, 1.5, 1.5, 1.5, mat(c), 0, .75),
    esfera: (g, c) => ball(g, 1, mat(c, { roughness: .4 }), 0, 1),
    cilindro: (g, c) => cyl(g, .8, .8, 2, mat(c), 0, 1),
    cono: (g, c) => cone(g, 1, 2, mat(c), 0, 1),
    piramide: (g, c) => cone(g, 1.4, 1.8, mat(c), 0, .9, 0, 4),
    toro: (g, c) => mesh(g, new THREE.TorusGeometry(1, .3, 16, 48), paint(c), 0, 1.3, 0),
    estrella: (g, c) => mesh(g, new THREE.OctahedronGeometry(.6), glow(c, 2), 0, .6, 0),
    carro(g, c, wheels) {
      const m = paint(c);
      box(g, 4.2, .6, 1.8, m, 0, .68); box(g, 1.3, .2, 1.75, m, 1.35, 1.05); box(g, 2, .6, 1.6, glassM, -.3, 1.25); box(g, 1.3, .12, 1.64, m, -.35, 1.58);
      box(g, .35, .08, 1.8, m, -1.95, 1.2);
      for (const z of [-.6, .6]) { box(g, .08, .18, .4, glow('#fff2c0', 1.2), 2.11, .75, z); box(g, .08, .18, .4, glow('#ff2a20', 1.2), -2.11, .75, z); }
      for (const x of [-1.35, 1.35]) for (const z of [-.92, .92]) {
        const w = new THREE.Group(); w.position.set(x, .42, z); g.add(w); wheels.push(w);
        cyl(w, .42, .42, .32, dark).rotation.x = Math.PI / 2;
        box(w, .48, .09, .36, mat('#cfd6de', { metalness: .9, roughness: .25 }));
        box(w, .09, .48, .36, mat('#cfd6de', { metalness: .9, roughness: .25 }));
      }
      contactShadow(g, { x: 5, z: 2.6, y: .03 });
    },
    arbol(g, c) { cyl(g, .18, .28, 2, mat('#5a3d28'), 0, 1); for (let i = 0; i < 7; i++) ball(g, .9 + hash(i) * .4, mat(c), (hash(i + 1) - .5) * 1.8, 2.6 + hash(i + 2) * 1.2, (hash(i + 3) - .5) * 1.8); },
    pino(g, c) { cyl(g, .16, .22, 1, mat('#5a3d28'), 0, .5); for (let i = 0; i < 3; i++) cone(g, 1.3 - i * .3, 1.5, mat(c), 0, 1.6 + i * .8); },
    edificio(g, c) { box(g, 4, 10, 4, mat(c), 0, 5); for (let y = 1.2; y < 9.5; y += 1.4) for (let k = -1.3; k <= 1.4; k += .9) { const m = glow(hash(y * 9 + k) > .5 ? '#ffd98a' : '#2a3a55', .8); box(g, .5, .7, .06, m, k, y, 2.01); box(g, .06, .7, .5, m, 2.01, y, k); } },
    casa(g, c) { box(g, 3.4, 2.2, 3, mat(c), 0, 1.1); cone(g, 2.8, 1.5, mat('#8a3b2a'), 0, 2.95, 0, 4).rotation.y = Math.PI / 4; box(g, .06, 1.3, .8, mat('#4a2f1d'), 1.71, .65); },
    persona(g, c, wheels, legs) {
      const skin = mat('#d9a57b');
      ball(g, .24, skin, 0, 1.72); cyl(g, .25, .3, .75, mat(c), 0, 1.1);
      for (const s of [-1, 1]) for (const [y, z, h, m] of [[.75, .14, .75, dark], [1.45, .36, .65, skin]]) { const p = new THREE.Group(); p.position.set(0, y, s * z); g.add(p); cyl(p, .09, .08, h, m, 0, -h / 2); legs.push({ p, s: z < .2 ? s : -s }); }
      contactShadow(g, { x: 1.2, z: 1.2, y: .03 });
    },
    montana(g, c) { cone(g, 22, 18, mat(c), 0, 9, 0, 32); cone(g, 6.7, 5.5, mat('#f3f5f8'), 0, 15.3, 0, 32); },
    roca(g, c) { const r = mesh(g, new THREE.DodecahedronGeometry(1), mat(c, { flatShading: true }), 0, .6, 0); r.scale.set(1.3, .75, 1); },
    nube(g, c) { for (let i = 0; i < 6; i++) ball(g, .9 + hash(i + 5), mat(c, { emissive: c, emissiveIntensity: .25 }), (i - 2.5) * 1.1, hash(i) * .6, hash(i + 9)); },
    avion(g, c) { const m = paint(c); cyl(g, .45, .25, 5, m, 0, 1).rotation.z = -Math.PI / 2; cone(g, .45, 1, m, 3, 1).rotation.z = -Math.PI / 2; box(g, 1.2, .1, 6, m, 0, 1); box(g, .7, .08, 2.4, m, -2.2, 1.1); box(g, .7, 1.2, .08, m, -2.2, 1.7); },
    cohete(g, c) { const m = paint(c); cyl(g, .7, .7, 4, mat('#e9ecf0'), 0, 2.6); cone(g, .7, 1.6, m, 0, 5.4); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; box(g, .7, 1.2, .1, m, Math.cos(a) * .9, 1.1, -Math.sin(a) * .9).rotation.y = a; } cone(g, .5, 1.4, glow('#ff8a1e', 3), 0, -.1).rotation.x = Math.PI; },
    barco(g, c) { box(g, 5, .9, 1.8, paint(c), 0, .45); cone(g, .9, 1.6, paint(c), 3.3, .45, 0, 4).rotation.z = -Math.PI / 2; box(g, 1.8, .9, 1.3, mat('#eef0f3'), -.8, 1.35); cyl(g, .25, .25, .9, dark, -.8, 2.2); },
    farol(g, c) { cyl(g, .08, .12, 3.6, mat('#777d86'), 0, 1.8); box(g, .5, .3, .5, glow(c, 2), 0, 3.7); },
    torii(g, c) { const m = mat(c, { roughness: .5 }); for (const z of [-4.5, 4.5]) cyl(g, .28, .34, 6, m, 0, 3, z); box(g, .35, .4, 10.4, m, 0, 4.8); box(g, .6, .45, 11.4, dark, 0, 5.9); },
    carretera(g) { box(g, 300, .1, 9, mat('#303238'), 0, .02); for (const z of [-4.2, 4.2]) box(g, 300, .02, .16, mat('#e8e8e8'), 0, .09, z); for (let x = -148; x < 150; x += 5) box(g, 2.4, .02, .18, mat('#f2c14e'), x, .09); },
    texto(g, c, wheels, legs, o) {
      const k = document.createElement('canvas'); k.width = 1024; k.height = 256;
      const x = k.getContext('2d'); x.font = 'bold 130px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 14; x.strokeStyle = '#000'; x.fillStyle = c;
      x.strokeText(o.texto || '', 512, 128, 990); x.fillText(o.texto || '', 512, 128, 990);
      const tex = new THREE.CanvasTexture(k); tex.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false })); s.scale.set(8, 2, 1); s.position.y = 3; g.add(s);
    },
  };

  const TF = window.TF;
  // ----- background: sky and ground -----
  {
    const g = new THREE.Group(); scene.add(g); g.add(stage.skyDome());
    const colors = { pasto: '#5d8a45', asfalto: '#383a40', arena: '#d9bd85', nieve: '#e9eef5', agua: '#1f5f86', piso: '#8b8f97', tierra: '#8a6543' };
    if (spec.suelo !== 'ninguno') {
      const floor = mesh(g, new THREE.PlaneGeometry(600, 600), mat(colors[spec.suelo] || spec.suelo, spec.suelo === 'agua' ? { metalness: .7, roughness: .15 } : {}), 0, -.05, 0);
      floor.rotation.x = -Math.PI / 2;
    }
    TF.part('fondo', g);
  }

  // ----- objects -----
  const placed = {}, obstacles = [], road = spec.objetos.some(o => o.tipo === 'carretera');
  for (const o of spec.objetos) {
    const root = new THREE.Group(); scene.add(root);
    const wheels = [], legs = [], copies = [];
    const n = o.cantidad, gap = o.separacion;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group(); (MAKE[o.tipo] || MAKE.caja)(g, o.color, wheels, legs, o); g.scale.fromArray(o.escala);
      if (n > 1) {
        if (o.disposicion === 'circulo') g.position.set(Math.cos(i / n * Math.PI * 2) * gap, 0, Math.sin(i / n * Math.PI * 2) * gap);
        else if (o.disposicion === 'disperso') { const a = hash(i + 3) * 6.283, r = gap * (1 + Math.sqrt(hash(i + 17)) * Math.sqrt(n)); g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.rotation.y = a; if (road && Math.abs(o.pos[2] + g.position.z) < 9) g.position.z += g.position.z < 0 ? -9 : 9; }
        else if (o.disposicion === 'lados') g.position.set((Math.floor(i / 2) - (n - 1) / 4) * gap, 0, (i % 2 ? 1 : -1) * 13);
        else g.position.set((i - (n - 1) / 2) * gap, 0, 0);
      }
      root.add(g); copies.push(g);
    }
    const from = V(...o.pos);
    const points = o.ruta.length > 1 ? o.ruta : o.mover ? [o.pos, o.mover] : null;
    const a = o.inicio, b = Math.max(o.fin, a + .2);
    const route = points ? track(points.map((p, i) => [a + (b - a) * i / (points.length - 1), ...p])) : () => from.clone();
    const at = time => {
      const p = route(time);
      if (o.flotar) p.y += Math.sin(time * 2) * .35;
      if (o.rebotar) p.y += Math.abs(Math.sin(time * 4)) * 1.5;
      if (o.orbitar) { p.x += Math.cos(time * .9) * o.orbitar; p.z += Math.sin(time * .9) * o.orbitar; }
      return p;
    };
    const update = time => {
      root.position.copy(at(time));
      const d = at(time + .05).sub(at(time - .05)), speed = Math.hypot(d.x, d.z) * 10;
      let yaw = o.giro * Math.PI / 180;
      if (points) {   // face the way it travels, also while stopped
        let dir = d; if (speed < .05) { const q = points[points.length - 1], r = points[points.length - 2]; dir = V(q[0] - r[0], 0, q[2] - r[2]); }
        if (Math.hypot(dir.x, dir.z) > .001) yaw += Math.atan2(-dir.z, dir.x);
      }
      root.rotation.y = yaw + o.girar * time * Math.PI / 180;
      wheels.forEach(w => w.rotation.z = -time * speed * 2.2);
      legs.forEach(l => l.p.rotation.z = speed > .1 ? Math.sin(time * 8) * .6 * l.s : 0);
    };
    update(0);
    root.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(root).getSize(V());
    if (!points && !o.orbitar && !['carretera', 'texto', 'nube', 'montana'].includes(o.tipo)) for (const g of copies) {
      const b = new THREE.Box3().setFromObject(g), c = b.getCenter(V()), d = b.getSize(V());
      obstacles.push({ id: o.id, x: c.x, z: c.z, r: Math.max(d.x, d.z) / 2, top: b.max.y });
    }
    placed[o.id] = { at, moves: !!points || !!o.orbitar, radius: Math.max(1, Math.min(60, size.length() / 2)), height: Math.min(30, size.y), tipo: o.tipo, many: n > 1 };
    TF.part(o.id, root, (t, now) => update(now));
  }

  // ----- cameras -----
  const all = Object.values(placed), solid = all.filter(p => !['carretera', 'montana', 'nube'].includes(p.tipo));
  const main = solid.find(p => p.moves) || solid[0] || all[0];
  const tall = Math.max(1, Math.pow(1 / camera.aspect, .7));   // step back on vertical formats
  for (const c of spec.camaras) {
    const target = placed[c.objetivo] || main;
    const centre = time => {
      if (c.tipo !== 'general' || !solid.length) return target ? target.at(time).add(V(0, target.height * .45, 0)) : V(0, 1, 0);
      const few = solid.filter(p => !p.many), list = few.length ? few : solid;
      return list.reduce((s, p) => s.add(p.at(time)), V()).divideScalar(list.length).add(V(0, 1.5, 0));
    };
    let r = target ? target.radius : 4;
    if (c.tipo === 'general' && solid.length) r = Math.min(40, Math.max(6, ...solid.filter(p => !p.many).map(p => p.at(T / 2).distanceTo(centre(T / 2)) + p.radius)));
    const dist = r * 2.6 * tall * c.zoom;
    const offset = k => ({
      orbita: V(Math.cos(k * 2.2 + .7) * dist, dist * .4, Math.sin(k * 2.2 + .7) * dist),
      general: V(dist * .55, dist * .45, dist * .8),
      seguir: V(-dist * .9, dist * .4, dist * .35),
      frente: V(dist, dist * .2, dist * .15),
      lado: V(0, dist * .22, dist),
      arriba: V(.01, dist * 1.3, dist * .25),
      acercar: V(dist * .7, dist * .3, dist * .7).multiplyScalar(1.7 - k),
    }[c.tipo] || V(dist * .55, dist * .45, dist * .8));
    TF.cam(c.id, (t, now) => {
      const blocked = (p, aim) => { for (let k = 0; k < 1; k += .04) { const x = p.x + (aim.x - p.x) * k, y = p.y + (aim.y - p.y) * k, z = p.z + (aim.z - p.z) * k; if (obstacles.some(q => q.id !== c.objetivo && y < q.top + .5 && Math.hypot(x - q.x, z - q.z) < q.r + .3)) return true; } return false; };
      const pos = time => {
        const aim = centre(time), p = aim.clone().add(offset(Math.max(0, Math.min(1, (time - c.inicio) / c.duracion))));
        p.y = Math.max(.6, p.y);
        for (let k = 0; k < 16 && blocked(p, aim); k++) { p.x = aim.x + (p.x - aim.x) * .92; p.z = aim.z + (p.z - aim.z) * .92; p.y += 1.5; }
        return p;
      };
      camera.fov = 45; camera.far = 900;
      camera.position.copy(smooth(pos, now, .25));
      camera.lookAt(smooth(centre, now, .15));
      camera.updateProjectionMatrix();
    });
  }

  (function frame() {
    requestAnimationFrame(frame);
    TF.apply();
    sun.target.position.copy(camera.position).addScaledVector(camera.getWorldDirection(V()), 14);
    sun.position.copy(sun.target.position).add(V(-12, 20, 11));
    stage.render();
  })();
}
