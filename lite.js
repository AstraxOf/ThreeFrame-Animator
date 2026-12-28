// Lite mode: a few short tools for small local models (9B and smaller).
// The model describes the video; this file writes the code, saves and keeps answers short.
// Every full editing option stays reachable through the "herramienta" tool.
const path = require('path');

const T = (name, description, props = {}, required = []) => ({ name, description, inputSchema: { type: 'object', properties: props, required } });
const s = { type: 'string' }, n = { type: 'number' }, o = { type: 'object' }, list = { type: 'array', items: { type: 'object' } };

const TOOLS = [
  T('guia', 'Lee esto primero: como crear y editar un video.'),
  T('crear_video', 'Crea un video 3D completo. No escribas codigo: describe los objetos.', { nombre: s, segundos: n, formato: { type: 'string', enum: ['9:16', '16:9', '1:1', '4:5', '4:3'] }, ambiente: s, suelo: s, titulo: s, objetos: list, camaras: list }, ['nombre', 'objetos']),
  T('editar_video', 'Cambia un video hecho con crear_video. Envia solo lo que cambia.', { nombre: s, objetos: list, quitar: { type: 'array', items: s }, camaras: list, segundos: n, ambiente: s, suelo: s, titulo: s }, ['nombre']),
  T('ver_proyecto', 'Resumen corto: carpeta, escenas y clips.'),
  T('ver_cuadro', 'Imagen del video en un segundo. Solo si puedes ver imagenes.', { segundo: n }, ['segundo']),
  T('editar_clip', 'Mueve, recorta u oculta un clip. cambios: start, duration, layer, speed, zoom, opacity, hidden.', { id: s, cambios: o }, ['id', 'cambios']),
  T('texto', 'Pone un texto en pantalla.', { texto: s, inicio: n, duracion: n }, ['texto']),
  T('guardar', 'Guarda el proyecto.'),
  T('exportar', 'Exporta el video a MP4.', { nombre: s }),
  T('herramienta', 'Todas las demas opciones (cortar, transiciones, audio, subtitulos, modelos, abrir...). Sin nombre devuelve la lista.', { nombre: s, args: o }),
];

const INSTRUCTIONS = 'Editor de video 3D, modo Lite. Para crear un video llama crear_video con una lista corta de objetos; NO escribas HTML ni JavaScript. Para cambiarlo usa editar_video. Si dudas, llama guia.';

const GUIDE = `# Modo Lite
No escribas codigo. Llama crear_video una sola vez. El editor arma la escena, la pone en la linea de tiempo y la guarda.

Ejemplo:
{"nombre":"carro","segundos":8,"formato":"9:16","ambiente":"atardecer","suelo":"pasto",
"objetos":[
 {"tipo":"carretera"},
 {"id":"auto","tipo":"carro","color":"rojo","pos":[-30,0,0],"mover":[30,0,0]},
 {"tipo":"cerezo","cantidad":20,"disposicion":"lados","separacion":6},
 {"tipo":"montana","pos":[0,0,-90]}],
"camaras":[{"tipo":"seguir","objetivo":"auto"},{"tipo":"lado","objetivo":"auto"}]}

tipo: caja esfera cilindro cono piramide toro estrella carro arbol cerezo pino edificio casa persona montana roca nube avion cohete barco farol torii carretera texto
Cada objeto: id, color, pos [x,y,z] (y es la altura), tamano (1 = normal), giro (grados), mover [x,y,z], ruta [[x,y,z],...], inicio, fin (segundos), girar (grados por segundo), flotar, rebotar, orbitar (radio), cantidad, disposicion (fila circulo disperso lados), separacion, texto.
Los objetos se mueven a lo largo del eje x. La carretera va por x.
camaras (una tras otra): tipo orbita general seguir frente lado arriba acercar; objetivo (id); segundos; zoom (menor de 1 acerca).
ambiente: dia atardecer noche estudio cine. suelo: pasto asfalto arena nieve agua piso tierra ninguno.

Cambiar: editar_video {"nombre":"carro","objetos":[{"id":"auto","color":"azul"}]}
Un id nuevo agrega un objeto; "quitar":["id"] lo borra.
Despues de crear, di en una frase que quedo hecho.`;

