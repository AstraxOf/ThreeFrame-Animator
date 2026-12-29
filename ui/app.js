const $ = s => document.querySelector(s);
const screen = $('#screen'), g = screen.getContext('2d');
let clips = [], history = [], sel = null, px = 30, t = 0, tool = 'sel', playing = false, exporting = false, stop = false;
const multi = new Set();       // ids of a group selection
const picked = () => sel && multi.has(sel.id) ? clips.filter(c => multi.has(c.id)) : sel ? [sel] : [];
function select(list, main = list.at(-1) || null) { multi.clear(); list.forEach(c => multi.add(c.id)); sel = main; timeline(); inspector(); }
let proj = null;               // {folder, scenes, audios}
const pending = new Set();     // strips the cursors have not dropped yet
let aiWork = 0;               // MCP calls in progress: only then the cursors show up
let showBuild = () => {};      // cursors.js animates the placement
const scenes = {}, audios = {}; // loaded assets
const AC = new AudioContext();
let sources = [], t0 = 0, lanes = 1, imports = [], encoders = [];
const L = {
en: { pick:'Open folder', export:'Export video', scenes:'Scenes', import:'Import music / audio', hint:'Drag onto the timeline, or double-click to add at the end.', exportH:'Export', size:'Size', encoder:'Encoder', cancel:'Cancel export', clip:'Clip settings', sel:'Select', cut:'Blade', split:'Split', del:'Delete', undo:'Undo', zoom:'Zoom', video:'Video', addTrack:'+ Audio track', noFolder:'Open your scenes folder', loading:'Loading', noScenes:'That folder has no .html scenes', noStart:'did not start. Scenes load Three.js from the internet: check your connection.', draws:'Rendering on: ', clickClip:'Click a clip to edit it.', speed:'Speed', scale:'Zoom', x:'Move X', y:'Move Y', brightness:'Brightness', contrast:'Contrast', saturation:'Saturation', fadeIn:'Fade in', fadeOut:'Fade out', volume:'Volume', showText:'Show text', title:'Title', subtitle:'Subtitle', preparing:'Preparing audio…', frame:'Frame', cancelled:'Export cancelled', saved:'Video saved to ', failed:'Export failed: ', empty:'Drag scenes onto the timeline first.', h264_nvenc:'NVIDIA NVENC (GPU)', h264_qsv:'Intel Quick Sync (GPU)', h264_amf:'AMD AMF (GPU)', libx264:'CPU (x264)' },
es: { pick:'Elegir carpeta', export:'Exportar video', scenes:'Escenas', import:'Importar música / audio', hint:'Arrastra a la línea de tiempo, o haz doble clic para añadir al final.', exportH:'Exportación', size:'Tamaño', encoder:'Codificar', cancel:'Cancelar exportación', clip:'Ajustes del clip', sel:'Seleccionar', cut:'Cuchilla', split:'Dividir', del:'Eliminar', undo:'Deshacer', zoom:'Zoom', video:'Video', addTrack:'+ Pista audio', noFolder:'Elige la carpeta de tus escenas', loading:'Cargando', noScenes:'Esa carpeta no tiene escenas .html', noStart:'no arrancó. Las escenas cargan Three.js de internet: revisa tu conexión.', draws:'Dibuja: ', clickClip:'Haz clic en un clip para editarlo.', speed:'Velocidad', scale:'Zoom', x:'Mover X', y:'Mover Y', brightness:'Brillo', contrast:'Contraste', saturation:'Saturación', fadeIn:'Entrada', fadeOut:'Salida', volume:'Volumen', showText:'Ver textos', title:'Título', subtitle:'Subtítulo', preparing:'Preparando audio…', frame:'Cuadro', cancelled:'Exportación cancelada', saved:'Video guardado en ', failed:'No se pudo exportar: ', empty:'Primero arrastra escenas a la línea de tiempo.', h264_nvenc:'NVIDIA NVENC (gráfica)', h264_qsv:'Intel Quick Sync (gráfica)', h264_amf:'AMD AMF (gráfica)', libx264:'Procesador (x264)' } };
let lang = localStorage.getItem('lang') || 'en', gpuName = '';
const tr = k => L[lang][k];
const base = f => f.split(/[\\/]/).pop();
function translate() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(e => e.textContent = tr(e.dataset.i18n));
  if (!proj) $('#folder').textContent = tr('noFolder');
  $('#gpu').textContent = gpuName && tr('draws') + gpuName;
  const v = $('#enc').value;
  $('#enc').replaceChildren(...encoders.map(e => new Option(tr(e.id), e.id)));
  if (v) $('#enc').value = v;
}
// Time-stretch (WSOLA): changes speed without changing pitch
const stretched = new Map();
function stretch(file, speed) {
  const src = audios[file].buf;
  if (speed === 1) return src;
  const key = file + '|' + speed;
  if (stretched.has(key)) return stretched.get(key);
  const N = 2048, H = 1024, len = Math.ceil(src.length / speed), out = AC.createBuffer(src.numberOfChannels, len + N, src.sampleRate);
  const inp = [...Array(src.numberOfChannels)].map((_, i) => src.getChannelData(i)), d = inp[0];
  const win = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N));
  let prev = 0;
  for (let o = 0; o < len; o += H) {
    const want = Math.round(o * speed);
    let at = want;
    if (o) { let best = -Infinity; for (let k = -512; k <= 512; k += 8) { let sum = 0; for (let i = 0; i < H; i += 8) sum += (d[want + k + i] || 0) * (d[prev + H + i] || 0); if (sum > best) { best = sum; at = want + k; } } }
    inp.forEach((x, ch) => { const y = out.getChannelData(ch); for (let i = 0; i < N; i++) y[o + i] += (x[at + i] || 0) * (!o && i < H ? 1 : win[i]); });
    prev = at;
  }
  stretched.set(key, out);
  return out;
}
const sameTrack = (a, b) => a.track === b.track && (a.lane || 0) === (b.lane || 0);
// Speed changes the clip length; later clips on the same track move with it
function setSpeed(c, v) {
  const oldEnd = end(c);
  c.dur *= (c.speed || 1) / v; c.speed = v;
  const shift = end(c) - oldEnd;
  for (const o of clips) if (o !== c && sameTrack(o, c) && o.start >= oldEnd - .01) o.start += shift;
}

const url = f => `app://ed/p/${proj.id}/` + encodeURIComponent(f);
const end = c => c.start + c.dur;
const total = () => Math.max(0, ...clips.map(end));
const msg = m => $('#msg').textContent = $('#xmsg').textContent = m;

