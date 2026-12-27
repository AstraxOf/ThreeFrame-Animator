// ---------- Projects ----------
let projectFile = null, savedState = '', leaving = false;
const params = new URLSearchParams(location.search);
const newWindow = params.has('new') || params.has('project');
Object.assign(L.en, { new: 'New', open: 'Open', saveP: 'Save', saveAsP: 'Save as', projectSaved: 'Project saved', badProject: 'That is not a ThreeFrame project', missing: 'Some clips could not be loaded because their files are missing. Do not save over this project.', needFolder: 'Open a scenes folder first.' });
Object.assign(L.es, { new: 'Nuevo', open: 'Abrir', saveP: 'Guardar', saveAsP: 'Guardar como', projectSaved: 'Proyecto guardado', badProject: 'No es un proyecto de ThreeFrame', missing: 'Algunos clips no se cargaron porque faltan sus archivos. No guardes encima de este proyecto.', needFolder: 'Primero elige una carpeta de escenas.' });

const state = () => JSON.stringify({ app: 'ThreeFrame', version: 1, folder: proj?.folder, format, clips, lanes, vlanes, imports }, null, 1);
const dirty = () => projectFile ? state() !== savedState : newWindow && clips.length > 0;
function showName() {
  const name = projectFile ? base(projectFile).replace(/\.tfproj$/i, '') : '';
  document.title = (name ? name + (dirty() ? ' •' : '') + ' - ' : '') + 'ThreeFrame Animator';
}
function toast(text) { msg(text); setTimeout(() => { if ($('#msg').textContent === text) msg(''); }, 2500); }

async function writeProject() {
  const data = state();
  await api.writeProject({ file: projectFile, data });
  savedState = data; showName(); toast(tr('projectSaved'));
}
async function saveProject(as) {
  if (!proj) return toast(tr('needFolder'));
  if (as || !projectFile) {
    const file = await api.saveProjectAs(projectFile);
    if (!file) return;
    // the autosave moves to the new file name
    projectFile = proj.key = file;
    localStorage.setItem('p:' + file, JSON.stringify(clips)); localStorage.setItem('l:' + file, lanes);
    localStorage.setItem('vl:' + file, vlanes); localStorage.setItem('i:' + file, JSON.stringify(imports));
  }
  try { await writeProject(); } catch (e) { msg(e.message); }
}
async function openHere(file) {
  let data;
  try { data = JSON.parse(await api.readProject(file)); } catch {}
  if (data?.app !== 'ThreeFrame') return toast(tr('badProject'));
  // if the scenes folder was moved, ask for it
  const p = await api.open(data.folder) || await api.pick();
  if (!p) return;
  p.key = projectFile = file; p.format = data.format || '9:16';
  localStorage.setItem('p:' + file, JSON.stringify(data.clips)); localStorage.setItem('l:' + file, data.lanes);
  localStorage.setItem('vl:' + file, data.vlanes); localStorage.setItem('i:' + file, JSON.stringify(data.imports));
  await useFolder(p);
  savedState = state(); showName();
  if (clips.length < data.clips.length) msg(tr('missing'));
}
async function startup(test) {
  if (params.get('project')) return openHere(params.get('project'));   // otherwise: start screen
  testing = !!test;
  if (test) await useFolder(await api.open(test.dir)); else await showStart();
}

$('#pnew').onclick = () => api.newWindow();
$('#popen').onclick = async () => {
  const file = await api.openProject();
  if (!file) return;
  // keep the current work: open in another window if this one is in use
  if (clips.length) api.newWindow(file); else openHere(file);
};
$('#psave').onclick = () => saveProject();
$('#psaveas').onclick = () => saveProject(true);
addEventListener('keydown', e => {
  if (!e.ctrlKey || exporting) return;
  const k = e.key.toLowerCase();
  if (k === 's') { e.preventDefault(); saveProject(e.shiftKey); }
  else if (k === 'o') { e.preventDefault(); $('#popen').onclick(); }
  else if (k === 'n') { e.preventDefault(); api.newWindow(); }
});
addEventListener('beforeunload', e => { if (dirty() || exporting) { e.preventDefault(); e.returnValue = false; } });
