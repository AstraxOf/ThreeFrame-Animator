// Local MCP server (Streamable HTTP, JSON-RPC). Tools run inside the editor window.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const T = (name, description, props = {}, required = []) => ({ name, description, inputSchema: { type: 'object', properties: props, required } });
const s = { type: 'string' }, n = { type: 'number' }, i = { type: 'integer' }, b = { type: 'boolean' };
const guide = require('./guia');
const guiaShorts = () => fs.readFileSync(path.join(__dirname, 'skills', 'guia_maestra_shorts.md'), 'utf8');
const TOOLS = [
  T('guia_maestra_shorts', 'CALL THIS FIRST when the person asks for a Short, Reel, TikTok or video prompts about a topic. Returns the questionnaire, the rules, the aspect ratios (9:16, 16:9, 1:1, 4:5, 4:3) and the delivery format. Ask the questionnaire and wait for the answer before creating anything.'),
  T('guia_de_escena', 'CALL THIS FIRST before writing any scene from a script (guion). Returns the rules, the parts format and a working template.'),
  T('crear_escena', 'Create a 3D scene split in timeline strips (sky/terrain, road, vegetation, decoration, car/effects, camera cuts) and place it on the timeline. It is validated by rendering it; if it breaks a rule nothing is saved and the exact error is returned. Read guia_de_escena first. carpeta must be the folder already open (open_folder).', { carpeta: s, nombre: s, codigo: { type: 'string', description: 'Complete HTML of the scene' }, partes: { type: 'array', description: 'Parts in bottom-to-top order; they replace the tf-parts block of the code', items: { type: 'object', properties: { id: s, name: s, type: { type: 'string', description: 'sky, road, vegetation, decor, car, character, effects, camera or other' }, start: n, duration: n }, required: ['id', 'start', 'duration'] } }, duracion: { type: 'number', description: 'Scene length in seconds' }, inicio: { type: 'number', description: 'Timeline position; default: after the last clip' }, reemplazar: b }, ['carpeta', 'nombre', 'codigo']),
  T('modificar_parte', 'Change one part of an existing parts scene without resending the whole file: its code (the lines between // <parte:ID> and // </parte:ID>), name, start or duration. Validated the same way as crear_escena.', { nombre: { type: 'string', description: 'Scene file name' }, parte: { type: 'string', description: 'Part id' }, codigo: { type: 'string', description: 'New JavaScript for this part only' }, titulo: s, inicio: { type: 'number', description: 'Start inside the scene, seconds' }, duracion: n }, ['nombre', 'parte']),
  T('set_look', 'Change the look (tone mapping exposure, bloom, fog, HDRI) of a scene that uses tf_kit, without rewriting its code.', { nombre: s, preset: { type: 'string', enum: ['neutro', 'cine', 'atardecer', 'noche', 'estudio'] }, exposicion: n, bloom: n, niebla_cerca: n, niebla_lejos: n, hdri: { type: 'string', description: 'Relative path of a .hdr in the folder; empty string removes it' }, hdri_fondo: b }, ['nombre']),
  T('get_project', 'Timeline: clips with ids, times in seconds, layers and settings. Call first.'),
  T('list_assets', 'Scenes, images, videos and audio available to add.'),
  T('open_folder', 'Open a folder of Three.js scenes. If it is already open, it only reloads edited scenes and adds new files, keeping the timeline. A different folder replaces the timeline view.', { path: s }, ['path']),
  T('import_media', 'Import audio, image or video files by absolute path.', { paths: { type: 'array', items: s } }, ['paths']),
  T('add_clip', 'Add an asset to the timeline. Without start it goes at the end of the layer.', { asset: s, start: n, track: { type: 'string', enum: ['video', 'audio'] }, layer: i, duration: n }, ['asset']),
  T('update_clip', 'Move, trim or adjust a clip. Higher video layers are drawn on top.', { id: s, start: n, duration: n, in: n, layer: i, speed: n, volume: n, zoom: n, x: n, y: n, opacity: n, brightness: n, contrast: n, saturation: n, fadeIn: n, fadeOut: n, title: s, subtitle: s, showText: b, hidden: b, text: s, size: n, color: s, font: s, bg: b, bgColor: s, bold: b }, ['id']),
  T('set_transition', 'Transition at the start of a clip; without id, at every cut. type: none, fade, black, white, slideLeft, slideUp, wipe, zoomIn.', { id: s, type: s, duration: n }, ['type']),
  T('split_clip', 'Cut a clip at a timeline time.', { id: s, time: n }, ['id', 'time']),
  T('delete_clip', 'Delete ONE clip. To empty the whole timeline use vaciar_linea_de_tiempo, never delete_clip one by one.', { id: s }, ['id']),
  T('vaciar_linea_de_tiempo', 'Empty the whole timeline in one step (selects every clip and deletes them) so you can start again. The project, its folder and its files are kept; one undo restores everything.'),
  T('undo', 'Undo the last edit.'),
  T('preview_frame', 'See the composed video frame at a time, as an image.', { time: n }, ['time']),
  T('save_project', 'Save the project (.tfproj).', { path: s }),
  T('open_project', 'Open a .tfproj project.', { path: s }, ['path']),
  T('export_video', 'Render the timeline to MP4 (runs in background).', { path: s, size: { type: 'integer', enum: [720, 1080] }, fps: { type: 'integer', enum: [30, 60] }, overwrite: b }, ['path']),
  T('export_status', 'Progress of the export.'),
  T('sketchfab_search', 'Search downloadable 3D models on Sketchfab. Use English words.', { query: s, limit: i }, ['query']),
  T('sketchfab_preview', 'See the thumbnail of a Sketchfab model before adding it.', { uid: s }, ['uid']),
  T('sketchfab_add', 'Download a Sketchfab model into the open folder and add it to the video as an orbiting 3D scene (transparent: true to overlay it on a higher layer). Needs the API token saved in the editor. Tell the user the author and license returned in credit.', { uid: s, start: n, layer: i, duration: n, motion: b, transparent: b, color: s, compose: { type: 'boolean', description: 'Only download and return src to load inside a scene part' } }, ['uid']),
  T('add_text', 'Add a text clip. Without layer it goes on a free layer on top. size is in pixels for a 1080 px video; x and y move it from the center (-1 to 1).', { text: s, start: n, duration: n, layer: i, size: n, color: s, font: { type: 'string', enum: ['Segoe UI', 'Arial', 'Georgia', 'Impact', 'Consolas'] }, x: n, y: n, background: b }, ['text']),
  T('add_subtitles', 'Add many subtitles at once on their own layer (one undo step). Give cues (seconds on the timeline) or the text of an .srt/.vtt file in srt. The editor cannot hear the audio: take the timing from the user script or from a transcript. size is in pixels for a 1080 px video.', { cues: { type: 'array', items: { type: 'object', properties: { start: n, end: n, text: s }, required: ['start', 'end', 'text'] } }, srt: s, offset: n, position: { type: 'string', enum: ['bottom', 'middle', 'top'] }, size: n, color: s, background: b, replace: { type: 'boolean', description: 'Remove the current subtitles first' } }),
  T('polyhaven_search', 'Search free CC0 assets from Poly Haven (polyhaven.com): 360 backgrounds (hdris), textures or 3D models. Use English words.', { type: { type: 'string', enum: ['hdris', 'textures', 'models'] }, query: s, limit: i }, ['type']),
  T('polyhaven_preview', 'See the thumbnail of a Poly Haven asset before adding it.', { id: s }, ['id']),
  T('polyhaven_add', 'Download a Poly Haven asset into the open folder and add it to the video. HDRIs become a rotating 360 background, models an orbiting 3D scene (transparent: true to overlay it on a higher layer), textures an image. HDRIs are saved 2048 px wide (4096 with resolution 4k); the editor setting applies when resolution is omitted. Tell the user the asset comes from Poly Haven.', { id: s, resolution: { type: 'string', enum: ['1k', '2k', '4k'] }, start: n, layer: i, duration: n, motion: b, transparent: b, color: s, compose: { type: 'boolean', description: 'Only download and return src to use inside a scene: .hdr, .gltf, or for textures {color, normal, roughness, ao} for pbr()' } }, ['id']),
];

