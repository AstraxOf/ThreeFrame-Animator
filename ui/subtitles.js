// ---------- Subtitles: manual import (.srt / .vtt / typed) and the add_subtitles MCP tool ----------
// Each subtitle is a normal text clip marked sub:true, so it can be edited, moved and exported like any text.
Object.assign(L.en, { subs: 'Subtitles', subFile: 'Load .srt / .vtt', subHelp: 'Paste SRT/VTT, or write one subtitle per line (they are placed one after another from the playhead).', subPos: 'Position', subBottom: 'Bottom', subMiddle: 'Middle', subTop: 'Top', subOffset: 'Offset (s)', subReplace: 'Replace current subtitles', subAdd: 'Add subtitles', subStyle: 'Apply style to current', subSave: 'Save .srt', subNone: 'No subtitles found in that text', subDone: 'subtitles added' });
Object.assign(L.es, { subs: 'Subtítulos', subFile: 'Cargar .srt / .vtt', subHelp: 'Pega SRT/VTT, o escribe un subtítulo por línea (se colocan uno tras otro desde el cabezal).', subPos: 'Posición', subBottom: 'Abajo', subMiddle: 'Centro', subTop: 'Arriba', subOffset: 'Desfase (s)', subReplace: 'Reemplazar los subtítulos actuales', subAdd: 'Añadir subtítulos', subStyle: 'Aplicar estilo a los actuales', subSave: 'Guardar .srt', subNone: 'No se encontraron subtítulos en ese texto', subDone: 'subtítulos añadidos' });

const SUB_Y = { bottom: .34, middle: 0, top: -.36 };
const TIMING = /((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/;
const seconds = v => v.replace(',', '.').split(':').reduce((sum, part) => sum * 60 + +part, 0);

function parseSubtitles(source, from = 0) {
  const clean = String(source).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const strip = s => s.replace(/<[^>]*>|\{\\[^}]*\}/g, '').trim();
  if (TIMING.test(clean)) return clean.split(/\n\s*\n/).flatMap(block => {
    const rows = block.split('\n'), i = rows.findIndex(r => TIMING.test(r));
    if (i < 0) return [];
    const [, a, b] = rows[i].match(TIMING), text = strip(rows.slice(i + 1).join('\n'));
    return text ? [{ start: seconds(a), end: seconds(b), text }] : [];
  });
  let at = from;   // plain lines: reading time from the length of each one
  return clean.split('\n').map(strip).filter(Boolean).map(text => {
    const length = Math.min(6, Math.max(1.2, text.length / 15)), cue = { start: at, end: at + length, text };
    at += length;
    return cue;
  });
}

const subtitleClips = () => clips.filter(c => c.kind === 'text' && c.sub);
function subStyle({ position = 'bottom', size = 54, color = '#ffffff', background = true }) {
  if (!(position in SUB_Y)) throw new Error('position must be bottom, middle or top');
  if (!(size >= 8 && size <= 300)) throw new Error('size must be 8-300');
  return { y: SUB_Y[position], size, color, bg: !!background };
}

function addSubtitles(cues, { offset = 0, replace = false, ...style } = {}) {
  if (!proj) throw new Error(tr('noFolder'));
  if (!Array.isArray(cues) || !cues.length) throw new Error(tr('subNone'));
  if (cues.length > 2000) throw new Error('At most 2000 subtitles at once');
  const look = subStyle(style), list = [];
  const sorted = cues.map((c, i) => {
    const start = +c.start + offset, end = +(c.end ?? +c.start + +c.duration) + offset, text = String(c.text ?? '').trim();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || !text) throw new Error('Subtitle ' + (i + 1) + ' needs text, start and end (end after start)');
    return { start: Math.max(0, start), end, text };
  }).filter(c => c.end > .1).sort((a, b) => a.start - b.start);
  for (const c of sorted) {   // one line of subtitles: same instant is joined, overlaps are trimmed
    const last = list.at(-1);
    if (last && c.start - last.start < .1) { last.text += '\n' + c.text; last.end = Math.max(last.end, c.end); continue; }
    if (last) last.end = Math.min(last.end, c.start);
    list.push(c);
  }
  if (!list.length) throw new Error(tr('subNone'));

  const keep = replace ? clips.filter(c => !(c.kind === 'text' && c.sub)) : clips;
  const free = lane => !keep.some(c => c.track === 'v' && c.lane === lane && list.some(q => q.start < end(c) - .01 && q.end > c.start + .01));
  // reuse the subtitle layer when it has room, otherwise a new layer on top
  let lane = subtitleClips().map(c => c.lane).find(free);
  if (lane === undefined) lane = Math.max(-1, ...keep.filter(c => c.track === 'v').map(c => c.lane)) + 1;
  if (lane > 19) throw new Error('There is no free layer for the subtitles');

  remember(); pause();
  clips = keep;
  if (lane >= vlanes) { vlanes = lane + 1; localStorage.setItem('vl:' + proj.key, vlanes); }
  const added = list.map(q => ({ id: crypto.randomUUID(), kind: 'text', sub: true, file: 'text:' + crypto.randomUUID(), track: 'v', lane, start: q.start, dur: q.end - q.start, in: 0, speed: 1, volume: 1, zoom: 1, x: 0, opacity: 1, brightness: 1, contrast: 1, saturation: 1, fadeIn: 0, fadeOut: 0, text: q.text, font: 'Segoe UI', bold: true, bgColor: '#000000', ...look }));
  clips.push(...added);
  sel = null; multi.clear(); changed();
  return { added: added.length, layer: lane, from: added[0].start, to: added.at(-1).start + added.at(-1).dur };
}