// ---------- Folder and assets ----------
async function mountScene(file) {
  const f = document.createElement('iframe');
  $('#frames').append(f);
  try {
    await new Promise(r => { f.onload = r; f.src = url(file); });
    for (let i = 0; !f.contentWindow.__ready?.(); i++) {   // checked every 30 ms, 20 s limit
      const errors = f.contentWindow.__errors || [];
      if (i > 660 || (errors.length && i > 100)) throw new Error(errors.length ? file + ': ' + errors.slice(0, 3).join(' | ') : file + ' ' + tr('noStart'));
      await new Promise(r => setTimeout(r, 30));
    }
    const d = f.contentDocument, win = f.contentWindow;
    const text = s => d.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() || '';
    const canvas = d.querySelector('#stage canvas') || d.querySelector('canvas');
    if (!canvas) throw new Error(file + ': no <canvas> was found');
    const tag = d.getElementById('tf-parts');
    let parts = null, duration = null;
    if (tag) {
      let raw;
      try { raw = JSON.parse(tag.textContent); } catch (e) { throw new Error('tf-parts is not valid JSON: ' + e.message); }
      ({ parts, duration } = normalizeParts(raw));
    }
    const root = url('');
    const deps = win.performance.getEntriesByType('resource').filter(x => x.name.startsWith(root)).map(x => decodeURIComponent(x.name.slice(root.length).split('?')[0]));
    return { frame: f, time: 0, parts, duration, deps, source: d.documentElement.innerHTML, stateful: !parts && /getDelta|\bdt\b/.test([...d.scripts].map(x => x.textContent).join(' ')), win, canvas, title: text('.badge'), sub: text('.subtitle-text') || text('#sub .box') };
  } catch (e) { f.remove(); throw e; }
}
async function loadScene(file) {
  scenes[file] = await mountScene(file);
  if (!file.startsWith('.')) await api.good({ file, commit: true }).catch(() => {});
}
const clock = v => [v / 60, v % 60, v % 1 * 30].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');

// ---------- Editing ----------
const save = () => { if (proj) { localStorage.setItem('p:' + proj.key, JSON.stringify(clips)); showName(); } };
const remember = () => { history.push(JSON.stringify(clips)); if (history.length > 80) history.shift(); };
function changed() { save(); timeline(); inspector(); draw(); }
function split(c, at) {
  if (!c || at <= c.start + .05 || at >= end(c) - .05) return;
  remember(); pause();
  const first = at - c.start;
  const b = { ...c, id: crypto.randomUUID(), start: at, dur: c.dur - first, in: c.in + first * (c.speed || 1), fadeIn: 0, transition: 'none' };
  c.dur = first; c.fadeOut = 0;
  clips.push(sel = b); changed();
}
function remove() { const gone = picked(); if (!gone.length) return; remember(); pause(); clips = clips.filter(c => !gone.includes(c)); sel = null; multi.clear(); changed(); }
function undo() { if (!history.length) return; pause(); clips = JSON.parse(history.pop()); sel = null; changed(); }
function snap(v, skip) {
  for (const p of [0, t, ...clips.filter(c => c !== skip).flatMap(c => [c.start, end(c)])]) if (Math.abs(p - v) * px < 8) return p;
  return v;
}
const timeAt = e => Math.max(0, (e.clientX - $('#inner').getBoundingClientRect().left) / px);