TOOLS.push(
  T('listar_proyectos', 'List the folders, .tfproj projects and scenes available. No other file tool is needed: this server reads and writes everything.'),
  T('crear_proyecto', 'Create a new project (folder + .tfproj) and open it in the editor. ruta is a name or path inside the base folder, e.g. "mi_video".', { ruta: s, formato: { type: 'string', enum: ['9:16', '16:9', '1:1', '4:5', '4:3'] } }, ['ruta']),
  T('crear_carpeta', 'Create a folder inside the allowed folders. Relative paths start at the base folder.', { ruta: s }, ['ruta']),
  T('listar_archivos', 'List the files of an allowed folder (default: the base folder).', { ruta: s }),
  T('leer_archivo', 'Read a text file (scene, project, script) from an allowed folder.', { ruta: s }, ['ruta']),
  T('escribir_archivo', 'Write a text file (helper script, JSON data, guion...) in an allowed folder. For scenes prefer crear_escena, which validates them.', { ruta: s, contenido: s, reemplazar: b }, ['ruta', 'contenido']),
);

// Downloads are opt-in: the scene is built with code unless the person asks for assets
for (const t of TOOLS) if (/^(sketchfab|polyhaven)_/.test(t.name)) t.description = 'ONLY when the person explicitly asks for downloaded assets (models, textures, HDRI); otherwise build everything with code. ' + t.description;

