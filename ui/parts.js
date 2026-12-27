// ---------- Scene parts, automatic reload and scene authoring ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
const near = (a, b) => Math.abs(a - b) < .002;
const clipName = c => c.part ? c.partName : base(c.file).replace(/\.html?$/i, '');
const hasCams = c => clips.some(o => o.inst === c.inst && o.cam);
// Zoom, color, fades, transitions and texts of a parts scene live on its camera strips
const composes = c => !c.part || c.cam || !hasCams(c);

// ----- format -----
function normalizeParts(raw) {
  const fail = m => { throw new Error('tf-parts: ' + m); };
  if (!raw || !Array.isArray(raw.parts) || !raw.parts.length) fail('must be {"duration": seconds, "parts": [...]} with at least one part');
  const ids = new Set();
  const parts = raw.parts.map((p, i) => {
    if (!p || !/^[a-z0-9_]+$/i.test(p.id || '')) fail('part ' + (i + 1) + ' needs an "id" with letters, numbers or _ only');
    if (ids.has(p.id)) fail('duplicated id "' + p.id + '"');
    ids.add(p.id);
    const start = Number(p.start), duration = Number(p.duration);
    if (!(start >= 0)) fail('part "' + p.id + '": "start" must be a number of seconds >= 0');
    if (!(duration >= .1)) fail('part "' + p.id + '": "duration" must be a number of seconds >= 0.1');
    return { id: p.id, name: String(p.name || p.id).slice(0, 40), type: String(p.type || 'other'), start, duration };
  });
  const last = Math.max(...parts.map(p => p.start + p.duration));
  const duration = Number(raw.duration ?? last);
  if (!(duration > 0 && duration <= 600)) fail('"duration" must be between 0 and 600 seconds');
  if (last > duration + .001) fail('a part ends at ' + last + ' s but the scene "duration" is ' + duration + ' s');
  const cams = parts.filter(p => p.type === 'camera').sort((a, b) => a.start - b.start);
  cams.forEach((c, i) => { if (i && c.start < cams[i - 1].start + cams[i - 1].duration - .001) fail('cameras "' + cams[i - 1].id + '" and "' + c.id + '" overlap; each camera is a cut, one after another'); });
  const solid = parts.length - cams.length;
  if (!solid) fail('at least one part must not be a camera');
  if (solid > 18) fail('at most 18 non-camera parts');
  return { duration, parts };
}

// ----- strips -----
function makeStrip(file, inst, from, p, lane, limit) {
  const s = scenes[file], dur = Math.max(.1, Math.min(p.duration, limit - p.start));
  return { id: crypto.randomUUID(), file, track: 'v', lane, start: from + p.start, dur, in: 0, speed: 1, volume: 1, zoom: 1, x: 0, y: 0, opacity: 1, brightness: 1, contrast: 1, saturation: 1, fadeIn: 0, fadeOut: 0,
    inst, part: p.id, partName: p.name, cam: p.type === 'camera', base: from, decl: [p.start, dur], showText: true, title: s.title, subtitle: s.sub };
}
// First block of layers that is empty while the scene plays
function freeLanes(n, from, to, list) {
  const busy = i => list.some(c => c.track === 'v' && c.lane === i && from < end(c) - .01 && to > c.start + .01);
  for (let k = 0; k + n <= 20; k++) if (![...Array(n).keys()].some(i => busy(k + i))) return k;
  throw new Error('There are no free layers for ' + n + ' parts at that time');
}
function stripsFor(file, from, inst, first, limit, list) {
  const s = scenes[file], wanted_ = s.parts.filter(p => p.start < limit - .05);
  const solid = wanted_.filter(p => p.type !== 'camera'), cams = wanted_.filter(p => p.type === 'camera');
  const n = solid.length + (cams.length ? 1 : 0);
  const lane = first ?? freeLanes(n, from, from + Math.min(s.duration, limit), list);
  return [...solid.map((p, i) => makeStrip(file, inst, from, p, lane + i, limit)), ...cams.map(p => makeStrip(file, inst, from, p, lane + solid.length, limit))];
}
function growLanes() {
  vlanes = Math.max(vlanes, ...clips.filter(c => c.track === 'v').map(c => c.lane + 1));
  if (proj) localStorage.setItem('vl:' + proj.key, vlanes);
}
function addParts(file, start, limit = Infinity) {
  const made = stripsFor(file, start, crypto.randomUUID(), undefined, limit, clips);
  remember(); pause();
  clips.push(...made); growLanes();
  multi.clear(); sel = made.find(c => c.cam) || made[0]; changed();
  showBuild(made.map(c => c.id));
  return made;
}