actions.add_subtitles = ({ cues, srt, ...options }) => addSubtitles(cues || parseSubtitles(srt || ''), options);

// ----- window -----
const subCss = document.createElement('style');
subCss.textContent = `#subdlg{width:600px;max-height:90vh;overflow:auto;padding:0 22px 22px}
#subtext{width:100%;height:190px;margin:8px 0;font:12px/1.5 Consolas,monospace;border:1px solid var(--line);border-radius:8px;padding:10px;user-select:text}
#subdlg .form{grid-template-columns:1fr 1fr;border:0}#subdlg label{grid-template-columns:90px minmax(0,1fr)}#subdlg label>*+*{grid-column:2;width:100%}
#subdlg input[type=number]{font:inherit;color:var(--text);background:var(--raise);border:0;border-radius:6px;padding:5px 9px}
#subdlg input[type=checkbox]{width:auto}#suberr{color:#ff9b9b;margin-bottom:8px}`;
document.head.append(subCss);

const subDlg = document.createElement('dialog');
subDlg.id = 'subdlg';
subDlg.innerHTML = `<div class="mhead"><h2 data-i18n="subs"></h2><button id="subclose" data-i18n="close"></button></div>
<button id="subpick" data-i18n="subFile"></button><input id="subfile" type="file" accept=".srt,.vtt,.txt" hidden>
<textarea id="subtext" spellcheck="false"></textarea><small data-i18n="subHelp"></small>
<div class="form" style="margin-top:12px">
<label><span data-i18n="subPos"></span><select id="subpos">${['bottom', 'middle', 'top'].map(k => `<option value="${k}" data-i18n="sub${k[0].toUpperCase() + k.slice(1)}"></option>`).join('')}</select></label>
<label><span data-i18n="size"></span><input id="subsize" type="number" min="8" max="300" value="54"></label>
<label><span data-i18n="textColor"></span><input id="subcolor" type="color" value="#ffffff"></label>
<label><span data-i18n="subOffset"></span><input id="suboffset" type="number" step="0.1" value="0"></label>
<label><span data-i18n="background"></span><input id="subbg" type="checkbox" checked></label>
</div>
<label style="display:flex;gap:8px;margin-bottom:10px"><input id="subreplace" type="checkbox"><span data-i18n="subReplace"></span></label>
<small id="suberr" role="alert"></small>
<div class="actions"><button id="subsave" data-i18n="subSave"></button><button id="substyle" data-i18n="subStyle"></button><button id="subadd" class="primary" data-i18n="subAdd"></button></div>`;
document.body.append(subDlg);

const subButton = document.createElement('button');
subButton.id = 'subbtn';
subButton.innerHTML = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 11h4M13 11h4M7 15h7M16 15h1"/></svg><span data-i18n="subs"></span>';
$('#addtext').after(subButton);

const readOptions = () => ({ position: $('#subpos').value, size: +$('#subsize').value, color: $('#subcolor').value, background: $('#subbg').checked });
const attempt = work => { $('#suberr').textContent = ''; try { work(); } catch (e) { $('#suberr').textContent = e.message; } };
subButton.onclick = () => { if (exporting) return; if (!proj) return msg(tr('noFolder')); $('#suberr').textContent = ''; subDlg.showModal(); };
$('#subclose').onclick = () => subDlg.close();
$('#subpick').onclick = () => $('#subfile').click();
$('#subfile').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  const bytes = await file.arrayBuffer();
  let content;   // many .srt files are saved in the old Windows encoding
  try { content = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { content = new TextDecoder('windows-1252').decode(bytes); }
  $('#subtext').value = content;
  e.target.value = '';
};
$('#subadd').onclick = () => attempt(() => {
  const result = addSubtitles(parseSubtitles($('#subtext').value, t), { ...readOptions(), offset: +$('#suboffset').value || 0, replace: $('#subreplace').checked });
  subDlg.close();
  toast(result.added + ' ' + tr('subDone'));
});
$('#substyle').onclick = () => attempt(() => {
  const current = subtitleClips();
  if (!current.length) throw new Error(tr('subNone'));
  const look = subStyle(readOptions());
  remember(); current.forEach(c => Object.assign(c, look)); changed(); subDlg.close();
});
$('#subsave').onclick = () => attempt(() => {
  const current = subtitleClips().sort((a, b) => a.start - b.start);
  if (!current.length) throw new Error(tr('subNone'));
  const stamp = v => new Date(Math.round(v * 1000)).toISOString().slice(11, 23).replace('.', ',');
  const content = current.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.start + c.dur)}\n${c.text}\n`).join('\n');
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type: 'text/plain' })), download: 'subtitles.srt' });
  link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
