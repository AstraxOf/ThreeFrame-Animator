// ---------- Transitions, player controls, stateful scenes, MCP ----------
Object.assign(L.en, { transition: 'Transition (start of clip)', type: 'Type', duration: 'Duration', applyAll: 'Apply to all cuts', none: 'None', fade: 'Cross dissolve', black: 'Through black', white: 'Flash white', slideLeft: 'Slide left', slideUp: 'Slide up', wipe: 'Wipe', zoomIn: 'Zoom', theater: 'Large preview', full: 'Full screen', mcp: 'MCP connector', mcpOn: 'Activate', mcpOff: 'Deactivate', active: 'Active', inactive: 'Inactive', copy: 'Copy', tools: 'Tools exposed to the AI', activity: 'Activity', mcpNote: 'Only programs on this PC that have the key can connect.' });
Object.assign(L.es, { transition: 'Transición (inicio del clip)', type: 'Tipo', duration: 'Duración', applyAll: 'Aplicar a todos los cortes', none: 'Ninguna', fade: 'Fundido cruzado', black: 'Fundido a negro', white: 'Destello blanco', slideLeft: 'Deslizar izquierda', slideUp: 'Deslizar arriba', wipe: 'Barrido', zoomIn: 'Zoom', theater: 'Vista grande', full: 'Pantalla completa', mcp: 'Conector MCP', mcpOn: 'Activar', mcpOff: 'Desactivar', active: 'Activo', inactive: 'Inactivo', copy: 'Copiar', tools: 'Herramientas disponibles para la IA', activity: 'Actividad', mcpNote: 'Solo pueden conectarse programas de este PC que tengan la clave.' });
const TRANSITIONS = ['none', 'fade', 'black', 'white', 'slideLeft', 'slideUp', 'wipe', 'zoomIn'];
const tdur = c => c.transition && c.transition !== 'none' && composes(c) ? Math.min(c.transDur ?? .6, c.dur) : 0;