// ----- what gets drawn: the strips of one scene become a single render -----
function partState(inst, cam, at, ref) {
  const mine = clips.filter(c => c.inst === inst && c.track === 'v'), parts = {};
  const fx = {};
  for (const c of mine) if (!c.cam && !c.hidden && (exporting || !pending.has(c.id)) && ref >= c.start && ref < end(c)) {
    parts[c.part] = c.in + (at - c.start) * c.speed;
    // position, rotation and size set in the panel
    if (c.ox || c.oy || c.oz || c.ory || (c.osc ?? 1) !== 1) fx[c.part] = [c.ox || 0, c.oy || 0, c.oz || 0, c.ory || 0, c.osc ?? 1];
  }
  return { t: Math.max(0, at - Math.min(...mine.map(c => c.start))), parts, fx, camera: cam ? { id: cam.part, time: cam.in + (at - cam.start) * cam.speed } : null };
}
function stack(active, at) {
  const out = [], done = new Set();
  for (const c of active) {
    if (!c.part) { out.push({ c }); continue; }
    if (done.has(c.inst)) continue;
    done.add(c.inst);
    const mine = active.filter(o => o.inst === c.inst), cams = mine.filter(o => o.cam);
    if (cams.length) {
      cams.sort((a, b) => a.start - b.start);
      // two cameras here means a transition: the scene is rendered once from each
      for (const cam of cams) out.push({ c: cam, tf: partState(c.inst, cam, at, at >= end(cam) ? end(cam) - .001 : at) });
    } else {
      const main = mine.find(o => at < end(o)) || mine[0];
      out.push({ c: main, tf: partState(c.inst, null, at, at >= end(main) ? end(main) - .001 : at) });
    }
  }
  return out;
}

// ----- checks -----
function shot(s, state) {
  s.win.__tf?.(state);
  s.win.__seek(state ? state.t * 1000 : 3000);
  const small = shot.canvas ||= Object.assign(document.createElement('canvas'), { width: 180, height: 320 });
  const x = small.getContext('2d', { willReadFrequently: true });
  x.clearRect(0, 0, small.width, small.height);
  x.drawImage(s.canvas, 0, 0, small.width, small.height);
  s.win.__tf?.(null);
  return x.getImageData(0, 0, small.width, small.height).data;
}
const differs = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) > 12 && ++n > 6) return true; return false; };
const sceneError = s => { if (s.win.__errors?.length) throw new Error('Error in the scene: ' + [...new Set(s.win.__errors)].slice(0, 3).join(' | ')); };
function stateAt(s, time, without, camId) {
  const parts = {}; let camera = null;
  for (const p of s.parts) {
    const on = time >= p.start && time < p.start + p.duration;
    if (p.type === 'camera') { if (camId ? p.id === camId : on) camera = { id: p.id, time: camId ? Math.max(0, Math.min(p.duration, time - p.start)) : time - p.start }; }
    else if (on && p.id !== without) parts[p.id] = time - p.start;
  }
  return { t: time, parts, camera };
}
// Proves the parts really work: every one is registered, renders and can be hidden
function verifyParts(s) {
  const reg = s.win.TF.registered(), warnings = [];
  for (const p of s.parts) {
    const list = p.type === 'camera' ? reg.cameras : reg.parts, call = p.type === 'camera' ? "TF.cam('" + p.id + "', fn)" : "TF.part('" + p.id + "', group, update)";
    if (!list.includes(p.id)) throw new Error('Part "' + p.id + '" is declared but the code never calls ' + call);
  }
  const cams = s.parts.filter(p => p.type === 'camera');
  for (const p of s.parts) {
    const times = [.5, .15, .9].map(k => p.start + p.duration * k);
    if (p.type === 'camera') { shot(s, stateAt(s, times[0])); sceneError(s); continue; }
    const seen = times.some(time => [null, ...cams.map(c => c.id)].some(cam => differs(shot(s, stateAt(s, time, null, cam)), shot(s, stateAt(s, time, p.id, cam)))));
    sceneError(s);
    if (!seen) throw new Error('Hiding part "' + p.id + '" does not change the image in any camera. Put all its objects in the THREE.Group passed to TF.part (not directly in scene) and make sure a camera can see them.');
  }
  const mid = stateAt(s, s.duration / 2), a = shot(s, mid);
  shot(s, stateAt(s, s.duration * .9));
  if (differs(a, shot(s, mid))) warnings.push('The same instant renders differently the second time: something accumulates between frames. Compute everything from the time given to update().');
  if (!a.some((v, i) => i % 4 < 3 && Math.abs(v - a[i % 4]) > 8)) warnings.push('The frame at the middle of the scene is a single flat color.');
  sceneError(s);
  return warnings;
}

