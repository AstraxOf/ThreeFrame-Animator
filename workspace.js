// Projects and files for the MCP tools, confined to safe folders.
// Allowed: the base folder (Documents/ThreeFrame, or "root" in mcp.json, edited by the user),
// folders the user chose in a system dialog, and the folder open in the editor.
const fs = require('fs'), path = require('path');

const TEXT = /\.(html?|js|mjs|json|css|txt|md|glsl|vert|frag|svg|gltf|csv|srt)$/i;
const FORMATS = ['9:16', '16:9', '1:1', '4:5', '4:3'];
const MAX = 800000;

module.exports = ({ app, current }) => {
  const userFile = name => path.join(app.getPath('userData'), name);
  const readJson = (file, other) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return other; } };
  const base = () => {
    const dir = path.resolve(process.env.THREEFRAME_HOME || readJson(userFile('mcp.json'), {}).root || path.join(app.getPath('documents'), 'ThreeFrame'));
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  };
  const approved = () => readJson(userFile('approved.json'), []);
  // only called after the person picked something in a system dialog
  const approve = dir => fs.writeFileSync(userFile('approved.json'), JSON.stringify([...new Set([...approved(), path.resolve(dir)])]));
  const allowed = () => [base(), ...approved(), ...current()].filter(d => fs.existsSync(d));

  // real location of a path that may not exist yet, so links cannot lead outside
  function real(p) {
    let head = p; const tail = [];
    while (!fs.existsSync(head) && path.dirname(head) !== head) { tail.unshift(path.basename(head)); head = path.dirname(head); }
    return path.join(fs.realpathSync.native(head), ...tail);
  }
  const fold = p => process.platform === 'win32' ? p.toLowerCase() : p;
  // relative paths start at the base folder
  function safe(input) {
    if (typeof input !== 'string' || !input.trim() || input.includes('\0')) throw new Error('A path is required');
    if (/^[\\/]{2}/.test(input) || input.slice(2).includes(':')) throw new Error('Network paths and ":" inside names are not allowed');
    const file = path.resolve(base(), input), target = fold(real(file));
    const ok = allowed().some(root => { const r = fold(real(root)); return target === r || target.startsWith(r.replace(/[\\/]$/, '') + path.sep); });
    if (!ok) throw new Error('Outside the allowed folders. Use a path inside ' + base() + ' (relative paths start there). The person can allow another folder by opening it with "Choose folder" in the editor.');
    if (path.relative(base(), file).split(path.sep).some(x => x !== '..' && x.startsWith('.'))) throw new Error('Hidden files and folders are not accessible');
    return file;
  }
  const list = dir => fs.readdirSync(dir, { withFileTypes: true }).filter(e => !e.name.startsWith('.') && e.name !== 'node_modules');
  function describe(dir) {
    const files = list(dir).filter(e => e.isFile()).map(e => e.name);
    return { carpeta: dir, proyectos: files.filter(f => /\.tfproj$/i.test(f)).map(f => path.join(dir, f)), escenas: files.filter(f => /\.html?$/i.test(f)) };
  }

  const tools = {
    listar_proyectos() {
      const root = base(), seen = new Map();
      const add = dir => { try { const d = describe(dir); if (d.proyectos.length || d.escenas.length || path.dirname(dir) === root) seen.set(fold(dir), d); } catch {} };
      const walk = (dir, depth) => { add(dir); if (depth) for (const e of list(dir)) if (e.isDirectory()) walk(path.join(dir, e.name), depth - 1); };
      walk(root, 2);
      for (const d of [...approved(), ...current()]) if (fs.existsSync(d)) add(path.resolve(d));
      return { carpeta_base: root, carpetas: [...seen.values()] };
    },
    listar_archivos({ ruta }) {
      const dir = safe(ruta || base());
      return { carpeta: dir, archivos: list(dir).map(e => e.isDirectory() ? { nombre: e.name, tipo: 'carpeta' } : { nombre: e.name, tipo: 'archivo', bytes: fs.statSync(path.join(dir, e.name)).size }) };
    },
    leer_archivo({ ruta }) {
      const file = safe(ruta);
      if (!TEXT.test(file) && !/\.tfproj$/i.test(file)) throw new Error('Only text files can be read');
      if (!fs.existsSync(file)) throw new Error('File not found: ' + file);
      if (fs.statSync(file).size > MAX) throw new Error('File larger than ' + MAX + ' bytes');
      return { text: fs.readFileSync(file, 'utf8') };
    },
    crear_carpeta({ ruta }) {
      const dir = safe(ruta);
      fs.mkdirSync(dir, { recursive: true });
      return { carpeta: dir };
    },
    escribir_archivo({ ruta, contenido, reemplazar = false }) {
      const file = safe(ruta);
      if (!TEXT.test(file)) throw new Error('Only text files can be written (html, js, json, css, txt, md, glsl, svg, gltf, csv, srt). Use crear_proyecto for .tfproj.');
      if (typeof contenido !== 'string') throw new Error('contenido is required');
      if (Buffer.byteLength(contenido) > MAX) throw new Error('contenido larger than ' + MAX + ' bytes');
      if (fs.existsSync(file)) {
        if (!reemplazar) throw new Error('The file exists. Use reemplazar: true (a copy of the old one is kept in .tf_historial).');
        const keep = path.join(path.dirname(file), '.tf_historial');
        fs.mkdirSync(keep, { recursive: true });
        fs.copyFileSync(file, path.join(keep, Date.now() + '_' + path.basename(file)));
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, contenido, 'utf8');
      return { guardado: file };
    },
    // a folder with an empty project file; the caller then opens it in the editor
    crear_proyecto({ ruta, formato = '9:16' }) {
      if (!FORMATS.includes(formato)) throw new Error('formato must be one of ' + FORMATS.join(', '));
      const isFile = /\.tfproj$/i.test(ruta || '');
      const target = safe(ruta), dir = isFile ? path.dirname(target) : target;
      const file = isFile ? target : path.join(dir, path.basename(dir) + '.tfproj');
      if (fs.existsSync(file)) throw new Error('That project already exists: ' + file + '. Open it with open_project.');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ app: 'ThreeFrame', version: 1, folder: dir, format: formato, clips: [], lanes: 1, vlanes: 1, imports: [] }, null, 1));
      return { proyecto: file, carpeta: dir, formato };
    },
  };
  // paths given to the older tools follow the same rule
  function guard(name, args = {}) {
    if (name === 'open_folder' || name === 'open_project') return { ...args, path: safe(args.path) };
    if ((name === 'save_project' || name === 'export_video') && args.path) return { ...args, path: safe(args.path) };
    return args;
  }
  return { tools, guard, approve, base };
};