// Active clips, plus the outgoing one while a transition runs
function visible(at) {
  const all = clips.filter(c => c.track === 'v' && !c.hidden && (exporting || !pending.has(c.id))), out = [];
  for (const c of all.filter(c => at >= c.start && at < end(c)).sort((a, b) => a.lane - b.lane)) {
    if (at < c.start + tdur(c)) { const prev = all.find(o => o !== c && o.lane === c.lane && Math.abs(end(o) - c.start) < .05); if (prev) out.push(prev); }
    out.push(c);
  }
  return out;
}
function draw() {
  const W = screen.width, H = screen.height, at = now();
  g.globalAlpha = 1; g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  $('#time').textContent = clock(t) + ' / ' + clock(total());
  $('#scrub').max = total() || 1; $('#scrub').value = t;
  const items = stack(visible(at), at), active = items.map(x => x.c);
  players.forEach((v, id) => { if (!active.some(c => c.id === id)) v.pause(); });
  items.forEach(({ c, tf }, i) => {
    const out = at >= end(c), next = out ? active[i + 1] || c : c;
    const d = tdur(next), p = d ? Math.min(1, (at - next.start) / d) : 1, type = p < 1 ? next.transition : 'none';
    let alpha = 1, dx = 0, dy = 0, scale = 1;
    if (type === 'fade' && !out) alpha = p;
    if (type === 'black') alpha = Math.max(0, out ? 1 - 2 * p : 2 * p - 1);
    if (type === 'white') alpha = (out ? p < .5 : p >= .5) ? 1 : 0;
    if (type === 'slideLeft') dx = (out ? -p : 1 - p) * W;
    if (type === 'slideUp') dy = (out ? -p : 1 - p) * H;
    if (type === 'zoomIn' && !out) { alpha = p; scale = 1 + (1 - p) * .5; }
    g.save();
    if (type === 'wipe' && !out) { g.beginPath(); g.rect(0, 0, W * p, H); g.clip(); }
    layer(c, at, alpha, dx, dy, scale, tf);
    g.restore();
    if (type === 'white' && !out) { g.globalAlpha = 1 - Math.abs(2 * p - 1); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  });
}
function layer(c, at, alpha, dx, dy, scale, tf) {
  if (c.kind === 'text') return drawText(c, at, alpha, dx, dy, scale);
  const W = screen.width, H = screen.height, local = at - c.start, s = scenes[c.file];
  let el, sw, sh;
  if (s) { s.time = (tf ? tf.t : c.in + local * c.speed) * 1000; s.win.__tf?.(tf || null); s.win.__quality?.(playing ? 1.5 : 2); s.win.__seek(s.time); el = s.canvas; sw = el.width; sh = el.height; }
  else if (media[c.file].kind === 'image') { el = media[c.file].el; sw = el.naturalWidth; sh = el.naturalHeight; }
  else {
    el = player(c); const want = wanted(c, at);
    if (playing) { el.playbackRate = c.speed; if (el.paused) el.play().catch(() => {}); if (!el.seeking && Math.abs(el.currentTime - want) > .25) el.currentTime = want; }
    else if (!exporting) { el.pause(); if (Math.abs(el.currentTime - want) > .03) el.currentTime = want; }
    sw = el.videoWidth; sh = el.videoHeight;
    if (!sw) return;
  }
  const fades = Math.min(1, c.fadeIn ? local / c.fadeIn : 1, c.fadeOut && local < c.dur ? (c.dur - local) / c.fadeOut : 1);
  g.globalAlpha = alpha * (c.opacity ?? 1) * Math.max(0, fades);
  if (c.brightness !== 1 || c.contrast !== 1 || c.saturation !== 1) g.filter = `brightness(${c.brightness}) contrast(${c.contrast}) saturate(${c.saturation})`;
  const fit = Math.min(W / sw, H / sh) * c.zoom * scale, w = sw * fit, h = sh * fit;
  g.drawImage(el, (W - w) / 2 + c.x * W + dx, (H - h) / 2 + c.y * H + dy, w, h);
  g.filter = 'none';
  if (s && c.showText) { g.save(); g.translate(dx, dy); const S = Math.min(W, H); text(c.title, H * .065, S * .032, W); text(c.subtitle, H * .86, S * .045, W); g.restore(); }
}

// Scenes that add up frame deltas cannot rewind cleanly: reload them
const reloading = new Set();
async function reloadScene(file) {
  if (reloading.has(file)) return;
  reloading.add(file);
  const old = scenes[file];
  try { await loadScene(file); scenes[file].thumb = old.thumb; old.frame.remove(); } finally { reloading.delete(file); }
}
async function freshScenes() {
  for (const file of new Set(clips.map(c => c.file))) if (scenes[file]?.stateful) await reloadScene(file);
}
async function prepareScenes(at) {
  const active = visible(at);
  for (const c of active) {
    const s = scenes[c.file];
    if (s?.stateful && at < end(c) && active.filter(o => o.file === c.file).length === 1 && (c.in + (at - c.start) * c.speed) * 1000 < s.time - 1000) await reloadScene(c.file);
  }
}
let settle;
function refreshLater() {
  clearTimeout(settle);
  settle = setTimeout(async () => { if (!playing && !exporting) { await prepareScenes(now()); draw(); } }, 250);
}

function transitionFields(field, range, section, c) {
  section('transition');
  field('type', 'transition', { tag: 'select', innerHTML: TRANSITIONS.map(k => `<option value="${k}">${tr(k)}</option>`).join(''), value: c.transition || 'none' });
  range('duration', 'transDur', .1, 2, .1);
  const all = Object.assign(document.createElement('button'), { textContent: tr('applyAll') });
  all.onclick = () => { remember(); clips.forEach(o => { if (o.track === 'v' && o.start > 0) { o.transition = c.transition; o.transDur = c.transDur; } }); changed(); };
  $('#insp').append(all);
}

// Player: scrub bar, large preview, full screen
$('#scrub').oninput = e => { pause(); seek(+e.target.value); refreshLater(); };
Object.assign(L.en, { normal: 'Normal view', exitFull: 'Exit full screen' });
Object.assign(L.es, { normal: 'Vista normal', exitFull: 'Minimizar' });
// The label says what the next click will do; also covers leaving with Esc
function viewLabels() {
  for (const [id, key] of [['#theater', document.body.classList.contains('theater') ? 'normal' : 'theater'], ['#full', document.fullscreenElement ? 'exitFull' : 'full']]) {
    $(id).dataset.i18n = key; $(id).textContent = tr(key);
  }
}
document.addEventListener('fullscreenchange', viewLabels);
$('#theater').onclick = () => { document.body.classList.toggle('theater'); viewLabels(); };
$('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('#view').requestFullscreen();
addEventListener('pointerup', refreshLater);

// ---------- MCP ----------
let mcp = { on: false, tools: [] };
const log = [];
Object.assign(L.en, { connect: 'Connect your AI', hidden: 'Your folder and key are hidden here. Copy gives the complete text.', hint_codeStdio: 'Run this in a terminal.', hint_desktop: 'Add this to claude_desktop_config.json and restart Claude Desktop.', hint_entry: 'Add this to the "servers" list of your MCP bridge.', hint_code: 'Connect by URL from a terminal.', copied: 'Copied' });
Object.assign(L.es, { connect: 'Conecta tu IA', hidden: 'Aquí se ocultan tu carpeta y tu clave. Copiar entrega el texto completo.', hint_codeStdio: 'Ejecuta esto en una terminal.', hint_desktop: 'Añádelo a claude_desktop_config.json y reinicia Claude Desktop.', hint_entry: 'Añádelo a la lista "servers" de tu puente MCP.', hint_code: 'Conexión por URL desde una terminal.', copied: 'Copiado' });
let client = 'codeStdio';
const masked = text => text.replace(/[A-Za-z]:[^"\n]*?mcp-bridge\.js/g, (lang === 'es' ? '<carpeta-del-editor>' : '<editor-folder>') + '/mcp-bridge.js').replace(/Bearer [0-9a-f]+/g, 'Bearer ••••••••');
function mcpPanel() {
  $('#mcpstate').textContent = tr(mcp.on ? 'active' : 'inactive') + (mcp.on ? ' · ' + mcp.url : '');
  $('#mcpdot').classList.toggle('live', mcp.on);
  $('#mcptoggle').textContent = tr(mcp.on ? 'mcpOff' : 'mcpOn');
  $('#mcpbtn').classList.toggle('on', mcp.on);
  document.querySelectorAll('[data-client]').forEach(b => b.classList.toggle('on', b.dataset.client === client));
  $('#mcphint').textContent = tr('hint_' + client);
  $('#mcpsnippet').textContent = masked(mcp[client] || '');
  $('#mcpcopy').textContent = tr('copy');
  $('#mcpcount').textContent = '(' + mcp.tools.length + ')';
  $('#mcptools').replaceChildren(...mcp.tools.map(x => Object.assign(document.createElement('span'), { textContent: x.name, title: x.description })));
  $('#mcplog').textContent = log.slice(-8).join('\n');
}
$('#mcpbtn').onclick = async () => { mcp = await api.mcpInfo(); mcpPanel(); skSaved = (await api.sketchfab({ op: 'status' })).saved; $('#skkey').value = ''; $('#skkey').type = 'password'; skPanel(); $('#mcpdlg').showModal(); };
$('#mcptoggle').onclick = async () => { try { mcp = await api.mcpToggle(!mcp.on); mcpPanel(); } catch (e) { $('#mcpstate').textContent = e.message; } };
$('#mcpclose').onclick = () => $('#mcpdlg').close();
document.querySelectorAll('[data-client]').forEach(b => b.onclick = () => { client = b.dataset.client; mcpPanel(); });
$('#mcpcopy').onclick = async () => { await navigator.clipboard.writeText(mcp[client] || ''); $('#mcpcopy').textContent = tr('copied'); };

Object.assign(L.en, { skSaved: 'Token saved', skMissing: 'No token saved', skSave: 'Save token', skRemove: 'Remove', skShow: 'Show', skHide: 'Hide', skChecking: 'Checking…', skHelp: 'Needed to download models. Copy it from sketchfab.com/settings/password (API token). It is stored encrypted on this PC.', skPlaceholder: 'Paste your API token', skCredit: 'Each Sketchfab model has its own license: credit the author.' });
Object.assign(L.es, { skSaved: 'Token guardado', skMissing: 'Sin token guardado', skSave: 'Guardar token', skRemove: 'Quitar', skShow: 'Ver', skHide: 'Ocultar', skChecking: 'Comprobando…', skHelp: 'Necesario para descargar modelos. Cópialo de sketchfab.com/settings/password (API token). Se guarda cifrado en este PC.', skPlaceholder: 'Pega tu token de API', skCredit: 'Cada modelo de Sketchfab tiene su licencia: cita al autor.' });
let skSaved = false;
function skPanel(note) {
  $('#skstate').textContent = note || tr(skSaved ? 'skSaved' : 'skMissing');
  $('#skdot').classList.toggle('live', skSaved);
  $('#skkey').placeholder = skSaved ? '••••••••••••••••' : tr('skPlaceholder');
  $('#skshow').textContent = tr($('#skkey').type === 'password' ? 'skShow' : 'skHide');
  $('#skremove').hidden = !skSaved;
}
const skError = e => e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
async function skSave() {
  const key = $('#skkey').value.trim();
  if (!key) return $('#skkey').focus();
  $('#sksave').disabled = true; skPanel(tr('skChecking'));
  try {
    const got = await api.sketchfab({ op: 'saveKey', args: { key } });
    skSaved = true; $('#skkey').value = ''; $('#skkey').type = 'password';
    skPanel(tr('skSaved') + ' · ' + got.user);
  } catch (e) { skPanel(skError(e)); }
  $('#sksave').disabled = false;
}
$('#sksave').onclick = skSave;
$('#skkey').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); skSave(); } };
$('#skshow').onclick = () => { $('#skkey').type = $('#skkey').type === 'password' ? 'text' : 'password'; $('#skshow').textContent = tr($('#skkey').type === 'password' ? 'skShow' : 'skHide'); };
$('#skremove').onclick = async () => { skSaved = (await api.sketchfab({ op: 'removeKey' })).saved; skPanel(); };

const need = (cond, message) => { if (!cond) throw new Error(message); };
const clipById = id => { const c = clips.find(c => c.id === id); need(c, 'No clip with id ' + id); return c; };
const snapshot = () => ({ folder: proj?.folder || null, project: projectFile, format: proj?.format || null, duration: total(), videoLayers: vlanes, audioTracks: lanes, clips: clips.map(c => ({ ...c, duration: c.dur, layer: c.lane })) });
const EDITABLE = ['start', 'in', 'speed', 'volume', 'zoom', 'x', 'y', 'opacity', 'brightness', 'contrast', 'saturation', 'fadeIn', 'fadeOut', 'title', 'subtitle', 'showText', 'hidden', 'text', 'size', 'color', 'font', 'bg', 'bgColor', 'bold'];
function toLane(c, layer) {
  need(Number.isInteger(layer) && layer >= 0 && layer < 20, 'layer must be 0-19');
  c.lane = layer;
  if (c.track === 'a') { lanes = Math.max(lanes, layer + 1); localStorage.setItem('l:' + proj.key, lanes); }
  else { vlanes = Math.max(vlanes, layer + 1); localStorage.setItem('vl:' + proj.key, vlanes); }
}
const samePath = (a, b) => [a, b].map(x => String(x).replace(/[\\/]+/g, '/').replace(/\/$/, '').toLowerCase()).reduce((x, y) => x === y);
// Reload edited scenes and add new files without removing anything from the screen
async function rescan() { await lock(async () => changedFiles(Object.keys(await api.stamps()))); }
const actions = {
  get_project: () => ({ ...snapshot(), sceneErrors: problems }),
  list_assets: () => ({ scenes: Object.keys(scenes), scene_parts: Object.fromEntries(Object.entries(scenes).filter(([, s]) => s.parts).map(([f, s]) => [f, s.parts])), images_and_videos: Object.keys(media).map(f => ({ asset: f, kind: media[f].kind, duration: media[f].kind === 'video' ? media[f].dur : null })), audio: Object.keys(audios).filter(f => kind(f) === 'audio').map(f => ({ asset: f, duration: audios[f].buf.duration })) }),
  async open_folder({ path }) {
    const p = await api.open(path); need(p, 'Folder not found');
    if (proj && samePath(p.folder, proj.folder)) await rescan(p);   // already open: refresh in place, keep the timeline
    else { projectFile = null; await useFolder(p); }
    return actions.list_assets();
  },
  async import_media({ paths }) { need(proj, 'Open a scenes folder first'); const imported = await importFiles(paths); return { imported }; },
  add_clip({ asset, start, track, layer = 0, duration }) {
    const type = track === 'audio' || kind(asset) === 'audio' ? 'a' : 'v';
    need(proj && known(asset, type), 'Unknown asset. Use list_assets.');
    need(Number.isInteger(layer) && layer >= 0 && layer < 20, 'layer must be 0-19');
    if (type === 'v' && scenes[asset]?.parts) {
      const made = addParts(asset, start ?? Math.max(0, ...clips.filter(c => c.track === 'v').map(end)), duration > 0 ? duration : undefined);
      return { parts: made.map(c => ({ id: c.id, part: c.part, start: c.start, duration: c.dur, layer: c.lane })) };
    }
    const at = start ?? Math.max(0, ...clips.filter(c => c.track === type && c.lane === layer).map(end));
    const probe = { track: type }; toLane(probe, layer);
    add(asset, type, at, layer);
    if (duration > 0) { sel.dur = duration; changed(); }
    return { id: sel.id, start: sel.start, duration: sel.dur };
  },
  update_clip({ id, duration, layer, ...props }) {
    const c = clipById(id); remember();
    if (props.speed !== undefined) { need(props.speed >= .25 && props.speed <= 3, 'speed must be 0.25-3'); setSpeed(c, props.speed); delete props.speed; }
    for (const k of EDITABLE) if (props[k] !== undefined) c[k] = props[k];
    if (duration > 0) c.dur = duration;
    if (layer !== undefined) toLane(c, layer);
    sel = c; changed(); return c;
  },
  set_transition({ id, type, duration = .6 }) {
    need(TRANSITIONS.includes(type), 'type must be one of ' + TRANSITIONS);
    const list = id ? [clipById(id)] : clips.filter(c => c.track === 'v' && c.start > 0);
    remember(); list.forEach(c => { c.transition = type; c.transDur = duration; }); changed(); return { updated: list.length };
  },
  split_clip({ id, time }) { const c = clipById(id); need(time > c.start && time < end(c), 'time must be inside the clip'); split(c, time); return { first: c.id, second: sel.id }; },
  delete_clip({ id }) { multi.clear(); sel = clipById(id); remove(); return { ok: true }; },
  undo() { undo(); return snapshot(); },
  vaciar_linea_de_tiempo() {
    need(!exporting, 'An export is running');
    const removed = clips.length;
    if (removed) { remember(); pause(); clips = []; sel = null; multi.clear(); changed(); }
    return { ok: true, removed };
  },
  async preview_frame({ time }) {
    for (let i = 0; pending.size && i < 450; i++) await new Promise(r => setTimeout(r, 100));
    pause(); t = Math.max(0, time); await prepareScenes(now()); await seekVideos(now()); seek(t);
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(screen.width * 640 / Math.max(screen.width, screen.height)), height: Math.round(screen.height * 640 / Math.max(screen.width, screen.height)) });
    c.getContext('2d').drawImage(screen, 0, 0, c.width, c.height);
    return { image: c.toDataURL('image/jpeg', .8).split(',')[1] };
  },
  async save_project({ path }) {
    need(proj, 'Open a scenes folder first');
    if (path) { need(/\.tfproj$/i.test(path), 'path must end in .tfproj'); projectFile = proj.key = path; save(); localStorage.setItem('l:' + path, lanes); localStorage.setItem('vl:' + path, vlanes); localStorage.setItem('i:' + path, JSON.stringify(imports)); }
    need(projectFile, 'Give a path ending in .tfproj'); await writeProject(); return { saved: projectFile };
  },
  async open_project({ path }) { if (projectFile && samePath(path, projectFile) && !dirty()) return snapshot(); need(!dirty(), 'Save the current project first'); await openHere(path); need(projectFile === path, 'Could not open that project'); return snapshot(); },
  async export_video({ path, size = 1080, fps = 30, overwrite = false }) {
    need(clips.length, 'The timeline is empty'); need(/\.mp4$/i.test(path), 'path must end in .mp4');
    need(overwrite || !await api.exists(path), 'That file exists. Use another name or overwrite: true.');
    $('#size').value = size === 720 ? '720' : '1080'; $('#fps').value = fps === 60 ? '60' : '30';
    lastExport = path.split(/[\\/]/).pop(); render(path);
    return { started: true, note: 'Check export_status' };
  },
  export_status: () => ({ exporting, progress: +$('#prog').value, message: $('#xmsg').textContent })
};
Object.assign(L.en, { sky: 'HDRI resolution', sky2k: '2K', sky4k: '4K (higher memory use)', skySaved: 'HDRI saved, width: ' });
Object.assign(L.es, { sky: 'Resolución HDRI', sky2k: '2K', sky4k: '4K (mayor uso de memoria)', skySaved: 'HDRI guardado, ancho: ' });
$('#hdri').value = localStorage.getItem('hdri') || '2k';
$('#hdri').onchange = e => localStorage.setItem('hdri', e.target.value);
async function addAsset(got, { start, layer, duration }) {
  if (got.kind === 'image') await importFiles([got.file]);
  else {
    const old = scenes[got.file];
    await loadScene(got.file);
    old?.frame.remove();
    if (!proj.scenes.includes(got.file)) proj.scenes.push(got.file);
    library();
  }
  return actions.add_clip({ asset: got.file, start, layer, duration });
}
actions.sketchfab_search = args => api.sketchfab({ op: 'search', args });
actions.sketchfab_preview = args => api.sketchfab({ op: 'preview', args });
actions.sketchfab_add = async ({ uid, start, layer, duration, motion, transparent, color, compose }) => {
  need(proj, 'Open a folder first (open_folder). The model is saved inside it.');
  const got = await api.sketchfab({ op: 'download', args: { folder: proj.folder, uid, motion, transparent, color, compose } });
  if (compose) return got;
  const added = await addAsset(got, { start, layer, duration });
  return { ...added, asset: got.file, model: got.model, credit: got.credit };
};
actions.add_text = ({ text, ...opts }) => {
  need(proj, 'Open a folder first (open_folder)');
  need(typeof text === 'string' && text.trim(), 'text is required');
  const c = addText({ ...opts, text });
  return { id: c.id, start: c.start, duration: c.dur, layer: c.lane };
};
actions.polyhaven_search = args => api.polyhaven({ op: 'search', args });
actions.polyhaven_preview = args => api.polyhaven({ op: 'preview', args });
actions.polyhaven_add = async ({ id, start, layer, duration, resolution, motion, transparent, color, compose }) => {
  need(proj, 'Open a folder first (open_folder). The asset is saved inside it.');
  const got = await api.polyhaven({ op: 'download', args: { folder: proj.folder, id, resolution, sky: resolution || $('#hdri').value, motion, transparent, color, compose } });
  if (compose) return got;
  if (got.width) msg(tr('skySaved') + got.width + ' px');
  const added = await addAsset(got, { start, layer, duration });
  return { ...added, skyWidth: got.width, asset: got.file, source: 'Poly Haven (CC0)' };
};
api.onMcp(async ({ id, name, args }) => {
  aiWork++;
  log.push(new Date().toLocaleTimeString() + '  ' + name);
  try {
    need(actions[name], 'Unknown tool');
    while (document.body.classList.contains('booting')) await new Promise(r => setTimeout(r, 200));   // a folder is still loading
    need(!exporting || ['get_project', 'export_status'].includes(name), 'An export is running. Wait for it to finish.');
    api.mcpResult({ id, result: await actions[name](args || {}) });
  } catch (e) { api.mcpResult({ id, error: e.message }); }
  finally { aiWork--; }
  if ($('#mcpdlg').open) mcpPanel();
});
