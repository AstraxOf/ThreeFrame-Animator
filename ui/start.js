// ---------- Start screen, video formats and recent projects ----------
const FORMATS = {
  '9:16': { w: 1080, h: 1920, es: 'Vertical', en: 'Vertical', use: 'TikTok · Reels · Shorts' },
  '16:9': { w: 1920, h: 1080, es: 'Horizontal', en: 'Landscape', use: 'YouTube · TV' },
  '1:1': { w: 1080, h: 1080, es: 'Cuadrado', en: 'Square', use: 'Instagram · Facebook' },
  '4:5': { w: 1080, h: 1350, es: 'Retrato', en: 'Portrait', use: 'Feed de Instagram' },
  '4:3': { w: 1440, h: 1080, es: 'Clásico', en: 'Classic', use: '4:3' }
};
Object.assign(L.en, { startTitle: 'Start', newProject: 'New project', chooseFolder: 'Choose scenes folder and create', openFile: 'Open project file (.tfproj)', recents: 'Recent projects', noRecents: 'There are no recent projects yet.', notFound: 'not found', removeRecent: 'Remove from list', saved_: 'saved file', autosaved: 'autosaved' });
Object.assign(L.es, { startTitle: 'Inicio', newProject: 'Nuevo proyecto', chooseFolder: 'Elegir carpeta de escenas y crear', openFile: 'Abrir archivo de proyecto (.tfproj)', recents: 'Proyectos recientes', noRecents: 'Todavía no hay proyectos recientes.', notFound: 'no se encuentra', removeRecent: 'Quitar de la lista', saved_: 'archivo guardado', autosaved: 'autoguardado' });

let format = '9:16', chosen = '9:16', testing = false;

const frameStyle = document.createElement('style');
document.head.append(frameStyle);
function setFormat(f) {
  format = FORMATS[f] ? f : '9:16';
  const { w, h } = FORMATS[format];
  document.head.append(frameStyle);   // last, so it wins over the default sizes in draft.js
  frameStyle.textContent = `#frames{width:${w / 2}px;height:${h / 2}px}#frames iframe{width:${w / 4}px;height:${h / 4}px}#frames.full iframe{width:${w / 2}px;height:${h / 2}px}`;
  const k = 720 / Math.min(w, h);
  $('#size').options[0].text = `${w} × ${h}`;
  $('#size').options[1].text = `${Math.round(w * k)} × ${Math.round(h * k)}`;
  applyQuality();
}

// ---------- Recent list ----------
const readRecents = () => JSON.parse(localStorage.getItem('recent') || 'null');
const writeRecents = list => localStorage.setItem('recent', JSON.stringify(list.slice(0, 20)));
// First run: build the list from the autosaves that already exist
if (!readRecents()) {
  const last = localStorage.getItem('folder');
  const found = Object.keys(localStorage).filter(k => k.startsWith('p:') && !k.startsWith('p:new:') && localStorage.getItem(k) !== '[]').map(k => k.slice(2));
  writeRecents([...new Set([last, ...found].filter(Boolean))].map(key => /\.tfproj$/i.test(key) ? { key, file: key } : { key, folder: key }));
}
function remember_() {
  if (!proj || testing) return;
  const old = [proj.rid, proj.key];
  writeRecents([{ key: proj.key, file: projectFile, folder: proj.folder, format, date: Date.now() }, ...(readRecents() || []).filter(r => !old.includes(r.key))]);
  proj.rid = proj.key;
}

const openFolder = useFolder;
useFolder = async function (p) {
  if (!p) return;
  if ($('#startdlg').open) $('#startdlg').close();
  p.key ||= newWindow ? 'new:' + Date.now() : p.folder;
  p.format ||= localStorage.getItem('f:' + p.key) || '9:16';
  setFormat(p.format);
  localStorage.setItem('f:' + p.key, format);
  await openFolder(p);
  $('#folder').textContent = p.folder + '  ·  ' + format;
  remember_();
};
const write = writeProject;
writeProject = async function () {
  localStorage.setItem('f:' + proj.key, format);
  await write();
  remember_();
};