// ---------- Timeline ----------
function drag(move, up) {
  const done = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', done); up?.(); };
  addEventListener('pointermove', move); addEventListener('pointerup', done);
}
// Ruler: scrub. Empty track area: click moves the playhead, dragging draws a selection box
$('#inner').onpointerdown = e => {
  if (e.button) return;
  pause();
  if (e.target.closest('#ruler')) { seek(timeAt(e)); return drag(ev => seek(timeAt(ev))); }
  const keep = e.ctrlKey || e.shiftKey ? picked() : [], box = document.createElement('div');
  box.style.cssText = 'position:fixed;z-index:8;border:1px solid var(--acc);background:#25d9d022;pointer-events:none';
  let list = null;
  drag(ev => {
    if (!list && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
    if (!box.isConnected) document.body.append(box);
    const l = Math.min(e.clientX, ev.clientX), r = Math.max(e.clientX, ev.clientX), top = Math.min(e.clientY, ev.clientY), bottom = Math.max(e.clientY, ev.clientY);
    Object.assign(box.style, { left: l + 'px', top: top + 'px', width: r - l + 'px', height: bottom - top + 'px' });
    list = [...keep];
    document.querySelectorAll('.clip').forEach(n => {
      const b = n.getBoundingClientRect(), c = clips.find(c => c.id === n.dataset.id);
      const hit = b.left < r && b.right > l && b.top < bottom && b.bottom > top;
      if (hit && !list.includes(c)) list.push(c);
      n.classList.toggle('sel', list.includes(c));
    });
  }, () => { box.remove(); if (!list) seek(timeAt(e)); select(list || keep); });
};
$('#tl').onscroll = () => $('#headList').style.transform = 'translateY(' + -$('#tl').scrollTop + 'px)';

// ---------- Drawing ----------
function text(str, y, size, W) {
  if (!str) return;
  g.font = `700 ${size}px "Segoe UI",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = [''];
  for (const word of str.split(' ')) {
    const next = (lines.at(-1) + ' ' + word).trim();
    if (g.measureText(next).width > W * .8 && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
  }
  const lh = size * 1.3, w = Math.max(...lines.map(l => g.measureText(l).width)) + size * 1.6, h = lines.length * lh + size * .6, top = y - h / 2;
  g.fillStyle = 'rgba(6,10,22,.82)'; g.strokeStyle = '#f2b544'; g.lineWidth = size / 14;
  g.beginPath(); g.roundRect((W - w) / 2, top, w, h, size * .6); g.fill(); g.stroke();
  g.fillStyle = '#f8fafc';
  lines.forEach((l, i) => g.fillText(l, W / 2, top + size * .3 + lh * (i + .5)));
}
function seek(v) { t = v; $('#head').style.left = t * px + 'px'; markNow(); draw(); }
// lights up the clips the playhead is on, audios included
function markNow() {
  const now = new Set(clips.filter(c => t >= c.start && t < end(c)).map(c => c.id));
  document.querySelectorAll('.clip').forEach(n => n.classList.toggle('now', now.has(n.dataset.id)));
}

// ---------- Playback ----------
function play() {
  if (exporting || !clips.length) return;
  if (t >= total() - .05) t = 0;
  AC.resume(); playing = true; $('#play').classList.add('on');
  const at = AC.currentTime + .05; t0 = at - t; sources = schedule(AC, t, at);
  requestAnimationFrame(tick);
}
function tick() {
  if (!playing) return;
  seek(Math.max(0, Math.min(total(), AC.currentTime - t0)));
  const tl = $('#tl'), x = t * px;
  if (x > tl.scrollLeft + tl.clientWidth - 30 || x < tl.scrollLeft) tl.scrollLeft = x - 30;
  if (t >= total()) return pause();
  requestAnimationFrame(tick);
}

// ---------- Export ----------
async function wav(seconds) {
  const rate = 48000, off = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  schedule(off, 0, 0);
  const b = await off.startRendering(), n = b.length, v = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt ');
  [[16, 16, 4], [20, 1, 2], [22, 2, 2], [24, rate, 4], [28, rate * 4, 4], [32, 4, 2], [34, 16, 2], [40, n * 4, 4]].forEach(([o, x, size]) => size === 4 ? v.setUint32(o, x, true) : v.setUint16(o, x, true));
  str(36, 'data');
  const L = b.getChannelData(0), R = b.getChannelData(1), pcm = x => Math.max(-1, Math.min(1, x)) * 32767;
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, pcm(L[i]), true); v.setInt16(46 + i * 4, pcm(R[i]), true); }
  return v.buffer;
}
async function render(out, seconds = total()) {
  pause(); exporting = true; stop = false;
  const fps = +$('#fps').value, W = +$('#size').value, frames = Math.ceil(seconds * fps), back = t;
  const ui = on => { $('#prog').hidden = $('#cancel').hidden = !on; document.querySelectorAll('#export,#pick,#import,#lang,#bar button').forEach(b => b.disabled = on); $('#tl').style.pointerEvents = $('#insp').style.pointerEvents = on ? 'none' : ''; };
  ui(true);
  const F = FORMATS[format], k = W / Math.min(F.w, F.h); screen.width = Math.round(F.w * k); screen.height = Math.round(F.h * k);
  let started = false;
  try {
    msg(tr('preparing'));
    await freshScenes();
    await api.start({ out, fps, encoder: $('#enc').value, wav: await wav(seconds) });
    started = true;
    for (let i = 0; i < frames && !stop; i++) {
      t = i / fps; await prepareScenes(now()); await seekVideos(now()); draw();
      const blob = await new Promise(r => screen.toBlob(r, 'image/jpeg', .95));
      await api.frame(await blob.arrayBuffer());
      $('#prog').value = (i + 1) / frames; msg(`${tr('frame')} ${i + 1} / ${frames}`);
    }
    if (stop) { await api.cancel(); msg(tr('cancelled')); }
    else { await api.finish(); msg(tr('saved') + out); }
  } catch (e) { if (started) await api.cancel().catch(() => {}); msg(tr('failed') + e.message); }
  screen.width = FORMATS[format].w; screen.height = FORMATS[format].h; exporting = false; ui(false); seek(back);
}

// ---------- Layers and media ----------
let vlanes = 1;
const media = {}, players = new Map();
Object.assign(L.en, { import: 'Import media', media: 'Images and videos', hint: 'Drag onto a track. Drop above or below the tracks to create a new one. You can also drop files from Explorer.', opacity: 'Opacity', layer: 'Layer', drop: 'New track' });
Object.assign(L.es, { import: 'Importar archivos', media: 'Imágenes y videos', hint: 'Arrastra a una pista. Suelta arriba o abajo de las pistas para crear otra. También puedes soltar archivos desde el Explorador.', opacity: 'Opacidad', layer: 'Capa', drop: 'Nueva pista' });

const kind = f => f.startsWith('text:') ? 'text' : /\.html?$/i.test(f) ? 'scene' : /\.(png|jpe?g|webp|gif|bmp)$/i.test(f) ? 'image' : /\.(mp4|webm|mov|m4v|mkv)$/i.test(f) ? 'video' : /\.(mp3|wav|m4a|ogg)$/i.test(f) ? 'audio' : null;
const outside = f => /[\\/]/.test(f);
const src = f => outside(f) ? 'app://ed/x/?p=' + encodeURIComponent(f) : url(f);
const once = (el, ev) => new Promise((res, rej) => { el.addEventListener(ev, res, { once: true }); el.addEventListener('error', () => rej(new Error('unsupported file')), { once: true }); });
const known = (file, track) => kind(file) === 'text' ? track === 'v' : track === 'a' ? !!audios[file] : !!(scenes[file] || media[file]);
const thumbSize = () => { const F = FORMATS[format], k = 192 / Math.max(F.w, F.h); return [Math.round(F.w * k), Math.round(F.h * k)]; };
function thumb(el, w, h) {
  const c = document.createElement('canvas'); [c.width, c.height] = thumbSize();
  const k = Math.min(c.width / w, c.height / h);
  c.getContext('2d').drawImage(el, (c.width - w * k) / 2, (c.height - h * k) / 2, w * k, h * k);
  return c.toDataURL('image/jpeg', .7);
}
function makeVideo(file) { const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = src(file); return v; }

async function loadMedia(file) {
  const k = kind(file);
  if (k === 'audio') return loadAudio(file);
  if (k === 'image') {
    const img = new Image(); img.src = src(file); await img.decode();
    media[file] = { kind: k, el: img, thumb: thumb(img, img.naturalWidth, img.naturalHeight), dur: Infinity };
  } else if (k === 'video') {
    const v = makeVideo(file); await once(v, 'loadeddata');
    v.currentTime = Math.min(.5, v.duration / 2); await once(v, 'seeked');
    media[file] = { kind: k, thumb: thumb(v, v.videoWidth, v.videoHeight), dur: v.duration };
    try { await loadAudio(file); } catch {} // a video without sound is fine
  }
}
async function loadAudio(file) {
  const res = await fetch(src(file));
  if (!res.ok) return;
  const buf = await AC.decodeAudioData(await res.arrayBuffer());
  const d = buf.getChannelData(0), step = Math.ceil(buf.sampleRate / 100), peaks = [];
  for (let i = 0; i < d.length; i += step) { let m = 0; for (let j = i; j < i + step && j < d.length; j++) m = Math.max(m, Math.abs(d[j])); peaks.push(m); }
  audios[file] = { buf, peaks };
}
async function importFiles(files) {
  if (!proj) { msg(tr('noFolder')); return []; }
  const ok = [];
  for (const f of files.filter(kind)) {
    try { await loadMedia(f); if (!imports.includes(f)) imports.push(f); ok.push(f); } catch (e) { msg(base(f) + ': ' + e.message); }
  }
  localStorage.setItem('i:' + proj.key, JSON.stringify(imports));
  library();
  return ok;
}
function library() {
  list('#scenes', Object.keys(scenes), 'v');
  list('#media', Object.keys(media), 'v');
  list('#audios', Object.keys(audios).filter(f => kind(f) === 'audio'), 'a');
}

async function useFolder(p) {
  if (!p) return;
  p.key ||= newWindow ? 'new:' + Date.now() : p.folder;
  pause(); proj = p; clips = []; history = []; sel = null; t = 0;
  $('#frames').innerHTML = ''; $('#folder').textContent = p.folder; players.clear(); stretched.clear();
  for (const o of [scenes, audios, media]) for (const k in o) delete o[k];
  imports = JSON.parse(localStorage.getItem('i:' + p.key) || '[]');
  // load several things at once; scenes used in the timeline go first, in the order they appear
  let used = [];
  try { used = JSON.parse(localStorage.getItem('p:' + p.key)) || []; } catch {}
  const first = f => Math.min(1e9, ...used.filter(c => c.file === f).map(c => c.start));
  const others = [...p.audios, ...(p.media || []), ...imports];
  const queue = [...p.scenes].sort((a, b) => first(a) - first(b));
  const worker = async () => { while (queue.length && proj === p) { const f = queue.shift(); try { await loadScene(f); } catch (e) { msg(e.message); } await new Promise(r => setTimeout(r, 120)); } };   // the pause lets the cursors move
  msg('');
  await Promise.all([...Array.from({ length: 2 }, worker), ...others.map(async f => { try { await loadMedia(f); } catch (e) { msg(base(f) + ': ' + e.message); } })]);
  if (!p.scenes.length) msg(tr('noScenes'));
  // the panels keep the folder order, not the order of arrival
  for (const [store, names] of [[scenes, p.scenes], [media, others], [audios, others]]) for (const f of names) if (store[f]) { const x = store[f]; delete store[f]; store[f] = x; }
  library();
  clips = JSON.parse(localStorage.getItem('p:' + p.key) || '[]').filter(c => known(c.file, c.track));
  clips.forEach(c => { c.speed ||= 1; c.lane ||= 0; });
  const count = (key, track) => Math.max(1, +localStorage.getItem(key + p.key) || 1, ...clips.filter(c => c.track === track).map(c => c.lane + 1));
  lanes = count('l:', 'a'); vlanes = count('vl:', 'v');
  localStorage.setItem('folder', p.folder);
  timeline(); inspector(); draw();
}
function list(box, files, track) {
  $(box).replaceChildren(...files.map(file => {
    const e = document.createElement('div');
    e.className = 'item ' + (track === 'a' ? 'a' : ''); e.draggable = true; e.title = file;
    let pic;
    if (track === 'a') { pic = document.createElement('canvas'); pic.className = 'wave'; pic.width = 440; pic.height = 104; wave(pic, audios[file].peaks, 0, audios[file].buf.duration); }
    else {
      pic = document.createElement('canvas'); [pic.width, pic.height] = thumbSize();
      const x = pic.getContext('2d'), s = scenes[file];
      if (s && !s.thumb) { s.win.__seek(3000); s.thumb = thumb(s.canvas, s.canvas.width, s.canvas.height); }   // drawn once
      const img = new Image(); img.onload = () => x.drawImage(img, 0, 0); img.src = (s || media[file]).thumb;
    }
    const name = document.createElement('span');
    name.textContent = track === 'a' ? base(file) + '  ' + clock(audios[file].buf.duration) : base(file).replace(/\.html?$/i, '');
    e.append(pic, name);
    if (kind(file) !== 'scene') e.insertAdjacentHTML('beforeend', '<em class="tag">' + file.split('.').pop().toUpperCase() + '</em>');
    e.ondragstart = ev => ev.dataTransfer.setData('text', JSON.stringify({ file, track }));
    e.ondblclick = () => add(file, track, Math.max(0, ...clips.filter(c => c.track === track && (!c.lane || scenes[file]?.parts)).map(end)));
    return e;
  }));
}
function add(file, track, start, lane = 0) {
  if (track === 'v' && scenes[file]?.parts) return Math.max(...addParts(file, start).map(end));
  remember(); pause();
  const c = { id: crypto.randomUUID(), file, track, lane, start, in: 0, speed: 1, volume: 1 };
  if (track === 'a') c.dur = audios[file].buf.duration;
  else {
    const m = media[file];
    Object.assign(c, { dur: m ? (m.kind === 'video' ? m.dur : 5) : 9.5, zoom: 1, x: 0, y: 0, opacity: 1, brightness: 1, contrast: 1, saturation: 1, fadeIn: 0, fadeOut: 0, showText: !m, title: scenes[file]?.title || '', subtitle: scenes[file]?.sub || '' });
  }
  clips.push(sel = c); changed();
}

// where: 'top' | 'bottom' (visual) or 'audio'
function newLane(where) {
  if (where === 'audio') { localStorage.setItem('l:' + proj.key, ++lanes); return lanes - 1; }
  if (where === 'bottom') clips.forEach(c => { if (c.track === 'v') c.lane++; });
  localStorage.setItem('vl:' + proj.key, ++vlanes);
  return where === 'bottom' ? 0 : vlanes - 1;
}
function zone(track, lane, strip) {
  const d = document.createElement('div');
  d.className = strip ? 'drop' : 'track'; d.dataset.track = track;
  if (strip) d.dataset.strip = strip; else d.dataset.lane = lane;
  d.ondragover = e => { e.preventDefault(); d.classList.add('over'); };
  d.ondragleave = () => d.classList.remove('over');
  d.ondrop = async e => {
    e.preventDefault(); e.stopPropagation(); d.classList.remove('over');
    let at = snap(timeAt(e));
    let items = [];
    if (e.dataTransfer.files.length) items = (await importFiles([...e.dataTransfer.files].map(f => api.pathOf(f)))).map(file => ({ file, track: kind(file) === 'audio' ? 'a' : 'v' }));
    else items = [JSON.parse(e.dataTransfer.getData('text') || '{}')];
    let target = lane;
    for (const it of items.filter(i => i.track === track)) {
      if (strip && target === undefined) target = newLane(strip);
      const groupEnd = add(it.file, track, at, target); at = groupEnd ?? at + sel.dur;
    }
  };
  return d;
}
function timeline() {
  const len = Math.max(total() + 20, $('#tl').clientWidth / px);
  $('#inner').style.width = len * px + 'px';
  const step = [1, 2, 5, 10, 30, 60].find(s => s * px >= 55) || 120;
  $('#ruler').innerHTML = Array.from({ length: Math.ceil(len / step) }, (_, i) => `<span style="left:${i * step * px}px">${clock(i * step).slice(0, 5)}</span>`).join('');
  const down = [...Array(vlanes).keys()].reverse();
  $('#v').replaceChildren(zone('v', undefined, 'top'), ...down.map(i => zone('v', i)), zone('v', undefined, 'bottom'));
  $('#a').replaceChildren(...[...Array(lanes).keys()].map(i => zone('a', i)), zone('a', undefined, 'audio'));
  heads();
  const chosen = picked();
  for (const c of clips) {
    const e = document.createElement('div');
    e.dataset.id = c.id;
    e.className = 'clip' + (chosen.includes(c) ? ' sel' : '') + (c.hidden ? ' off' : '');
    e.style.left = c.start * px + 'px'; e.style.width = c.dur * px + 'px';
    e.innerHTML = '<b></b>'; e.firstChild.textContent = (c.kind === 'text' ? c.text.replace(/\s+/g, ' ') : clipName(c)) + '  ' + c.dur.toFixed(1) + ' s';
    if (c.kind === 'text') e.classList.add('txt');
    else if (c.track === 'v') e.style.backgroundImage = 'url(' + (scenes[c.file] || media[c.file]).thumb + ')';
    else {
      const w = document.createElement('canvas'); w.width = Math.min(4000, Math.ceil(c.dur * px)); w.height = 32;
      wave(w, audios[c.file].peaks, c.in, c.in + c.dur * c.speed);
      e.append(w);
    }
    e.insertAdjacentHTML('beforeend', '<i class="l"></i><i class="r"></i>');
    e.onpointerdown = ev => grab(ev, c);
    $(`#${c.track} .track[data-lane="${c.lane}"]`).append(e);
  }
  $('#head').style.left = t * px + 'px';
  markNow();
}
function heads() {
  const gap = () => Object.assign(document.createElement('div'), { className: 'gap' });
  const row = (track, i) => {
    const d = Object.assign(document.createElement('div'), { className: 'row' });
    const mine = () => clips.filter(c => c.track === track && c.lane === i);
    const n = track === 'a' ? lanes : vlanes;
    const all = mine(), names = [...new Set(all.map(c => c.cam ? (lang === 'es' ? 'Cámaras' : 'Cameras') : c.partName))];
    const label = track === 'v' && all.length && all.every(c => c.part) && names.length === 1 ? names[0] : (track === 'a' ? 'Audio ' : tr('layer') + ' ') + (i + 1);
    d.append(Object.assign(document.createElement('span'), { textContent: label, title: label }));
    const btn = (label, fn) => d.append(Object.assign(document.createElement('button'), { textContent: label, onclick: () => { if (exporting) return; remember(); pause(); fn(); changed(); } }));
    const swap = j => clips.forEach(c => { if (c.track === track && (c.lane === i || c.lane === j)) c.lane = c.lane === i ? j : i; });
    if (track === 'v') { if (i < n - 1) btn('↑', () => swap(i + 1)); if (i > 0) btn('↓', () => swap(i - 1)); }
    const off = mine().some(c => c.hidden);
    btn(off ? '○' : '●', () => mine().forEach(c => c.hidden = !off));
    if (n > 1 && !mine().length) btn('×', () => {
      clips.forEach(c => { if (c.track === track && c.lane > i) c.lane--; });
      if (track === 'a') localStorage.setItem('l:' + proj.key, --lanes); else localStorage.setItem('vl:' + proj.key, --vlanes);
    });
    return d;
  };
  $('#headList').replaceChildren(gap(), ...[...Array(vlanes).keys()].reverse().map(i => row('v', i)), gap(), ...[...Array(lanes).keys()].map(i => row('a', i)), gap());
}
function grab(ev, c) {
  ev.stopPropagation();
  if (ev.button) return;   // right click opens the menu and keeps the selection
  if (tool === 'cut') return split(c, timeAt(ev));
  pause();
  const now_ = picked();
  if (ev.ctrlKey || ev.metaKey) { const next = now_.includes(c) ? now_.filter(o => o !== c) : [...now_, c]; return select(next); }
  if (ev.shiftKey && sel) {
    const a = Math.min(sel.start, c.start), b = Math.max(sel.start, c.start);
    return select([...new Set([...now_, ...clips.filter(o => sameTrack(o, c) && o.start >= a && o.start <= b), c])], sel);
  }
  if (ev.target.tagName !== 'I' && now_.length > 1 && now_.includes(c)) return grabGroup(ev, c, now_);
  multi.clear(); sel = c;
  const side = ev.target.tagName === 'I' ? ev.target.className : '', from = timeAt(ev), o = { ...c };
  const limit = media[c.file]?.dur ?? audios[c.file]?.buf.duration ?? Infinity;
  const under = e => document.elementsFromPoint(e.clientX, e.clientY).find(n => n.dataset?.track === c.track);
  let moved = false, strip = null;
  timeline(); inspector();
  drag(e => {
    const d = timeAt(e) - from;
    if (!moved && Math.abs(d * px) < 3 && Math.abs(e.clientY - ev.clientY) < 8) return;
    if (!moved) { remember(); moved = true; if (!side) document.body.classList.add('dragging'); }
    if (side === 'l') {
      const k = Math.max(-o.start, c.kind === 'text' || media[c.file]?.kind === 'image' ? -o.start : -o.in / o.speed, Math.min(o.dur - .1, snap(o.start + d, c) - o.start));
      c.start = o.start + k; c.in = Math.max(0, o.in + k * o.speed); c.dur = o.dur - k;
    } else if (side === 'r') {
      c.dur = Math.max(.1, Math.min((limit - o.in) / o.speed, snap(end(o) + d, c) - o.start));
    } else {
      let s = snap(o.start + d, c);
      if (s === o.start + d) s = snap(s + o.dur, c) - o.dur;
      c.start = Math.max(0, s);
      const over = under(e);
      strip = over?.dataset.strip || null;
      if (over?.dataset.lane) c.lane = +over.dataset.lane;
    }
    timeline(); draw();
    if (strip) $(`#${c.track} [data-strip="${strip}"]`)?.classList.add('over');
  }, () => { document.body.classList.remove('dragging'); if (!moved) return; if (strip) c.lane = newLane(strip); changed(); });
}

