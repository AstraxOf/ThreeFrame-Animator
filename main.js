const { app, BrowserWindow, ipcMain, dialog, protocol, net, safeStorage } = require('electron');
const { Readable } = require('stream');
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const ffmpeg = require('ffmpeg-static');

// Prefer the dedicated GPU on dual-GPU laptops
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
// seguir trabajando aunque la ventana este tapada o sin foco (Windows la frena y el editor parece colgado)
for (const s of ['disable-renderer-backgrounding', 'disable-background-timer-throttling', 'disable-backgrounding-occluded-windows']) app.commandLine.appendSwitch(s);
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let win;
const folders = [], jobs = new Map();

// Virtual clock: the editor controls which instant each scene renders
const SHIM = `<script>(()=>{let T=0,q=[],s=1;
performance.now=()=>T;Date.now=()=>17e11+T;
window.requestAnimationFrame=c=>q.push(c);window.cancelAnimationFrame=()=>{};
Math.random=()=>(s=s*16807%2147483647)/2147483647;
Object.defineProperty(window,'devicePixelRatio',{get:()=>2});
window.__ready=()=>q.length>0;
let skip=0;
for(const C of [window.WebGLRenderingContext,window.WebGL2RenderingContext])for(const n of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','drawRangeElements']){const o=C&&C.prototype[n];if(o)C.prototype[n]=function(...a){if(!skip)return o.apply(this,a)}}
const errs=window.__errors=[];
addEventListener('error',e=>errs.push(String(e.message||'Could not load '+(e.target&&(e.target.src||e.target.href)))),true);
addEventListener('unhandledrejection',e=>errs.push(String(e.reason&&e.reason.message||e.reason)));
let S=null,D=null;const reg={},cams={};
const decl=()=>{if(D)return D;const n=document.getElementById('tf-parts');if(n)try{D=JSON.parse(n.textContent)}catch{}return D};
const state=()=>{if(S)return S;const t=T/1000,parts={};let camera=null;for(const p of (decl()&&decl().parts)||[])if(t>=p.start&&t<p.start+p.duration){if(p.type==='camera')camera={id:p.id,time:t-p.start};else parts[p.id]=t-p.start}return{t,parts,camera}};
window.__tf=v=>{S=v};
window.TF={
part(id,obj,update){reg[id]={obj,update}},cam(id,fn){cams[id]=fn},
on(id){const s=state();return id in s.parts||!!(s.camera&&s.camera.id===id)},
time(id){const s=state();return id in s.parts?s.parts[id]:s.camera&&s.camera.id===id?s.camera.time:0},
get now(){return state().t},get camera(){return state().camera},
apply(){const s=state();for(const id in reg){const p=reg[id],on=id in s.parts,f=s.fx&&s.fx[id],list=p.obj?[].concat(p.obj):[];for(const o of list){const b=o.userData&&o.userData.tfBase;if(b){o.position.set(b[0],b[1],b[2]);o.scale.set(b[3],b[4],b[5]);o.rotation.y=b[6];delete o.userData.tfBase}o.visible=on}if(on&&p.update)p.update(s.parts[id],s.t);if(f)for(const o of list){if(!o.position||!o.userData)continue;o.userData.tfBase=[o.position.x,o.position.y,o.position.z,o.scale.x,o.scale.y,o.scale.z,o.rotation.y];o.position.x+=f[0];o.position.y+=f[1];o.position.z+=f[2];o.rotation.y+=f[3]*Math.PI/180;o.scale.multiplyScalar(f[4])}}
const first=decl()&&decl().parts.find(p=>p.type==='camera');const c=s.camera&&cams[s.camera.id]?s.camera:first&&{id:first.id,time:0};if(c&&cams[c.id])cams[c.id](c.time,s.t)},
registered:()=>({parts:Object.keys(reg),cameras:Object.keys(cams)})};
const step=t=>{T=t;const c=q;q=[];const keep=s;s=1+((Math.imul(Math.round(t)+1,2654435761)>>>0)%2147483646);c.forEach(f=>{try{f(t)}catch(e){errs.push(String(e.message||e))}});s=keep};
window.__seek=t=>{if(!decl()&&t-T>34){skip=1;while(t-T>34)step(T+33.33);skip=0}step(t)};})()</script>`;