module.exports = ({ app, ipcMain, workspace }) => {
  const cfgFile = () => path.join(app.getPath('userData'), 'mcp.json');
  let server = null, target = null, next = 1, cfg;
  const waiting = new Map();
  const config = () => {
    if (!cfg) {
      try { cfg = JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { cfg = { port: 47821, token: crypto.randomBytes(24).toString('hex') }; fs.writeFileSync(cfgFile(), JSON.stringify(cfg)); }
    }
    return cfg;
  };
  const info = () => {
    const node = (process.env.PATH || '').split(path.delimiter).map(d => path.join(d, 'node.exe')).find(x => fs.existsSync(x)) || 'node';
    const slash = x => x.replace(/\\/g, '/'), bridge = slash(path.join(__dirname, 'mcp-bridge.js'));
    const { port, token } = config(), url = `http://127.0.0.1:${port}/mcp`;
    return {
      on: !!server, url, lite: !!config().lite, tools: (config().lite ? lite.tools : TOOLS).map(({ name, description }) => ({ name, description })),
      codeStdio: `claude mcp add threeframe -- node "${bridge}"`,
      entry: JSON.stringify({ name: 'threeframe', port: 8095, command: [slash(node), bridge] }, null, 2),
      code: `claude mcp add --transport http threeframe ${url} --header "Authorization: Bearer ${token}"`,
      desktop: JSON.stringify({ mcpServers: { threeframe: { command: 'node', args: [path.join(__dirname, 'mcp-bridge.js')] } } }, null, 2),
    };
  };
  const run = (name, args) => new Promise(resolve => {
    if (!target || target.isDestroyed()) return resolve({ error: 'The editor window that activated the connector was closed' });
    const id = next++;
    waiting.set(id, resolve);
    target.send('mcp-call', { id, name, args });
  });
  // Lite mode (Settings): short tool list and instructions for small local models
  const lite = require('./lite')({ workspace, run, fullTools: TOOLS, fullGuides: { guia_de_escena: guide, guia_maestra_shorts: guiaShorts } });
  const setLite = on => {
    config();
    try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) }; } catch {}
    cfg.lite = !!on;
    fs.writeFileSync(cfgFile(), JSON.stringify(cfg));
    return info();
  };
  ipcMain.on('mcp-result', (_, m) => { waiting.get(m.id)?.(m); waiting.delete(m.id); });

  async function answer({ method, params }) {
    if (method === 'initialize') return { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'threeframe-editor', version: '1.1.0' }, instructions: config().lite ? lite.instructions : 'This server handles projects and files itself (listar_proyectos, crear_proyecto, leer_archivo, escribir_archivo), inside safe folders. To turn a script (guion) into video: crear_proyecto or open_folder, then guia_de_escena, then crear_escena. For a Short or video prompts about a topic, call guia_maestra_shorts first. Adjust with modificar_parte and update_clip, and check with preview_frame. Build everything with code: use Sketchfab or Poly Haven only when the person explicitly asks for models, textures, HDRI or assets.' };
    if (method === 'ping') return {};
    if (method === 'tools/list') return { tools: config().lite ? lite.tools : TOOLS };
    if (method === 'tools/call') {
      if (config().lite) return lite.call(params.name, params.arguments);
      if (params.name === 'guia_de_escena') return { content: [{ type: 'text', text: guide() }] };
      if (params.name === 'guia_maestra_shorts') return { content: [{ type: 'text', text: guiaShorts() }] };
      let args = params.arguments || {}, name = params.name;
      try {
        if (Object.hasOwn(workspace.tools, name)) {
          const made = workspace.tools[name](args);
          if (name !== 'crear_proyecto') return { content: [{ type: 'text', text: made.text ?? JSON.stringify(made) }] };
          const opened = await run('open_project', { path: made.proyecto });
          return { content: [{ type: 'text', text: JSON.stringify({ ...made, abierto: !opened.error, aviso: opened.error }) }] };
        }
        args = workspace.guard(name, args);
      } catch (e) { return { isError: true, content: [{ type: 'text', text: e.message }] }; }
      const { result, error } = await run(name, args);
      if (error) return { isError: true, content: [{ type: 'text', text: error }] };
      return { content: [result?.image ? { type: 'image', data: result.image, mimeType: result.mimeType || 'image/jpeg' } : { type: 'text', text: JSON.stringify(result) }] };
    }
    throw Object.assign(new Error('Method not found'), { code: -32601 });
  }
  function handle(req, res) {
    const reply = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(body ? JSON.stringify(body) : ''); };
    // Web pages send Origin: refuse them, and require the key
    if (req.headers.origin || req.headers.authorization !== 'Bearer ' + config().token) return reply(403);
    if (req.method !== 'POST') return reply(405);
    let body = '';
    req.on('data', d => { body += d; if (body.length > 2e6) req.destroy(); });
    req.on('end', async () => {
      let msg;
      try { msg = JSON.parse(body); } catch { return reply(400); }
      if (msg.id === undefined) return reply(202);
      try { reply(200, { jsonrpc: '2.0', id: msg.id, result: await answer(msg) }); }
      catch (e) { reply(200, { jsonrpc: '2.0', id: msg.id, error: { code: e.code || -32603, message: e.message } }); }
    });
  }
  async function toggle(sender, on) {
    server?.close(); server = null;
    if (on) {
      const srv = http.createServer(handle);
      await new Promise((res, rej) => { srv.once('error', rej); srv.listen(config().port, '127.0.0.1', res); });
      server = srv; target = sender;
    }
    return info();
  }
  ipcMain.handle('mcpInfo', () => info());
  ipcMain.handle('mcpLite', (_, on) => setLite(on));
  ipcMain.handle('mcpToggle', (e, on) => toggle(e.sender, on));
  return { toggle };
};