// Move every selected clip by the same amount, snapping any of their edges
function grabGroup(ev, c, group) {
  const from = timeAt(ev), orig = group.map(o => ({ start: o.start, end: end(o) }));
  let moved = false;
  sel = c; timeline(); inspector();
  drag(e => {
    let d = timeAt(e) - from;
    if (!moved && Math.abs(d * px) < 3) return;
    if (!moved) { remember(); moved = true; }
    const points = [0, t, ...clips.filter(o => !group.includes(o)).flatMap(o => [o.start, end(o)])];
    let best = 8 / px, fix = 0;
    for (const o of orig) for (const edge of [o.start + d, o.end + d]) for (const p of points) if (Math.abs(p - edge) < best) { best = Math.abs(p - edge); fix = p - edge; }
    d = Math.max(d + fix, -Math.min(...orig.map(o => o.start)));
    group.forEach((o, i) => o.start = orig[i].start + d);
    timeline(); draw();
  }, () => { if (moved) changed(); else select([c]); });
}

function wave(canvas, peaks, from, to) {
  const x = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  x.fillStyle = '#9dbbff';
  for (let i = 0; i < W; i += 3) {
    let m = 0;
    for (let k = Math.floor((from + (to - from) * i / W) * 100), n = Math.max(k + 1, (from + (to - from) * (i + 3) / W) * 100); k < n; k++) m = Math.max(m, peaks[k] || 0);
    const h = Math.max(2, m * H * .92);
    x.fillRect(i, (H - h) / 2, 2, h);
  }
}
const DEFAULTS = { size: 64, speed: 1, volume: 1, zoom: 1, x: 0, y: 0, opacity: 1, brightness: 1, contrast: 1, saturation: 1, fadeIn: 0, fadeOut: 0, transDur: .6 };
// Settings panel. A part of a scene has its own 3D settings, plus the picture settings of the whole scene.
Object.assign(L.en, { object3d: '3D object', posX: 'Position X', posY: 'Height', posZ: 'Depth', turn: 'Rotation', objSize: 'Size', visibleF: 'Visible', picture: 'Scene picture', selected: 'clips selected' });
Object.assign(L.es, { object3d: 'Objeto 3D', posX: 'Posición X', posY: 'Altura', posZ: 'Fondo', turn: 'Giro', objSize: 'Tamaño', visibleF: 'Visible', picture: 'Imagen de la escena', selected: 'clips seleccionados' });
const PART_DEFAULTS = { ox: 0, oy: 0, oz: 0, ory: 0, osc: 1 };
function inspector() {
  const box = $('#insp'); box.innerHTML = '';
  const node = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
  if (!sel) return box.append(node('small', tr('clickClip')));
  const c = sel, k = kind(c.file);
  const part = c.part && !c.cam;
  // picture settings of a part go to every camera of its scene, because the scene is drawn as one image
  const siblings = c.part ? clips.filter(o => o.inst === c.inst && o.track === 'v') : [];
  const shared = siblings.some(o => o.cam) ? siblings.filter(o => o.cam) : siblings;
  let targets = [c], prefix = '';
  const value = key => targets[0][key] ?? PART_DEFAULTS[key] ?? DEFAULTS[key];
  const field = (name, key, props) => {
    const to = targets, el = document.createElement(props.tag || 'input'); delete props.tag; Object.assign(el, props);
    el.dataset.key = prefix + key;
    const l = document.createElement('label'); l.append(node('span', tr(name)), el);
    const out = node('output', ''), show = () => out.textContent = (+el.value).toFixed(2);
    const apply = v => {
      for (const o of to) { if (key === 'speed') setSpeed(o, v); else if (key === 'visible') o.hidden = !v; else o[key] = v; }
      save(); if (key === 'speed' || key === 'text' || key === 'visible') timeline(); draw();
    };
    if (el.type === 'range') { show(); l.append(out); el.ondblclick = () => { const d = PART_DEFAULTS[key] ?? DEFAULTS[key]; el.value = d; apply(d); show(); }; }
    el.onfocus = el.onpointerdown = () => { pause(); remember(); };
    el.oninput = () => { apply(el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value); if (el.type === 'range') show(); };
    box.append(l);
  };
  const range = (name, key, min, max, step) => field(name, key, { type: 'range', min, max, step, value: value(key) });
  const section = key => box.append(node('h3', tr(key)));

  if (picked().length > 1) box.append(node('small', picked().length + ' ' + tr('selected')));
  const head = node('div', ''); head.className = 'ihead';
  head.append(node('b', c.kind === 'text' ? tr('addText') : c.part ? c.partName : clipName(c)),
    node('small', (c.part ? base(c.file).replace(/\.html?$/i, '') + ' · ' : '') + clock(c.start) + ' · ' + c.dur.toFixed(1) + ' s'));
  box.append(head);

  if (k === 'text') {
    section('texts');
    field('content', 'text', { tag: 'textarea', rows: 3, value: c.text });
    field('font', 'font', { tag: 'select', innerHTML: FONTS.map(f => `<option>${f}</option>`).join(''), value: c.font });
    range('size', 'size', 20, 240, 2);
    field('textColor', 'color', { type: 'color', value: c.color });
    field('bold', 'bold', { type: 'checkbox', checked: c.bold });
    field('background', 'bg', { type: 'checkbox', checked: c.bg });
    field('bgColor', 'bgColor', { type: 'color', value: c.bgColor });
  }
  if (part) {
    section('object3d');
    field('visibleF', 'visible', { type: 'checkbox', checked: !c.hidden });
    range('posX', 'ox', -20, 20, .1); range('posY', 'oy', -10, 10, .1); range('posZ', 'oz', -20, 20, .1);
    range('turn', 'ory', -180, 180, 1); range('objSize', 'osc', .1, 3, .05);
  }
  if (k !== 'image' && k !== 'text') { section('timing'); range('speed', 'speed', .25, 3, .05); if (audios[c.file]) range('volume', 'volume', 0, 2, .05); }
  if (c.track === 'v' && (composes(c) || part)) {
    if (part) { targets = shared; prefix = 'scene:'; section('picture'); }
    else section('transform');
    range('scale', 'zoom', .1, 3, .01); range('x', 'x', -1, 1, .01); range('y', 'y', -1, 1, .01); range('opacity', 'opacity', 0, 1, .01);
    section('color'); range('brightness', 'brightness', .3, 1.8, .01); range('contrast', 'contrast', .5, 1.8, .01); range('saturation', 'saturation', 0, 2, .01);
    section('fades'); range('fadeIn', 'fadeIn', 0, 3, .1); range('fadeOut', 'fadeOut', 0, 3, .1);
    if (!part) transitionFields(field, range, section, c);
    if (k === 'scene') {
      section('texts');
      field('showText', 'showText', { type: 'checkbox', checked: value('showText') });
      field('title', 'title', { type: 'text', value: value('title') ?? '' });
      field('subtitle', 'subtitle', { tag: 'textarea', rows: 3, value: value('subtitle') ?? '' });
    }
  }
  const reset = node('button', tr('reset'));
  reset.onclick = () => {
    pause(); remember(); setSpeed(c, 1);
    for (const o of part ? [c, ...shared] : [c]) {
      for (const key in DEFAULTS) if (key in o && key !== 'speed') o[key] = DEFAULTS[key];
      for (const key in PART_DEFAULTS) delete o[key];
      o.transition = 'none';
    }
    if (part) c.hidden = false;
    changed();
  };
  box.append(reset);
}