const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg' };
// Imported files, with byte ranges so videos can seek
function sendMedia(req, file) {
  const type = TYPES[path.extname(file || '').slice(1).toLowerCase()];
  if (!type || !fs.existsSync(file)) return new Response('', { status: 404 });
  const size = fs.statSync(file).size, m = /bytes=(\d+)-(\d*)/.exec(req.headers.get('range') || '');
  const a = m ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': String(b - a + 1) };
  if (m) headers['content-range'] = 'bytes ' + a + '-' + b + '/' + size;
  return new Response(Readable.toWeb(fs.createReadStream(file, { start: a, end: b })), { status: m ? 206 : 200, headers });
}

function serve(req) {
  const u = new URL(req.url);
  if (u.pathname === '/x/') return sendMedia(req, u.searchParams.get('p'));
  const p = decodeURIComponent(new URL(req.url).pathname);
  const m = /^\/p\/(\d+)\/(.*)$/.exec(p);
  const [base, rel] = m ? [folders[m[1]], m[2]] : [__dirname, p.slice(1)];
  if (!base) return new Response('', { status: 404 });
  const file = path.resolve(base, rel);
  if (!file.startsWith(path.resolve(base) + path.sep) || !fs.existsSync(file)) return new Response('', { status: 404 });
  if (m && /\.html?$/i.test(file)) {
    const source = oldVersions.has(file) ? good.get(file) : fs.readFileSync(file, 'utf8');
    const html = source.replace(/<head[^>]*>/i, m => m + SHIM);
    return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
  return net.fetch(pathToFileURL(file).toString()).then(r => { const headers = new Headers(r.headers); headers.set('cache-control', 'no-store'); return new Response(r.body, { status: r.status, headers }); });
}

// ---------- Open folder of each window: watching and scene files ----------
const opened = new Map(), good = new Map(), oldVersions = new Set();
const skip = rel => /(^|\/)(\.|node_modules\/)/.test(rel) || /\.(tfproj|tmp|part|crdownload)$/i.test(rel) || /~$/.test(rel);
function inFolder(e, name) {
  const dir = opened.get(e.sender.id)?.dir;
  if (!dir) throw new Error('No folder is open');
  if (typeof name !== 'string' || name !== path.basename(name) || !/\.html$/i.test(name)) throw new Error('Invalid scene name');
  const file = path.join(dir, name);
  if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink()) throw new Error('That file is a link; it will not be written');
  return file;
}
function unwatch(id) { const o = opened.get(id); if (!o) return; clearTimeout(o.timer); o.watcher?.close(); opened.delete(id); }
ipcMain.handle('watch', (e, dir) => {
  if (!folders.includes(dir)) throw new Error('Unknown folder');
  const id = e.sender.id, sender = e.sender;
  unwatch(id);
  const o = { dir, files: new Set() };
  opened.set(id, o);
  try {
    o.watcher = fs.watch(dir, { recursive: true }, (_, name) => {
      const rel = String(name || '').replace(/\\/g, '/');
      if (!rel || skip(rel)) return;
      o.files.add(rel);
      clearTimeout(o.timer);
      // debounce: wait until the files stop changing
      o.timer = setTimeout(() => { const files = [...o.files]; o.files.clear(); if (!sender.isDestroyed()) sender.send('folder-changed', files); }, 600);
    });
    o.watcher.on('error', () => {});
  } catch (err) { console.warn(err.message); }
});
ipcMain.handle('stamps', (e, files) => {
  const dir = opened.get(e.sender.id)?.dir, out = {};
  if (!dir) return out;
  for (const f of files || fs.readdirSync(dir, { recursive: true }).map(f => f.replace(/\\/g, '/')).filter(f => !skip(f))) {
    try { const s = fs.statSync(path.join(dir, f)); if (s.isFile()) out[f] = s.mtimeMs + ':' + s.size; } catch {}
  }
  return out;
});
ipcMain.handle('writeScene', (e, { name, content, read, remove, backup }) => {
  const file = inFolder(e, name);
  if (read) return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (remove) return fs.rmSync(file, { force: true });
  if (backup && fs.existsSync(file)) {   // previous versions stay in .tf_historial
    const dir = path.join(path.dirname(file), '.tf_historial');
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(file, path.join(dir, Date.now() + '_' + name));
  }
  fs.writeFileSync(file, content, 'utf8');
});
// Last version of a scene that worked, served while the file on disk is broken
ipcMain.handle('good', (e, { file: name, serveOld, commit }) => {
  const file = inFolder(e, name);
  if (commit) good.set(file, fs.readFileSync(file, 'utf8'));
  if (serveOld && good.has(file)) oldVersions.add(file); else oldVersions.delete(file);
});