// Samples the scene and rejects overlapping, floating or jumping objects (uses solid() of tf_kit)
function qualityCheck(s) {
  if (!s.win.__tfCheck) return;
  const look = time => { const state = stateAt(s, time); s.win.__tf(state); s.win.__seek(time * 1000); const r = s.win.__tfCheck(); s.win.__tf(null); return { ...r, cam: state.camera?.id }; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const turn = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
  // box without its outer 12%: brushing is fine, passing through is not
  const core = o => o.min.map((v, i) => [v + (o.max[i] - v) * .12, o.max[i] - (o.max[i] - v) * .12]);
  const volume = c => c.reduce((n, [a, b]) => n * Math.max(0, b - a), 1);
  const dt = 1 / 30, step = Math.max(.25, s.duration / 240);
  for (let t = 0; t < s.duration - dt; t += step) {
    const a = look(t), b = look(t + dt), at = ' at ' + t.toFixed(2) + ' s';
    for (const o of a.solids) {
      if (!o.float && Math.abs(o.min[1] - o.ground) > .3) throw new Error('Quality: "' + o.name + '" is ' + (o.min[1] > o.ground ? 'floating above' : 'sunk into') + ' the ground' + at + '. Fix its height, or pass ground or float to solid().');
      const n = b.solids.find(x => x.id === o.id);
      if (n && (dist(o.pos, n.pos) / dt > o.maxSpeed || turn(o.rot, n.rot) / dt > 12)) throw new Error('Quality: "' + o.name + '" jumps or snaps around' + at + '. Use track() and follow() for continuous motion.');
    }
    a.solids.forEach((o, i) => a.solids.slice(i + 1).forEach(p => {
      if (o.touch || p.touch) return;
      const x = core(o), y = core(p), both = x.map(([lo, hi], k) => [Math.max(lo, y[k][0]), Math.min(hi, y[k][1])]);
      if (volume(both) > .08 * Math.min(volume(x), volume(y))) throw new Error('Quality: "' + o.name + '" and "' + p.name + '" pass through each other' + at + '. Separate their routes or positions.');
    }));
    if (a.cam && a.cam === b.cam && (dist(a.camera.pos, b.camera.pos) / dt > 40 || turn(a.camera.rot, b.camera.rot) / dt > 6)) throw new Error('Quality: camera "' + a.cam + '" jerks' + at + '. Move it smoothly, or split it into two cuts.');
  }
}

// ----- reload -----
let stamps = {}, chain = Promise.resolve(), problems = {};
const lock = fn => { const r = chain.then(fn); chain = r.catch(() => {}); return r; };
const say2 = (en, es) => lang === 'es' ? es : en;

// Keeps the strips the person edited and follows the file for the untouched ones
function reconcile(file, old, force = []) {
  const s = scenes[file], mine = () => clips.filter(c => c.file === file && c.track === 'v');
  if (!mine().length) return [];
  const before = JSON.stringify(clips);
  if (s.parts) {
    for (const c of mine().filter(c => !c.part)) {
      const rest = clips.filter(o => o !== c);
      let made;
      try { made = stripsFor(file, c.start, crypto.randomUUID(), undefined, Math.max(c.dur, .1), rest); } catch (e) { msg(e.message); continue; }
      clips = [...rest, ...made];
    }
    for (const inst of new Set(mine().filter(c => c.part).map(c => c.inst))) {
      for (const c of mine().filter(c => c.inst === inst)) {
        const p = s.parts.find(p => p.id === c.part);
        if (!p) { clips = clips.filter(o => o !== c); continue; }
        const untouched = near(c.start, c.base + c.decl[0]) && near(c.dur, c.decl[1]) && !c.in && c.speed === 1;
        c.partName = p.name; c.cam = p.type === 'camera';
        if (force.includes(p.id) || untouched) { c.start = c.base + p.start; c.dur = p.duration; c.in = 0; }
        c.decl = [p.start, p.duration];
      }
      const here = clips.filter(c => c.inst === inst);
      if (!here.length) continue;
      // parts that are new in the file (a strip the person deleted is not brought back)
      for (const p of s.parts.filter(p => !old?.parts?.some(o => o.id === p.id) && !here.some(c => c.part === p.id))) {
        const cam = p.type === 'camera' && here.find(c => c.cam);
        const from = here[0].base, lane = cam ? cam.lane : freeLanes(1, from + p.start, from + p.start + p.duration, clips);
        clips.push(makeStrip(file, inst, from, p, lane, Infinity));
      }
    }
  } else if (old?.parts) {
    for (const inst of new Set(mine().filter(c => c.part).map(c => c.inst))) {
      const group = mine().filter(c => c.inst === inst), main = group.find(c => c.cam) || group[0];
      const from = Math.min(...group.map(c => c.start)), to = Math.max(...group.map(end));
      for (const k of ['inst', 'part', 'partName', 'cam', 'base', 'decl']) delete main[k];
      Object.assign(main, { start: from, dur: to - from, in: 0, lane: Math.min(...group.map(c => c.lane)) });
      clips = clips.filter(c => c === main || !group.includes(c));
    }
  }
  if (JSON.stringify(clips) !== before) { history.push(before); if (history.length > 80) history.shift(); growLanes(); sel = null; multi.clear(); save(); }
  return mine().map(c => c.id);
}

// Load the new version beside the old one; swap only if it works
async function reloadFile(file, force) {
  const old = scenes[file];
  await api.good({ file, serveOld: false });
  let s;
  try {
    s = await mountScene(file);
    if (s.parts) verifyParts(s);
    else { shot(s, null); if (!old?.win.__errors?.length) sceneError(s); }
  } catch (e) {
    s?.frame.remove();
    await api.good({ file, serveOld: true });
    problems[file] = e.message;
    msg('⚠ ' + (e.message.startsWith(file) ? '' : file + ': ') + e.message + (old ? say2(' — the previous version is kept', ' — se conserva la versión anterior') : ''));
    return { error: e.message };
  }
  delete problems[file];
  s.win.__seek(3000); s.thumb = thumb(s.canvas, s.canvas.width, s.canvas.height);
  scenes[file] = s; old?.frame.remove();
  await api.good({ file, commit: true });
  if (!proj.scenes.includes(file)) proj.scenes.push(file);
  pause();
  const ids = reconcile(file, old, force);
  msg(''); library(); timeline(); inspector(); draw();
  return { ids };
}

async function changedFiles(files) {
  while (exporting || document.body.classList.contains('booting')) await sleep(300);
  if (!proj) return;
  const now_ = await api.stamps(files);
  const diff = files.filter(f => now_[f] !== stamps[f]);
  if (!diff.length) return;
  const todo = new Set(), shown = [];
  for (const f of diff) {
    if (now_[f] === undefined) { delete stamps[f]; if (scenes[f]) msg('⚠ ' + f + say2(' was deleted; the loaded version is kept', ' se borró; se conserva la versión cargada')); continue; }
    stamps[f] = now_[f];
    const root = !f.includes('/'), k = kind(f);
    if (root && k === 'scene') { todo.add(f); continue; }
    if (root && k && f !== lastExport) {
      const had = media[f] || audios[f];
      try {
        players.clear(); stretched.clear(); await loadMedia(f);
        const list = k === 'audio' ? proj.audios : proj.media;
        if (!list.includes(f)) list.push(f);
        if (had) shown.push(...clips.filter(c => c.file === f).map(c => c.id));
        library(); timeline(); draw();
      } catch (e) { msg(f + ': ' + e.message); }
    }
    // a texture, model or script: reload the scenes that use it
    const name = f.split('/').pop(), users = Object.keys(scenes).filter(x => scenes[x].deps.includes(f) || scenes[x].source.includes(name));
    users.forEach(x => todo.add(x));
    if (!users.length && !k) Object.keys(scenes).filter(x => scenes[x].source.includes(f.split('/')[0] + '/')).forEach(x => todo.add(x));
  }
  for (const f of todo) { const r = await reloadFile(f); if (r.ids) shown.push(...r.ids); }
  if (shown.length) showBuild([...new Set(shown)]);
}
let lastExport = '';
api.onFolder(files => lock(() => changedFiles(files)).catch(e => msg(e.message)));

const watchFolder = useFolder;
useFolder = async function (p) {
  if (!p) return;
  stamps = {}; problems = {}; pending.clear();
  await api.watch(p.folder);
  stamps = await api.stamps();
  await watchFolder(p);
};

// ----- MCP: write scenes (only inside the open folder) -----
const markers = id => ['// <parte:' + id + '>', '// </parte:' + id + '>'];
const PARTS_TAG = /<script[^>]*id=["']tf-parts["'][^>]*>([\s\S]*?)<\/script>/i;
function readParts(html) {
  const m = PARTS_TAG.exec(html);
  need(m, 'The code has no <script type="application/json" id="tf-parts"> block and no "partes" were given. See guia_de_escena.');
  try { return JSON.parse(m[1]); } catch (e) { throw new Error('tf-parts is not valid JSON: ' + e.message); }
}
function writeParts(html, data) {
  const tag = '<script type="application/json" id="tf-parts">\n' + JSON.stringify(data, null, 1).replace(/</g, '\\u003c') + '\n</script>';
  return PARTS_TAG.test(html) ? html.replace(PARTS_TAG, () => tag) : html.replace(/<head[^>]*>/i, m => m + '\n' + tag);
}
const sceneName = name => {
  const file = String(name || '').trim().replace(/\.html?$/i, '') + '.html';
  need(/^[\p{L}\p{N}_][\p{L}\p{N}_ \-]{0,60}\.html$/u.test(file), 'nombre must be a plain file name (letters, numbers, spaces, - or _), without folders');
  return file;
};
async function saveScene(file, html, force, strict = true) {
  need(/<head[^>]*>/i.test(html), 'The code needs a <head> tag');
  const data = normalizeParts(readParts(html));
  need(/TF\.apply\s*\(/.test(html), 'The render loop must call TF.apply() before renderer.render(). See guia_de_escena.');
  need(!/getDelta\s*\(/.test(html), 'Do not use clock.getDelta(): use the time received by update(t)');
  for (const p of data.parts) {
    const [a, b] = markers(p.id), i = html.indexOf(a), j = html.indexOf(b);
    need(i >= 0 && j > i && html.indexOf(a, i + 1) < 0, 'Wrap the code of part "' + p.id + '" exactly once between the lines "' + a + '" and "' + b + '"');
  }
  const temp = '.tf_prueba_' + file;
  await api.writeScene({ name: temp, content: html });
  let s, warnings;
  try { s = await mountScene(temp); warnings = verifyParts(s); if (strict) qualityCheck(s); }
  catch (e) { throw new Error(e.message.split(temp).join(file) + '  (nothing was saved)'); }
  finally { s?.frame.remove(); await api.writeScene({ name: temp, remove: true }); }
  await api.writeScene({ name: file, content: html, backup: true });
  Object.assign(stamps, await api.stamps([file]));
  const r = await reloadFile(file, force);
  need(!r.error, r.error);
  return { data, ids: r.ids, warnings };
}
// Quality bar for new scenes; older scenes can still be opened and edited
function requirePro(html) {
  need(/from\s+['"]app:\/\/ed\/tf_kit\.js['"]/.test(html) && /createStage\s*\(/.test(html), "New scenes must use createStage() from 'app://ed/tf_kit.js'. See guia_de_escena.");
  for (const p of normalizeParts(readParts(html)).parts) {
    const [a, b] = markers(p.id), code = html.slice(html.indexOf(a), html.indexOf(b));
    if (p.type === 'car') need(/contactShadow\s*\(/.test(code), 'Vehicle part "' + p.id + '" needs contactShadow() between its markers');
    if (p.type === 'car' || p.type === 'character') need(/\bsolid\s*\(/.test(code), 'Part "' + p.id + '" must declare its object with solid() so collisions are checked');
    if (p.type === 'character') need(/loadModel\s*\(/.test(code), 'Character part "' + p.id + '" must use a real animated model with loadModel(), not shapes built in code. See guia_de_escena.');
  }
}
const LOOK_KEYS = { exposicion: 'exposure', bloom: 'bloom', niebla_cerca: 'fogNear', niebla_lejos: 'fogFar', hdri: 'hdri', hdri_fondo: 'hdriBackground' };
actions.set_look = args => lock(async () => {
  need(proj, 'No folder is open. Call open_folder first.');
  const file = sceneName(args.nombre);
  const html = await api.writeScene({ name: file, read: true });
  need(html !== null, file + ' does not exist in ' + proj.folder);
  need(html.includes('app://ed/tf_kit.js'), file + ' does not use tf_kit, so it has no look to change');
  const data = readParts(html);
  let look = typeof data.look === 'string' ? { preset: data.look } : { ...data.look };
  if (args.preset) look = { preset: args.preset, ...(look.hdri && { hdri: look.hdri, hdriBackground: look.hdriBackground }) };
  for (const [from, to] of Object.entries(LOOK_KEYS)) if (args[from] !== undefined) look[to] = args[from];
  data.look = look;
  const { warnings } = await saveScene(file, writeParts(html, data), [], false);
  return { archivo: file, look, avisos: warnings };
});
const report = (file, warnings) => ({ archivo: file, duracion_escena: scenes[file].duration, avisos: warnings,
  tiras: clips.filter(c => c.file === file && c.part).map(c => ({ id: c.id, parte: c.part, nombre: c.partName, pista: c.lane, inicio: c.start, duracion: c.dur, oculta: !!c.hidden })) });

actions.crear_escena = args => lock(async () => {
  const { carpeta, nombre, codigo, partes, duracion, inicio, reemplazar = false } = args;
  need(proj, 'No folder is open. Call open_folder first.');
  need(samePath(carpeta || '', proj.folder), 'Scenes can only be written in the open folder: ' + proj.folder + '. Call open_folder first to use another one.');
  need(typeof codigo === 'string' && codigo.trim(), 'codigo is required (the whole HTML of the scene)');
  const file = sceneName(nombre);
  need(reemplazar || (await api.stamps([file]))[file] === undefined, file + ' already exists. Use another nombre, reemplazar: true, or modificar_parte.');
  let html = codigo;
  if (partes) {
    need(/<head[^>]*>/i.test(html), 'The code needs a <head> tag');
    let look;
    try { look = readParts(html).look; } catch {}
    html = writeParts(html, { duration: duracion ?? Math.max(0, ...partes.map(p => (+p.start || 0) + (+p.duration || 0))), look, parts: partes });
  }
  requirePro(html);
  const { warnings } = await saveScene(file, html);
  if (!clips.some(c => c.file === file)) addParts(file, inicio ?? Math.max(0, ...clips.filter(c => c.track === 'v').map(end)));
  else showBuild(clips.filter(c => c.file === file).map(c => c.id));
  return report(file, warnings);
});

actions.modificar_parte = ({ nombre, parte, codigo, titulo, inicio, duracion }) => lock(async () => {
  need(proj, 'No folder is open. Call open_folder first.');
  const file = sceneName(nombre);
  let html = await api.writeScene({ name: file, read: true });
  need(html !== null, file + ' does not exist in ' + proj.folder);
  const data = readParts(html), p = data.parts.find(p => p.id === parte);
  need(p, 'No part "' + parte + '". Parts of ' + file + ': ' + data.parts.map(p => p.id).join(', '));
  need(codigo !== undefined || titulo !== undefined || inicio !== undefined || duracion !== undefined, 'Give codigo, titulo, inicio or duracion');
  if (codigo !== undefined) {
    const [a, b] = markers(parte), i = html.indexOf(a), j = html.indexOf(b);
    need(i >= 0 && j > i, 'The markers of part "' + parte + '" are missing in ' + file);
    const inner = String(codigo).split('\n').filter(l => ![a, b].includes(l.trim())).join('\n').replace(/^\n+|\s+$/g, '');
    html = html.slice(0, i + a.length) + '\n' + inner + '\n' + html.slice(j);
  }
  const retimed = inicio !== undefined || duracion !== undefined;
  if (titulo !== undefined) p.name = titulo;
  if (inicio !== undefined) p.start = inicio;
  if (duracion !== undefined) p.duration = duracion;
  if (retimed || titulo !== undefined) {
    data.duration = Math.max(data.duration || 0, p.start + p.duration);
    html = writeParts(html, data);
  }
  const { warnings, ids } = await saveScene(file, html, retimed ? [parte] : []);
  showBuild(ids.filter(id => clips.find(c => c.id === id)?.part === parte));
  return report(file, warnings);
});