// ---------- Start screen ----------
const startCss = document.createElement('style');
startCss.textContent = `#startdlg{width:720px;max-width:94vw;max-height:90vh;overflow:hidden auto}
#recents{grid-template-columns:minmax(0,1fr)}#formats{grid-template-columns:repeat(5,minmax(0,1fr))!important}
.pline{display:flex;gap:10px;margin-top:12px}.pline input{flex:1;user-select:text;border:1px solid var(--line)}.startactions+small{margin-top:6px}
#startdlg h3{font-size:12px;margin:16px 0 8px;color:var(--mute)}
#formats{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
#formats button{flex-direction:column;padding:10px 4px;border-color:var(--line)}#formats button.on{border-color:var(--acc);color:var(--acc)}
#formats i{display:block;border:2px solid currentColor;border-radius:3px}#formats .shape{height:46px;display:flex;align-items:center}
#formats small{font-size:10px;text-align:center}
.startactions{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
#recents{display:grid;gap:6px}.recent{display:flex;gap:4px}
.recent .go_{flex:1;justify-content:flex-start;text-align:left;padding:8px 12px;overflow:hidden}
.recent .go_ div{min-width:0}.recent .go_ small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.recent.gone .go_{opacity:.45}#starterr{color:#ff9b9b;margin-top:8px}
.shead{display:flex;justify-content:space-between;align-items:center}.shead h2{margin:0}`;
document.head.append(startCss);

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const dlg = el('dialog', { id: 'startdlg' });
document.body.append(dlg);
dlg.addEventListener('cancel', e => { if (!proj) e.preventDefault(); });
dlg.addEventListener('close', () => { if (!proj) showStart(); });

Object.assign(L.en, { projectName: 'Project', projectLabel: 'Name', createProject: 'Create project', useFolderBtn: 'Use an existing folder…', whereSaved: 'New projects are saved in Documents\\ThreeFrame.', newScene: 'Example scene' });
Object.assign(L.es, { projectName: 'Proyecto', projectLabel: 'Nombre', createProject: 'Crear proyecto', useFolderBtn: 'Usar una carpeta existente…', whereSaved: 'Los proyectos nuevos se guardan en Documentos\\ThreeFrame.', newScene: 'Escena de ejemplo' });

async function addExampleScene() {
  if (!proj) return showStart();
  let k = 1;
  while (proj.scenes.includes('escena_' + k + '.html')) k++;
  msg(tr('loading') + '…');
  try { await actions.crear_escena({ carpeta: proj.folder, nombre: 'escena_' + k, codigo: await api.template() }); msg(''); }
  catch (e) { msg(e.message); }
}
const sceneButton = document.createElement('button');
sceneButton.id = 'newscene'; sceneButton.innerHTML = '<svg><use href="#i-film"/></svg><span data-i18n="newScene"></span>';
let adding = false;
sceneButton.onclick = async () => {
  if (adding || exporting) return;
  adding = sceneButton.disabled = true;
  try { await addExampleScene(); } finally { adding = sceneButton.disabled = false; }
};
$('#addtext').after(sceneButton);