function scan(dir) {
  let id = folders.indexOf(dir);
  if (id < 0) id = folders.push(dir) - 1;
  const files = fs.readdirSync(dir).filter(f => !f.startsWith('.')).sort();
  return { id, folder: dir, scenes: files.filter(f => /\.html?$/i.test(f)), audios: files.filter(f => /\.(mp3|wav|m4a|ogg)$/i.test(f)), media: files.filter(f => /\.(png|jpe?g|webp|gif|bmp|mp4|webm|mov|m4v|mkv)$/i.test(f)) };
}

const ENCODERS = [
  ['h264_nvenc', 'NVIDIA NVENC (gráfica)', ['-preset', 'p5', '-rc', 'vbr', '-cq', '19', '-b:v', '0'], 'yuv420p'],
  ['h264_qsv', 'Intel Quick Sync (gráfica)', ['-global_quality', '20'], 'nv12'],
  ['h264_amf', 'AMD AMF (gráfica)', ['-quality', 'quality'], 'yuv420p'],
  ['libx264', 'Procesador (x264)', ['-preset', 'medium', '-crf', '18'], 'yuv420p'],
];
// Test each encoder: being listed by ffmpeg does not guarantee hardware support
const works = ([id, , args, pix]) => new Promise(res => {
  const p = spawn(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=1080x1920:d=0.2', '-pix_fmt', pix, '-c:v', id, ...args, '-f', 'null', '-']);
  p.on('error', () => res(false)); p.on('close', c => res(c === 0));
});
let found;
const detect = () => found ||= (async () => {
  const ok = [];
  for (const e of ENCODERS) if (await works(e)) ok.push({ id: e[0], name: e[1] });
  return ok;
})();

// Folders and files the MCP tools may use
const workspace = require('./workspace')({ app, current: () => [...opened.values()].map(o => o.dir) });
// New project without a folder picker: Documents/ThreeFrame/<name>
  ipcMain.handle('createProject', (_, name) => {
    const clean = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').trim().replace(/^\.+|[. ]+$/g, '').slice(0, 60) || 'Proyecto';
    const home = path.join(app.getPath('documents'), 'ThreeFrame');
    let dir = path.join(home, clean);
    for (let k = 2; fs.existsSync(dir) && fs.readdirSync(dir).length; k++) dir = path.join(home, clean + '_' + k);
    fs.mkdirSync(dir, { recursive: true });
    workspace.approve(dir);
    return scan(dir);
  });
  ipcMain.handle('template', () => fs.readFileSync(path.join(__dirname, 'plantilla_escena.html'), 'utf8'));
  ipcMain.handle('pick', async () => {
  const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { properties: ['openDirectory'] });
  if (r.canceled) return null;
  workspace.approve(r.filePaths[0]);
  return scan(r.filePaths[0]);
});
ipcMain.handle('open', (_, d) => fs.existsSync(d) ? scan(d) : null);
ipcMain.handle('encoders', detect);
ipcMain.handle('saveAs', async () => {
  const r = await dialog.showSaveDialog(BrowserWindow.getFocusedWindow(), { defaultPath: path.join(app.getPath('videos'), 'threeframe_animator.mp4'), filters: [{ name: 'MP4 video', extensions: ['mp4'] }] });
  return r.canceled ? null : r.filePath;
});

ipcMain.handle('start', (e, { out, fps, encoder, wav }) => {
  const [id, , args, pix] = ENCODERS.find(e => e[0] === encoder);
  const tmp = path.join(os.tmpdir(), `editor_audio_${Date.now()}.wav`);
  fs.writeFileSync(tmp, Buffer.from(wav));
  const p = spawn(ffmpeg, ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-i', tmp,
    '-vf', `scale=in_range=pc:out_range=tv,format=${pix}`, '-c:v', id, ...args, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]);
  let log = '';
  p.stderr.on('data', d => log = (log + d).slice(-2000));
  p.stdin.on('error', () => {});
  const done = new Promise(res => { p.on('error', e => res(e.message)); p.on('close', c => res(c === 0 ? null : log || 'ffmpeg failed')); });
  done.then(() => fs.rm(tmp, { force: true }, () => {}));
  jobs.set(e.sender.id, { p, done, out });
});
ipcMain.handle('frame', async (e, buf) => {
  const job = jobs.get(e.sender.id);
  if (job.p.exitCode !== null || !job.p.stdin.writable) throw new Error(await job.done);
  if (!job.p.stdin.write(Buffer.from(buf))) await Promise.race([new Promise(r => job.p.stdin.once('drain', r)), job.done]);
});
ipcMain.handle('finish', async e => { const job = jobs.get(e.sender.id); job.p.stdin.end(); const err = await job.done; if (err) throw new Error(err); });
ipcMain.handle('cancel', async e => { const job = jobs.get(e.sender.id); job.p.kill(); await job.done; fs.rmSync(job.out, { force: true }); });

