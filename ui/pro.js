// ---------- ThreeFrame Animator: visual style, settings window and timeline navigation ----------
Object.assign(L.en, { settings: 'Settings', general: 'General', language: 'Language', preview: 'Preview quality', assets: '3D assets', shortcuts: 'Timeline controls', kWheel: 'Wheel', kAlt: 'Alt + wheel', kCtrl: 'Ctrl + wheel', kBar: 'Bottom bar', dWheel: 'Move left and right', dAlt: 'Move up and down through layers', dCtrl: 'Zoom at the pointer', dBar: 'Drag the middle to move, drag an end to zoom' });
Object.assign(L.es, { settings: 'Ajustes', general: 'General', language: 'Idioma', preview: 'Vista previa', assets: 'Recursos 3D', shortcuts: 'Controles de la línea de tiempo', kWheel: 'Rueda', kAlt: 'Alt + rueda', kCtrl: 'Ctrl + rueda', kBar: 'Barra inferior', dWheel: 'Moverse a izquierda y derecha', dAlt: 'Subir y bajar entre capas', dCtrl: 'Zoom donde está el puntero', dBar: 'Arrastra el centro para moverte y un extremo para hacer zoom' });

const proCss = document.createElement('style');
proCss.textContent = `
:root{--bg:#0b0c0f;--panel:#14161b;--raise:#1e2128;--line:#292d36;--text:#e8eaf0;--mute:#8b909d}
header{height:50px;gap:6px;padding:0 14px;border-bottom:1px solid var(--line)}
header .brand{display:flex;align-items:center;gap:9px;margin-right:14px;white-space:nowrap}
header .brand i{width:26px;height:26px;border-radius:7px;background:linear-gradient(135deg,var(--acc),#4a7dff);display:grid;place-items:center;color:#06141a}
header .brand b{font-size:13.5px;letter-spacing:.2px}header .brand b span{font-weight:400;color:var(--mute)}
header button{background:transparent;padding:6px 10px}header button:hover{background:var(--raise)}
header #pick{border:1px solid var(--line)}header #export{background:var(--acc);border-radius:7px}header #export:hover{filter:brightness(1.1)}
header #setbtn{padding:6px 8px}
#top{gap:1px;padding:0;background:var(--line)}#top>*{border-radius:0}
aside h2{font-size:11px;text-transform:uppercase;letter-spacing:.9px;color:var(--mute)}
button,select{transition:background .12s,border-color .12s,filter .12s}
::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-thumb{background:#363b47;border-radius:6px;border:2px solid var(--panel)}::-webkit-scrollbar-track{background:transparent}
#bar{border-top:1px solid var(--line)}
#timeline{grid-template-rows:minmax(0,1fr) 18px}#heads{grid-row:1/-1}
#tl{grid-column:2;grid-row:1}#tl::-webkit-scrollbar:horizontal{height:0}
.track{background:#181b21;border-radius:4px}
#hbar{grid-column:2;grid-row:2;position:relative;margin:3px 6px;background:var(--bg);border-radius:6px;touch-action:none}
#hthumb{position:absolute;top:0;bottom:0;min-width:36px;background:#3a404d;border-radius:6px;cursor:grab}#hthumb:hover{background:#4a5162}
#hthumb i{position:absolute;top:0;bottom:0;width:12px;cursor:ew-resize}#hthumb i::after{content:"";position:absolute;top:2px;bottom:2px;left:3px;width:6px;border-radius:3px;background:var(--text)}
#hthumb .l{left:0}#hthumb .r{right:0}
#setdlg{width:560px;max-height:88vh;overflow:auto;padding:0 22px 22px}
#setdlg h3{font-size:11px;text-transform:uppercase;letter-spacing:.9px;color:var(--mute);margin:18px 0 8px}
#setdlg .form{border:0;margin:0;padding:0}#setdlg label{grid-template-columns:150px minmax(0,1fr)}#setdlg label select{grid-column:2;width:100%}
#keys{display:grid;grid-template-columns:150px 1fr;gap:7px 8px}.ihead{padding:2px 0 4px}.ihead b{display:block;font-size:14px;margin-bottom:2px}#insp h3{font-size:11px;text-transform:uppercase;letter-spacing:.8px;color:var(--mute)}
#keys b{font-weight:600}#keys span{color:var(--mute)}
`;
document.head.append(proCss);

// ----- settings window: existing controls are moved here, their behaviour is unchanged -----
const setdlg = document.createElement('dialog');
setdlg.id = 'setdlg';
setdlg.innerHTML = `<div class="mhead"><h2 data-i18n="settings"></h2><button id="setclose" data-i18n="close"></button></div>
<h3 data-i18n="general"></h3><div class="form" id="setgeneral"><label><span data-i18n="language"></span></label><label><span data-i18n="preview"></span></label></div>
<h3 data-i18n="assets"></h3><div class="form" id="setassets"></div>
<h3>Sketchfab</h3><div id="setsk"></div>
<h3 data-i18n="shortcuts"></h3><div id="keys">${['Wheel', 'Ctrl', 'Alt', 'Bar'].map(k => `<b data-i18n="k${k}"></b><span data-i18n="d${k}"></span>`).join('')}</div>`;
document.body.append(setdlg);
{
  const [language, preview] = setdlg.querySelectorAll('#setgeneral label');
  language.append($('#lang')); preview.append($('#quality'));
  $('#setassets').append($('#hdri').closest('label'));
  const box = $('#mcpdlg .skbox');
  box.previousElementSibling.remove();   // its "Sketchfab" title
  $('#mcpdlg .form').remove();
  $('#setsk').append(box);
}
$('#setbtn').onclick = async () => {
  setdlg.showModal();
  skSaved = (await api.sketchfab({ op: 'status' })).saved; $('#skkey').value = ''; $('#skkey').type = 'password'; skPanel();
};
$('#setclose').onclick = () => setdlg.close();