const COLORS = { rojo: '#d6332a', azul: '#2563c9', verde: '#3f8f46', amarillo: '#f2c12e', naranja: '#e8660f', morado: '#7b3fb5', violeta: '#7b3fb5', rosa: '#f28cb4', rosado: '#f28cb4', negro: '#17181c', blanco: '#eef0f3', gris: '#8b909a', marron: '#7a4f2e', cafe: '#7a4f2e', celeste: '#6cc3ee', cian: '#25d9d0', dorado: '#d9a62e', plateado: '#c3c9d1', red: '#d6332a', blue: '#2563c9', green: '#3f8f46', yellow: '#f2c12e', orange: '#e8660f', purple: '#7b3fb5', pink: '#f28cb4', black: '#17181c', white: '#eef0f3', gray: '#8b909a' };
const DEFAULT_COLOR = { carro: '#d6332a', arbol: '#3f8f46', pino: '#2f6b40', cerezo: '#f6a8c4', montana: '#6f7a96', roca: '#8b8780', nube: '#ffffff', torii: '#c8321f', farol: '#ffd27a', casa: '#e8d9bc', edificio: '#59627a', texto: '#ffffff', estrella: '#ffd75a', persona: '#2563c9' };
const TYPES = 'caja esfera cilindro cono piramide toro estrella carro arbol cerezo pino edificio casa persona montana roca nube avion cohete barco farol torii carretera texto'.split(' ');
const ALIAS = { cubo: 'caja', box: 'caja', cube: 'caja', sphere: 'esfera', pelota: 'esfera', bola: 'esfera', balon: 'esfera', planeta: 'esfera', sol: 'esfera', luna: 'esfera', cylinder: 'cilindro', cone: 'cono', pyramid: 'piramide', torus: 'toro', anillo: 'toro', star: 'estrella', car: 'carro', auto: 'carro', coche: 'carro', vehiculo: 'carro', camion: 'carro', tree: 'arbol', sakura: 'cerezo', cherry: 'cerezo', building: 'edificio', rascacielos: 'edificio', house: 'casa', person: 'persona', humano: 'persona', hombre: 'persona', mujer: 'persona', mountain: 'montana', colina: 'montana', rock: 'roca', piedra: 'roca', cloud: 'nube', plane: 'avion', jet: 'avion', rocket: 'cohete', nave: 'cohete', ship: 'barco', boat: 'barco', lampara: 'farol', poste: 'farol', road: 'carretera', calle: 'carretera', pista: 'carretera', text: 'texto', letrero: 'texto' };
const CAMERAS = ['orbita', 'general', 'seguir', 'frente', 'lado', 'arriba', 'acercar'];
const CAM_ALIAS = { orbit: 'orbita', orbital: 'orbita', follow: 'seguir', persecucion: 'seguir', front: 'frente', frontal: 'frente', side: 'lado', lateral: 'lado', top: 'arriba', aerea: 'arriba', zoom: 'acercar', wide: 'general', amplia: 'general' };
const LOOKS = { dia: { preset: 'neutro', horizon: '#c4dcf2', zenith: '#3d77c9', ambient: .6, fogNear: 80, fogFar: 320 }, atardecer: { preset: 'atardecer', fogNear: 70, fogFar: 300 }, noche: { preset: 'noche', ambient: .35, fogNear: 50, fogFar: 220 }, estudio: { preset: 'estudio' }, cine: { preset: 'cine', fogNear: 70, fogFar: 300 } };