ipcMain.handle('pickAudio', async () => (await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Media', extensions: Object.keys(TYPES) }] })).filePaths);
ipcMain.handle('readAudio', (_, p) => /\.(mp3|wav|m4a|ogg)$/i.test(p) && fs.existsSync(p) ? fs.readFileSync(p) : null);

ipcMain.handle('exists', (_, p) => fs.existsSync(p));
const mcp = require('./mcp')({ app, ipcMain, workspace });

require('./polyhaven')({ ipcMain });
require('./sketchfab')({ app, ipcMain, safeStorage });

// Self-test: EDITOR_TEST=<folder> exports a short clip and quits
ipcMain.handle('testInfo', () => process.env.EDITOR_TEST ? { dir: process.env.EDITOR_TEST, out: path.join(os.tmpdir(), 'editor_test.mp4'), media: (process.env.EDITOR_MEDIA || '').split(';').filter(Boolean) } : null);
ipcMain.on('testDone', (_, msg) => { console.log('TEST', msg); app.quit(); });

const PROJECT = [{ name: 'ThreeFrame project', extensions: ['tfproj'] }];
const isProject = f => typeof f === 'string' && f.toLowerCase().endsWith('.tfproj');
ipcMain.handle('openProject', async () => {
  const file = (await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { properties: ['openFile'], filters: PROJECT })).filePaths[0] || null;
  if (file) workspace.approve(path.dirname(file));
  return file;
});
ipcMain.handle('saveProjectAs', async (_, current) => (await dialog.showSaveDialog(BrowserWindow.getFocusedWindow(), { defaultPath: current || path.join(app.getPath('documents'), 'project.tfproj'), filters: PROJECT })).filePath || null);
ipcMain.handle('readProject', (_, file) => isProject(file) ? fs.readFileSync(file, 'utf8') : null);
ipcMain.handle('writeProject', (_, { file, data }) => { if (isProject(file)) fs.writeFileSync(file, data); });
ipcMain.handle('newWindow', (_, file) => { createWindow(file ? { project: file } : { new: '1' }); });

function createWindow(query) {
  const w = new BrowserWindow({ icon: path.join(__dirname, 'icono.ico'), width: 1366, height: 820, backgroundColor: '#09090b', show: !process.env.EDITOR_TEST && !process.env.EDITOR_MCP, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false } });
  // unsaved changes or an export in progress: ask before closing
  w.webContents.on('will-prevent-unload', e => {
    const answer = dialog.showMessageBoxSync(w, { type: 'warning', buttons: ['Cancel / Cancelar', 'Close without saving / Cerrar sin guardar'], defaultId: 0, cancelId: 0, message: 'There are unsaved changes or an export running.\nHay cambios sin guardar o una exportación en curso.' });
    if (answer === 1) e.preventDefault();
  });
  const id = w.webContents.id;
  w.on('closed', () => { jobs.get(id)?.p.kill(); unwatch(id); });
  w.setAutoHideMenuBar(false); w.setMenuBarVisibility(false);   // Alt + wheel scrolls the layers
  w.loadURL('app://ed/ui/index.html' + (query ? '?' + new URLSearchParams(query) : ''));
  return w;
}

// One process: opening the editor again just adds a window
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => createWindow({ new: '1' }));
  app.setAppUserModelId('ThreeFrame.Animator');
app.whenReady().then(() => {
    protocol.handle('app', serve); win = createWindow();
    if (process.env.EDITOR_MCP) win.webContents.once('did-finish-load', () => mcp.toggle(win.webContents, true));
  });
}
app.on('window-all-closed', () => app.quit());