// ----- Lite mode for small local models -----
Object.assign(L.en, { aiTitle: 'AI connector (MCP)', liteLabel: 'Lite mode', liteHelp: 'For small local models.' });
Object.assign(L.es, { aiTitle: 'Conector de IA (MCP)', liteLabel: 'Modo Lite', liteHelp: 'Para modelos locales pequeños.' });
$('#setsk').insertAdjacentHTML('afterend', '<h3 data-i18n="aiTitle"></h3><div class="form"><label><span data-i18n="liteLabel"></span><input type="checkbox" id="lite" style="justify-self:start"></label></div><small data-i18n="liteHelp"></small>');
$('#lite').onchange = async e => { e.target.checked = (await api.mcpLite(e.target.checked)).lite; };
$('#setbtn').addEventListener('click', async () => { $('#lite').checked = (await api.mcpInfo()).lite; });

// ----- timeline navigation -----
const MIN_PX = 2, MAX_PX = 400;
const view = $('#tl');
const hbar = document.createElement('div');
hbar.id = 'hbar';
hbar.innerHTML = '<div id="hthumb"><i class="l"></i><i class="r"></i></div>';
$('#timeline').append(hbar);
const thumbEl = $('#hthumb');

function syncBar() {
  const all = view.scrollWidth || 1, w = hbar.clientWidth;
  const size = Math.max(36, Math.min(1, view.clientWidth / all) * w);
  const max = all - view.clientWidth;
  thumbEl.style.width = size + 'px';
  thumbEl.style.left = (max > 0 ? view.scrollLeft / max * (w - size) : 0) + 'px';
}
const drawTimeline = timeline;
timeline = function () { drawTimeline(); syncBar(); };
view.addEventListener('scroll', syncBar);
new ResizeObserver(syncBar).observe(view);

// keeps the instant under `x` (pixels from the left edge of the timeline) where it is
function zoomTo(value, x) {
  const at = (view.scrollLeft + x) / px;
  px = Math.max(MIN_PX, Math.min(MAX_PX, value));
  timeline();
  view.scrollLeft = at * px - x;
  syncBar();
}
$('#timeline').addEventListener('wheel', e => {
  e.preventDefault();
  if (exporting) return;
  const unit = e.deltaMode === 1 ? 33 : 1, dy = e.deltaY * unit, dx = e.deltaX * unit;
  if (e.ctrlKey) zoomTo(px * Math.exp(-dy * .0015), Math.max(0, e.clientX - view.getBoundingClientRect().left));
  else if (e.altKey) view.scrollTop += dy || dx;
  else view.scrollLeft += Math.abs(dx) > Math.abs(dy) ? dx : dy;
}, { passive: false });
addEventListener('keydown', e => {
  if (exporting || e.ctrlKey || document.querySelector('dialog[open]') || e.target.matches('textarea,input:not([type=range])')) return;
  if (e.key === '+' || e.key === '-') zoomTo(px * (e.key === '+' ? 1.25 : .8), view.clientWidth / 2);
});

hbar.onpointerdown = e => {
  if (exporting) return;
  e.preventDefault();
  const edge = e.target.matches('i') ? e.target.className : null, rect = thumbEl.getBoundingClientRect();
  if (e.target === hbar) { view.scrollLeft += (e.clientX < rect.left ? -1 : 1) * view.clientWidth * .9; return; }
  const startX = e.clientX, left = view.scrollLeft, w = hbar.clientWidth, all = view.scrollWidth;
  const from = left / px, to = (left + view.clientWidth) / px, secondsPerPixel = all / px / w;
  const free = w - rect.width, max = all - view.clientWidth;
  drag(ev => {
    const move = ev.clientX - startX;
    if (!edge) { if (free > 0) view.scrollLeft = left + move / free * max; return; }
    const a = edge === 'l' ? Math.max(0, Math.min(to - view.clientWidth / MAX_PX, from + move * secondsPerPixel)) : from;
    const b = edge === 'r' ? Math.max(from + view.clientWidth / MAX_PX, to + move * secondsPerPixel) : to;
    px = Math.max(MIN_PX, Math.min(MAX_PX, view.clientWidth / (b - a)));
    timeline();
    view.scrollLeft = edge === 'l' ? b * px - view.clientWidth : a * px;
    syncBar();
  });
};
// Alt is used with the wheel: do not let it open the window menu
addEventListener('keyup', e => { if (e.key === 'Alt') e.preventDefault(); });