async function showStart() {
  const list = readRecents() || [];
  const there = await Promise.all(list.map(r => api.exists(r.file || r.folder)));
  const error = el('small', { id: 'starterr' });
  const formats = el('div', { id: 'formats' }, ...Object.entries(FORMATS).map(([id, f]) => {
    const k = 46 / Math.max(f.w, f.h);
    const shape = el('i'); shape.style.cssText = `width:${f.w * k}px;height:${f.h * k}px`;
    const b = el('button', { className: id === chosen ? 'on' : '' }, el('span', { className: 'shape' }, shape), el('b', { textContent: f[lang] + ' ' + id }), el('small', { textContent: f.use }));
    b.onclick = () => { chosen = id; formats.querySelectorAll('button').forEach(o => o.classList.toggle('on', o === b)); };
    return b;
  }));
  const taken = new Set(list.map(r => base(r.folder || r.file)));
  let number = 1;
  while (taken.has(tr('projectName') + '_' + number)) number++;
  const name = el('input', { id: 'pname', type: 'text', value: tr('projectName') + '_' + number, maxLength: 60, spellcheck: false });
  const create = el('button', { id: 'pcreate', className: 'primary', textContent: tr('createProject') });
  const folder = el('button', { id: 'pfolder', textContent: tr('useFolderBtn') });
  // one action at a time: a second click must not open a second folder window
  let busy = false;
  const only = work => async () => {
    if (busy) return;
    busy = true; create.disabled = folder.disabled = true; error.textContent = '';
    try { await work(); } catch (e) { error.textContent = e.message; if (!dlg.open) msg(e.message); }
    finally { busy = false; create.disabled = folder.disabled = false; }
  };
  const start_ = async p => {
    p.key = 'new:' + Date.now(); p.format = chosen; projectFile = null;
    await useFolder(p); showName();
  };
  create.onclick = only(async () => {
    await start_(await api.createProject(name.value));
    msg('');   // a new project is empty on purpose
  });
  folder.onclick = only(async () => { const p = await api.pick(); if (p) await start_(p); });
  name.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); create.onclick(); } };
  formats.querySelectorAll('button').forEach(b => b.ondblclick = () => create.onclick());
  const open = el('button', { textContent: tr('openFile') });
  open.onclick = async () => { const file = await api.openProject(); if (file) openHere(file); };

  const rows = list.map((r, i) => {
    const name = base(r.file || r.folder).replace(/\.tfproj$/i, '');
    const info = [r.format || localStorage.getItem('f:' + r.key) || '9:16', tr(r.file ? 'saved_' : 'autosaved'), r.date ? new Date(r.date).toLocaleString(lang) : '', r.file || r.folder, there[i] ? '' : tr('notFound')].filter(Boolean).join('  ·  ');
    const go = el('button', { className: 'go_', title: r.file || r.folder }, el('div', {}, el('b', { textContent: name }), el('small', { textContent: info })));
    go.onclick = async () => {
      error.textContent = '';
      if (!await api.exists(r.file || r.folder)) return error.textContent = name + ': ' + tr('notFound');
      try {
        if (r.file) await openHere(r.file);
        else {
          const p = await api.open(r.folder);
          p.key = r.key; p.format = r.format; projectFile = null;
          await useFolder(p); showName();
        }
      } catch (e) { error.textContent = e.message; }
      if (dlg.open && !error.textContent) error.textContent = $('#msg').textContent;
    };
    const drop = el('button', { textContent: '×', title: tr('removeRecent') });
    drop.onclick = () => { writeRecents(readRecents().filter(o => o.key !== r.key)); showStart(); };
    return el('div', { className: 'recent' + (there[i] ? '' : ' gone') }, go, drop);
  });

  const close = el('button', { textContent: tr('close'), onclick: () => dlg.close(), hidden: !proj });
  dlg.replaceChildren(
    el('div', { className: 'shead' }, el('h2', { textContent: 'ThreeFrame Animator' }), close),
    el('h3', { textContent: tr('newProject') }), formats,
    el('label', { className: 'pline' }, el('span', { textContent: tr('projectLabel') }), name),
    el('div', { className: 'startactions' }, create, folder, open),
    el('small', { textContent: tr('whereSaved') }),
    el('h3', { textContent: tr('recents') }),
    el('div', { id: 'recents' }, ...(rows.length ? rows : [el('small', { textContent: tr('noRecents') })])),
    error);
  if (!dlg.open) dlg.showModal();
}