// ---------- forgiving input: small models send strings, other names and loose JSON ----------
const plain = v => String(v ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const parse = v => {
  if (typeof v !== 'string') return v;
  const text = v.trim().replace(/^```\w*\s*|```$/g, '').trim();
  if (!/^[[{]/.test(text)) return v;
  try { return JSON.parse(text); } catch {}
  try { return JSON.parse(text.replace(/,\s*([\]}])/g, '$1').replace(/'/g, '"')); } catch { return v; }
};
const array = v => { v = parse(v); return v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v.map(parse) : [v]; };
const num = (v, other, min = -500, max = 500) => { const x = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v; return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : other; };
const vec = (v, other) => {
  v = parse(v);
  if (typeof v === 'string') v = v.split(/[ ,;]+/);
  if (v && !Array.isArray(v) && typeof v === 'object') v = [v.x, v.y, v.z];
  return Array.isArray(v) ? [0, 1, 2].map(i => num(v[i], other ? other[i] : 0)) : other;
};
const pick = (a, ...keys) => { for (const k of keys) if (a[k] !== undefined && a[k] !== '') return a[k]; };
const fileName = v => String(v || 'video').replace(/\.html?$/i, '').replace(/[^\p{L}\p{N}_ -]+/gu, '_').replace(/^[ _-]+/, '').slice(0, 50) || 'video';
const color = (v, type) => { const c = plain(v); return COLORS[c] || (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(c) ? c : DEFAULT_COLOR[type] || '#4a90d9'); };

function objectSpec(raw, i, seconds, used) {
  const a = typeof raw === 'string' ? { tipo: raw } : raw || {};
  let type = plain(pick(a, 'tipo', 'type', 'forma') || 'caja');
  type = TYPES.includes(type) ? type : ALIAS[type] || ALIAS[type.replace(/e?s$/, '')] || TYPES.find(t => type.startsWith(t)) || 'caja';
  let id = plain(pick(a, 'id', 'nombre', 'name') || type).replace(/[^a-z0-9_]+/g, '_').slice(0, 30) || type;
  if (/^(fondo|cam_\d+)$/.test(id)) id += '_obj';
  for (let k = 2, root = id; used.has(id); k++) id = root + '_' + k;
  used.add(id);
  const size = pick(a, 'tamano', 'tamaño', 'size', 'escala'), one = num(size, 1, .05, 40);
  const tree = type === 'cerezo' ? 'arbol' : type;
  const count = Math.round(num(pick(a, 'cantidad', 'count'), 1, 1, 60));
  const layout = plain(pick(a, 'disposicion', 'layout'));
  return {
    id, tipo: tree, color: color(pick(a, 'color', 'colour'), type),
    pos: vec(pick(a, 'pos', 'posicion', 'position'), [0, 0, 0]),
    escala: Array.isArray(parse(size)) ? vec(size, [1, 1, 1]) : [one, one, one],
    giro: num(pick(a, 'giro', 'rotacion', 'rotation'), 0, -360, 360),
    mover: vec(pick(a, 'mover', 'mover_a', 'destino', 'move'), null),
    ruta: array(pick(a, 'ruta', 'path')).map(p => vec(p, null)).filter(Boolean),
    inicio: num(a.inicio, 0, 0, seconds), fin: num(a.fin, seconds, 0, seconds),
    girar: num(a.girar, 0, -1080, 1080), flotar: !!a.flotar, rebotar: !!a.rebotar, orbitar: num(a.orbitar, 0, 0, 100),
    cantidad: count, separacion: num(pick(a, 'separacion', 'gap'), 5, .5, 60),
    disposicion: ['fila', 'circulo', 'disperso', 'lados'].includes(layout) ? layout : count > 6 ? 'disperso' : 'fila',
    texto: String(pick(a, 'texto', 'text') || '').slice(0, 60),
  };
}
function cameraSpecs(raw, seconds) {
  let cams = array(raw).map(c => typeof c === 'string' ? { tipo: c } : c || {});
  if (!cams.length) cams = [{ tipo: 'general' }, { tipo: 'orbita' }];
  cams = cams.slice(0, Math.max(1, Math.min(8, Math.floor(seconds))));
  const want = cams.map(c => num(pick(c, 'segundos', 'duracion', 'duration'), seconds / cams.length, .5, seconds));
  const scale = seconds / want.reduce((a, b) => a + b, 0);
  let start = 0;
  return cams.map((c, i) => {
    let type = plain(pick(c, 'tipo', 'type') || 'general'); type = CAMERAS.includes(type) ? type : CAM_ALIAS[type] || 'general';
    const duration = i === cams.length - 1 ? +(seconds - start).toFixed(3) : +(want[i] * scale).toFixed(3);
    const cam = { id: 'cam_' + (i + 1), tipo: type, objetivo: plain(pick(c, 'objetivo', 'target')).replace(/[^a-z0-9_]+/g, '_'), inicio: +start.toFixed(3), duracion: duration, zoom: num(c.zoom, 1, .2, 5) };
    start += duration;
    return cam;
  });
}

// Keeps the description as written (for later edits) and derives the clean one the scene reads
function sceneHtml(source) {
  const seconds = num(pick(source, 'segundos', 'duracion', 'duration'), 8, 2, 120);
  const used = new Set(), raw = array(source.objetos).slice(0, 17);
  const objects = raw.map((x, i) => objectSpec(x, i, seconds, used));
  if (objects.some(o => o.tipo === 'carretera')) objects.forEach((o, i) => {
    if (o.cantidad > 1 && ['arbol', 'pino', 'farol', 'edificio', 'casa'].includes(o.tipo) && !parse(raw[i])?.disposicion) o.disposicion = 'lados';
  });
  const cams = cameraSpecs(source.camaras, seconds);
  const mood = plain(source.ambiente), look = LOOKS[mood] || LOOKS[{ day: 'dia', sunset: 'atardecer', night: 'noche' }[mood]] || LOOKS.dia;
  let floor = plain(source.suelo) || 'pasto';
  floor = { grass: 'pasto', hierba: 'pasto', sand: 'arena', snow: 'nieve', water: 'agua', mar: 'agua', no: 'ninguno', none: 'ninguno', road: 'asfalto' }[floor] || (COLORS[floor] ?? floor);
  if (!/^(pasto|asfalto|arena|nieve|agua|piso|tierra|ninguno|#[0-9a-f]{3,6})$/.test(floor)) floor = 'pasto';
  const spec = { segundos: seconds, suelo: floor, objetos: objects, camaras: cams };
  const parts = [{ id: 'fondo', name: 'Cielo y suelo', type: 'sky', start: 0, duration: seconds },
    ...objects.map(x => ({ id: x.id, name: x.id, type: x.tipo === 'carro' ? 'car' : x.tipo === 'carretera' ? 'road' : 'decor', start: 0, duration: seconds })),
    ...cams.map(c => ({ id: c.id, name: 'Cámara ' + c.tipo, type: 'camera', start: c.inicio, duration: c.duracion }))];
  const json = v => JSON.stringify(v).replace(/</g, '\\u003c');
  const title = String(source.titulo || '').replace(/[<>&]/g, '').slice(0, 60);
  const saved = { ...source, objetos: raw.map((x, i) => ({ ...(typeof x === 'string' ? { tipo: x } : x), id: objects[i].id })), segundos: seconds };
  return { seconds, ids: objects.map(x => x.id), html: `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8">
<script type="application/json" id="tf-parts">${json({ duration: seconds, look, parts })}</script>
<script type="application/json" id="tf-spec">${json(spec)}</script>
<script type="application/json" id="tf-lite">${json(saved)}</script>
<style>html,body{margin:0;background:#000}#stage{width:100vw;height:100vh}canvas{display:block}.badge{display:none}</style>
<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}</script>
</head><body><div id="stage"></div>${title ? `<div class="badge">${title}</div>` : ''}
<!-- Lite scene: app://ed/tf_lite.js calls createStage() of app://ed/tf_kit.js and TF.apply() -->
<script type="module">
import { build } from 'app://ed/tf_lite.js';
/*
${parts.map(p => '// <parte:' + p.id + '>\n// </parte:' + p.id + '>').join('\n')}
import { createStage } from 'app://ed/tf_kit.js'; createStage(); TF.apply();
*/
await build();
</script></body></html>
` };
}
const savedSpec = html => { const m = /<script type="application\/json" id="tf-lite">([\s\S]*?)<\/script>/.exec(html || ''); return m ? JSON.parse(m[1]) : null; };

// A model that insists on code can send just the body; this adds the rest
function wrapCode(body) {
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8">
<script type="application/json" id="tf-parts">{"duration":8,"look":"cine","parts":[{"id":"todo","name":"Escena","type":"other","start":0,"duration":8},{"id":"cam","name":"Camara","type":"camera","start":0,"duration":8}]}</script>
<style>html,body{margin:0;background:#000}#stage{width:100vw;height:100vh}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}</script>
</head><body><div id="stage"></div>
<script type="module">
import * as THREE from 'three';
import { createStage, mat, mesh } from 'app://ed/tf_kit.js';
const stage = await createStage();
const { camera } = stage, grupo = new THREE.Group(); stage.scene.add(grupo); grupo.add(stage.skyDome());
// <parte:todo>
{
  const scene = grupo;
${body.replace(/^\s*import .*$/gm, '')}
  TF.part('todo', grupo, t => { if (typeof actualizar === 'function') actualizar(t); });
}
// </parte:todo>
// <parte:cam>
TF.cam('cam', t => { camera.position.set(Math.sin(t * .3) * 14, 7, Math.cos(t * .3) * 14); camera.lookAt(0, 1, 0); camera.fov = 45; camera.updateProjectionMatrix(); });
// </parte:cam>
(function frame() { requestAnimationFrame(frame); TF.apply(); stage.render(); })();
</script></body></html>
`;
}

module.exports = ({ workspace, run, fullTools, fullGuides }) => {
  const reply = v => ({ content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v) }] });
  const failure = m => ({ isError: true, content: [{ type: 'text', text: m }] });
  const must = async (name, args = {}) => {
    const { result, error } = await run(name, workspace.guard(name, args));
    if (error) throw new Error(error);
    return result;
  };
  const shortId = c => c.id.slice(0, 8);
  const summary = p => ({
    carpeta: p.folder, formato: p.format, duracion: p.duration,
    clips: (p.clips || []).slice(0, 40).map(c => `${shortId(c)} capa ${c.layer} ${+c.start.toFixed(2)}-${+(c.start + c.duration).toFixed(2)}s ${c.partName || c.text || c.file}${c.hidden ? ' (oculto)' : ''}`),
    errores: p.sceneErrors && Object.keys(p.sceneErrors).length ? p.sceneErrors : undefined,
  });
  async function fullId(id) {
    if (!id || String(id).length >= 36) return id;
    const found = (await must('get_project')).clips.filter(c => c.id.startsWith(id) || c.partName === id);
    if (found.length !== 1) throw new Error('No encuentro un unico clip "' + id + '". Llama ver_proyecto y usa el id de 8 letras.');
    return found[0].id;
  }
  const read = file => { try { return workspace.tools.leer_archivo({ ruta: file }).text; } catch { return null; } };
  const exists = file => { try { workspace.tools.leer_archivo({ ruta: file }); return true; } catch (e) { return !/not found/i.test(e.message); } };

  // The open folder, or a new project when there is none or an empty one has another format
  async function folderFor(name, format) {
    const now = await must('get_project');
    if (now.folder && !(format && format !== now.format && !now.clips.length)) return now;
    let target = name;
    for (let k = 2; k < 50; k++) {
      try {
        const made = workspace.tools.crear_proyecto({ ruta: target, formato: format || '9:16' });
        await must('open_project', { path: made.proyecto });
        return must('get_project');
      } catch (e) { if (!/already exists/i.test(e.message)) throw e; target = name + '_' + k; }
    }
    throw new Error('No pude crear el proyecto');
  }
  async function save() {
    const p = await must('get_project');
    if (p.project) return (await must('save_project')).saved;
    let file = path.join(p.folder, path.basename(p.folder) + '.tfproj');
    for (let k = 2; exists(file) && k < 50; k++) file = path.join(p.folder, path.basename(p.folder) + '_' + k + '.tfproj');
    return (await must('save_project', { path: file })).saved;
  }
  async function place(folder, name, html, replace) {
    await must('open_folder', { path: folder });
    await must('crear_escena', { carpeta: folder, nombre: name, codigo: html, reemplazar: replace });
    try { return await save(); } catch (e) { return 'sin guardar: ' + e.message; }
  }
  async function video(source, editing) {
    let name = fileName(pick(source, 'nombre', 'name'));
    const format = ['9:16', '16:9', '1:1', '4:5', '4:3'].includes(source.formato) ? source.formato : undefined;
    const project = editing ? await must('get_project') : await folderFor(name, format);
    if (!project.folder) throw new Error('No hay ningun proyecto abierto. Usa crear_video.');
    let file = path.join(project.folder, name + '.html'), old = read(file);
    if (!editing && old && !savedSpec(old)) {   // never overwrite a scene written by hand
      for (let k = 2; old && k < 50; k++) { file = path.join(project.folder, name + '_' + k + '.html'); old = read(file); if (savedSpec(old)) break; }
      name = path.basename(file, '.html');
    }
    let spec = source;
    if (editing) {
      spec = savedSpec(old);
      if (!spec) throw new Error('"' + name + '" no se hizo con crear_video. Usa herramienta (modificar_parte) o crea uno nuevo con otro nombre.');
      const changes = array(source.objetos).filter(x => x && typeof x === 'object');
      for (const c of changes) {
        const id = plain(pick(c, 'id', 'nombre', 'tipo'));
        const hit = spec.objetos.find(x => x.id === id);
        if (hit) Object.assign(hit, c, { id: hit.id }); else spec.objetos.push(c);
      }
      const gone = array(source.quitar).map(plain);
      spec.objetos = spec.objetos.filter(x => !gone.includes(x.id));
      for (const k of ['segundos', 'ambiente', 'suelo', 'titulo']) if (source[k] !== undefined) spec[k] = source[k];
      if (array(source.camaras).length) spec.camaras = source.camaras;
    } else if (!array(source.objetos).length) throw new Error('Falta "objetos". Ejemplo: "objetos":[{"tipo":"carro","color":"rojo","mover":[20,0,0]}]');
    const made = sceneHtml(spec);
    const saved = await place(project.folder, name, made.html, !!old);
    return { listo: true, nombre: name, segundos: made.seconds, objetos: made.ids, guardado: saved };
  }

  // scene code from any other route is validated by the editor, never written blindly
  async function code(args) {
    const name = fileName(pick(args, 'nombre', 'name') || path.basename(String(args.ruta || 'escena')));
    let html = String(pick(args, 'codigo', 'contenido', 'code') || '').trim().replace(/^```\w*\s*|```$/g, '').trim();
    if (!html) throw new Error('Falta el codigo. Es mas facil usar crear_video.');
    if (!/<html|<head|<!doctype/i.test(html)) html = wrapCode(html);
    const project = await folderFor(name);
    const saved = await place(project.folder, name, html, exists(path.join(project.folder, name + '.html')));
    return { listo: true, nombre: name, guardado: saved };
  }

  async function full(name, args) {
    if (name === 'guia_de_escena' || name === 'guia_maestra_shorts') return reply(fullGuides[name]());
    if (name === 'crear_escena' && !(args.partes && /<head/i.test(args.codigo || ''))) return reply(await code(args));
    if (name === 'escribir_archivo' && /\.html?$/i.test(args.ruta || '') && (/tf-parts|three/i.test(args.contenido || ''))) return reply(await code(args));
    if (Object.hasOwn(workspace.tools, name)) {
      const made = workspace.tools[name](args);
      if (name === 'crear_proyecto') await must('open_project', { path: made.proyecto });
      return reply(made.text ?? made);
    }
    if (args.id) args = { ...args, id: await fullId(args.id) };
    const result = await must(name, args);
    if (result?.image) return { content: [{ type: 'image', data: result.image, mimeType: result.mimeType || 'image/jpeg' }] };
    if (result?.clips) return reply(summary(result));
    const text = JSON.stringify(result) ?? 'ok';
    return reply(text.length > 2500 ? text.slice(0, 2500) + '… (recortado)' : text);
  }

  const lite = {
    guia: async () => reply(GUIDE),
    crear_video: async a => reply(await video(a, false)),
    editar_video: async a => reply(await video(a, true)),
    ver_proyecto: async () => reply(summary(await must('get_project'))),
    ver_cuadro: a => full('preview_frame', { time: num(pick(a, 'segundo', 'time'), 0, 0, 600) }),
    editar_clip: async a => {
      const changes = parse(a.cambios) || {};
      for (const k of Object.keys(changes)) if (typeof changes[k] === 'string' && /^-?[\d.]+$/.test(changes[k])) changes[k] = +changes[k];
      await must('update_clip', { ...changes, id: await fullId(a.id) });
      return reply({ listo: true });
    },
    texto: async a => { await must('add_text', { text: String(pick(a, 'texto', 'text') || ''), start: num(a.inicio, 0, 0, 600), duration: num(a.duracion, 3, .2, 600) }); return reply({ listo: true }); },
    guardar: async () => reply({ guardado: await save() }),
    exportar: async a => {
      const p = await must('get_project'), file = path.join(p.folder || workspace.base(), fileName(a.nombre || 'video') + '.mp4');
      await must('export_video', { path: file, overwrite: true });
      return reply({ exportando: file, nota: 'herramienta export_status dice el avance' });
    },
    herramienta: async a => {
      const name = String(pick(a, 'nombre', 'name') || '');
      if (!name) return reply(fullTools.map(t => `${t.name}(${Object.keys(t.inputSchema.properties).join(',')})`).join('\n'));
      if (!fullTools.some(t => t.name === name)) throw new Error('No existe "' + name + '". Llama herramienta sin nombre para ver la lista.');
      const args = parse(a.args) || {};
      return full(name, typeof args === 'object' ? args : {});
    },
  };

  // errors go back short and with what to do next, so a small model does not get lost
  async function call(name, args) {
    args = parse(args) || {};
    try {
      if (Object.hasOwn(lite, name)) return await lite[name](args);
      if (fullTools.some(t => t.name === name)) return await full(name, args);
      return failure('No existe la herramienta "' + name + '". Usa: ' + TOOLS.map(t => t.name).join(', '));
    } catch (e) {
      const short = String(e.message).replace(/\s+/g, ' ').slice(0, 400);
      return failure(short + (/crear_escena|tf-parts|Error in the scene/i.test(short) ? ' | Consejo: no escribas codigo, usa crear_video.' : ''));
    }
  }
  return { tools: TOOLS, instructions: INSTRUCTIONS, call };
};
module.exports.TOOLS = TOOLS;