// ---------- Text clips ----------
const FONTS = ['Segoe UI', 'Arial', 'Georgia', 'Impact', 'Consolas'];
Object.assign(L.en, { addText: 'Text', newText: 'Your text', content: 'Text', font: 'Font', textColor: 'Color', bold: 'Bold', background: 'Background', bgColor: 'Box color' });
Object.assign(L.es, { addText: 'Texto', newText: 'Tu texto', content: 'Texto', font: 'Fuente', textColor: 'Color', bold: 'Negrita', background: 'Fondo', bgColor: 'Color fondo' });
function addText({ text = tr('newText'), start = t, duration = 4, layer, size = 64, color = '#ffffff', font = 'Segoe UI', x = 0, y = 0, background = true } = {}) {
  const busy = i => clips.some(c => c.track === 'v' && c.lane === i && start < end(c) - .01 && start + duration > c.start + .01);
  if (layer === undefined) {   // the first free layer above everything that plays at that time
    const used = [...Array(vlanes).keys()].filter(busy);
    layer = used.length ? Math.max(...used) + 1 : vlanes - 1;
  }
  if (!Number.isInteger(layer) || layer < 0 || layer > 19) throw new Error('layer must be 0-19');
  remember(); pause();
  if (layer >= vlanes) { vlanes = layer + 1; localStorage.setItem('vl:' + proj.key, vlanes); }
  const c = { id: crypto.randomUUID(), kind: 'text', file: 'text:' + crypto.randomUUID(), track: 'v', lane: layer, start, dur: duration, in: 0, speed: 1, volume: 1, zoom: 1, x, y, opacity: 1, brightness: 1, contrast: 1, saturation: 1, fadeIn: 0, fadeOut: 0, text, size, color, font, bold: true, bg: !!background, bgColor: '#000000' };
  clips.push(sel = c); multi.clear(); changed();
  return c;
}
function drawText(c, at, alpha, dx, dy, scale) {
  const W = screen.width, H = screen.height, local = at - c.start;
  const fades = Math.min(1, c.fadeIn ? local / c.fadeIn : 1, c.fadeOut && local < c.dur ? (c.dur - local) / c.fadeOut : 1);
  const opacity = alpha * (c.opacity ?? 1) * Math.max(0, fades);
  const px_ = c.size * Math.min(W, H) / 1080 * c.zoom * scale;
  if (!c.text || px_ <= 0) return;
  g.save();
  if (c.brightness !== 1 || c.contrast !== 1 || c.saturation !== 1) g.filter = `brightness(${c.brightness}) contrast(${c.contrast}) saturate(${c.saturation})`;
  g.font = `${c.bold ? 700 : 400} ${px_}px "${c.font}",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = [];
  for (const row of c.text.split('\n')) {
    let line = '';
    for (const word of row.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (line && g.measureText(next).width > W * .9) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  const lh = px_ * 1.25, cx = W / 2 + c.x * W + dx, top = H / 2 + c.y * H + dy - lines.length * lh / 2;
  if (c.bg) {
    const w = Math.max(...lines.map(l => g.measureText(l).width)) + px_;
    g.globalAlpha = opacity * .75; g.fillStyle = c.bgColor;
    g.beginPath(); g.roundRect(cx - w / 2, top - px_ * .25, w, lines.length * lh + px_ * .5, px_ * .3); g.fill();
  }
  g.globalAlpha = opacity; g.fillStyle = c.color;
  lines.forEach((l, i) => g.fillText(l, cx, top + lh * (i + .5)));
  g.restore();
}
$('#addtext').onclick = () => { if (exporting) return; if (!proj) return msg(tr('noFolder')); addText(); };

// ---------- Compositing ----------
const now = () => total() && t >= total() ? total() - .001 : t;
const wanted = (c, at) => Math.min(media[c.file].dur - .001, c.in + (at - c.start) * c.speed);
function player(c) {
  let v = players.get(c.id);
  if (!v) { v = makeVideo(c.file); v.onloadeddata = v.onseeked = () => { if (!playing && !exporting) draw(); }; players.set(c.id, v); }
  return v;
}
async function seekVideos(at) {
  for (const c of visible(at).filter(c => media[c.file]?.kind === 'video')) {
    const v = player(c), want = wanted(c, at);
    if (v.readyState < 2) await once(v, 'loadeddata');
    if (Math.abs(v.currentTime - want) > .001) { const done = once(v, 'seeked'); v.currentTime = want; await done; }
  }
}
function pause() { playing = false; sources.forEach(s => s.stop()); sources = []; players.forEach(v => v.pause()); $('#play').classList.remove('on'); }
function schedule(ctx, from, at) {
  return clips.filter(c => audios[c.file] && !c.hidden && end(c) > from).map(c => {
    const s = ctx.createBufferSource(), vol = ctx.createGain(), skip = Math.max(0, from - c.start);
    s.buffer = stretch(c.file, c.speed || 1); vol.gain.value = c.volume ?? 1; s.connect(vol).connect(ctx.destination);
    s.start(at + Math.max(0, c.start - from), c.in / (c.speed || 1) + skip, c.dur - skip);
    return s;
  });
}

// ---------- Page-level handlers ----------
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files].map(f => api.pathOf(f))); });
// Drag on the preview to move the selected layer
$('#screen').onpointerdown = e => {
  const c = sel;
  if (!c || c.track !== 'v' || exporting) return;
  pause(); remember();
  const r = screen.getBoundingClientRect(), x = c.x, y = c.y;
  drag(ev => { const k = Math.min(r.width / screen.width, r.height / screen.height); c.x = x + (ev.clientX - e.clientX) / (screen.width * k); c.y = y + (ev.clientY - e.clientY) / (screen.height * k); draw(); }, () => { save(); inspector(); });
};

// ---------- Controls ----------
$('#lang').value = lang;
$('#lang').onchange = e => { lang = e.target.value; localStorage.setItem('lang', lang); msg(''); translate(); timeline(); inspector(); };
$('#import').onclick = async () => importFiles(await api.pickAudio());
$('#pick').onclick = async () => { const p = await api.pick(); if (!p) return; projectFile = null; await useFolder(p); showName(); };
$('#play').onclick = () => playing ? pause() : play();
$('#toStart').onclick = () => { pause(); seek(0); $('#tl').scrollLeft = 0; };
const setTool = v => { tool = v; $('#sel').classList.toggle('on', v === 'sel'); $('#cut').classList.toggle('on', v === 'cut'); $('#tl').classList.toggle('cutting', v === 'cut'); };
$('#sel').onclick = () => setTool('sel');
$('#cut').onclick = () => setTool('cut');
const splitHead = () => split(sel && t > sel.start && t < end(sel) ? sel : clips.findLast(c => t > c.start && t < end(c)), t);
$('#split').onclick = splitHead; $('#del').onclick = remove; $('#undo').onclick = undo;
$('#grip').onpointerdown = e => { const y = e.clientY, h = $('#timeline').offsetHeight; drag(ev => $('#timeline').style.height = Math.max(120, Math.min(innerHeight * .6, h + y - ev.clientY)) + 'px'); };
Object.assign(L.en, { tabMedia: 'Media', close: 'Close', start: 'Export', timing: 'Speed and audio', transform: 'Transform', color: 'Color', fades: 'Fades', texts: 'Text', reset: 'Reset adjustments' });
Object.assign(L.es, { tabMedia: 'Medios', close: 'Cerrar', start: 'Exportar', timing: 'Velocidad y audio', transform: 'Transformar', color: 'Color', fades: 'Fundidos', texts: 'Texto', reset: 'Restablecer ajustes' });
$('#export').onclick = () => { if (!clips.length) return msg(tr('empty')); pause(); msg(''); $('#prog').hidden = true; $('#dlg').showModal(); };
$('#go').onclick = async () => {
  const out = await api.saveAs();
  if (!out) return;
  $('#go').disabled = $('#close').disabled = true;
  await render(out);
  $('#go').disabled = $('#close').disabled = false;
};
$('#close').onclick = () => { msg(''); $('#dlg').close(); };
$('#dlg').addEventListener('cancel', e => { if (exporting) e.preventDefault(); });
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  document.querySelectorAll('nav button').forEach(o => { o.classList.toggle('on', o === b); $('#' + o.dataset.tab).hidden = o !== b; });
});
addEventListener('dragenter', () => document.body.classList.add('dragging'));
for (const ev of ['dragend', 'drop']) addEventListener(ev, () => document.body.classList.remove('dragging'), true);
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
$('#cancel').onclick = () => stop = true;
addEventListener('keydown', e => {
  if (exporting || document.querySelector('dialog[open]') || e.target.matches('textarea,input:not([type=range]):not([type=checkbox])')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k !== 'z' && k !== 'a') return;   // Ctrl+C / V / X / D / S are handled elsewhere
  if (k === ' ') { e.preventDefault(); playing ? pause() : play(); }
  else if (k === 'z' && e.ctrlKey) undo();
  else if (k === 'a' && e.ctrlKey) { e.preventDefault(); select([...clips]); }
  else if (k === 'escape') select([]);
  else if (k === 'c') setTool('cut'); else if (k === 'v') setTool('sel');
  else if (k === 's') splitHead();
  else if (k === 't' && !e.ctrlKey) $('#addtext').onclick();
  else if (k === 'arrowleft' || k === 'arrowright') { e.preventDefault(); pause(); seek(Math.max(0, Math.min(total(), t + (k === 'arrowleft' ? -1 : 1) / 30))); }
  else if (k === 'home') { pause(); seek(0); } else if (k === 'delete') remove();
});

(async () => {
  if (document.readyState !== 'complete') await new Promise(r => addEventListener('load', r, { once: true }));   // every script first
  const test = await api.testInfo();
  encoders = await api.encoders();
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'no detectada';
  gpuName = gpu; translate();
  await startup(test);
  inspector(); timeline();
  if (test) {
    const load = $('#msg').textContent, keep = localStorage.getItem('p:' + proj.key);
    clips = []; proj.scenes.forEach((f, i) => add(f, 'v', i * .4));
    clips.forEach(c => c.dur = .4); if (proj.audios[0]) add(proj.audios[0], 'a', 0);
    clips.filter(c => c.track === 'a').forEach(c => c.dur = 2);
    vlanes = 3; for (const [i, m] of (test.media || []).entries()) { await importFiles([m]); add(m, 'v', 0, 1 + i); sel.dur = 2; sel.zoom = .4; sel.x = i ? .25 : -.25; }
    lanes = 2; add(proj.audios[0], 'a', 0, 1); setSpeed(sel, 2); const speedDur = sel.dur; timeline();
    await render(test.out, 2);
    projectFile = test.out + '.tfproj'; await writeProject(); const count = clips.length; clips = []; await openHere(projectFile); const reopened = clips.length === count && !dirty();
    lang = 'es'; translate(); lang = 'en'; translate();
    keep ? localStorage.setItem('p:' + proj.key, keep) : localStorage.removeItem('p:' + proj.key);
    localStorage.removeItem('folder');
    const wide = [...document.querySelectorAll('aside,header')].filter(e => e.scrollWidth > e.clientWidth).length;
    api.testDone(JSON.stringify({ gpu, encoders: encoders.map(e => e.id), media: Object.keys(media).length, layers: $('#v').querySelectorAll('.track').length, reopened, speedDur, fullDur: audios[proj.audios[0]].buf.duration, lanes: $('#a').children.length, scenes: Object.keys(scenes).length, audios: Object.keys(audios).length, load, overflow: wide, thumbs: document.querySelectorAll('.item canvas').length, result: $('#msg').textContent }));
  }
})();
