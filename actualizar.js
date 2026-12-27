// Updates this copy with whatever is on GitHub (main). Runs before the editor opens.
// Actualiza esta copia con lo que haya en GitHub (main). Se ejecuta antes de abrir el editor.
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync, execSync } = require('child_process');

const REPO = 'AstraxOf/ThreeFrame-Animator', BRANCH = 'main';
const ROOT = __dirname;
const STATE = path.join(ROOT, '.version_instalada.json');   // only for ZIP copies
const at = (...p) => path.join(ROOT, ...p);
const say = m => console.log('[actualizar] ' + m);

// git clone: only fast-forward, never over local work
function updateClone() {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();
  if (git('rev-parse', '--abbrev-ref', 'HEAD') !== BRANCH) return say('Not on main, skipped / No estás en main, se omite.');
  if (git('status', '--porcelain', '--untracked-files=no')) return say('Local changes, skipped / Hay cambios locales, se omite.');
  git('fetch', '--quiet', 'origin', BRANCH);
  if (!+git('rev-list', '--count', 'HEAD..origin/' + BRANCH)) return say('Up to date / Al día.');
  git('merge', '--ff-only', '--quiet', 'origin/' + BRANCH);
  say('Updated / Actualizado.');
}

async function get(url, accept) {
  const r = await fetch(url, { headers: { 'user-agent': 'threeframe-updater', accept: accept || '*/*' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return r;
}

const list = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? list(p, base) : [path.relative(base, p)];
});

// ZIP download: copy the new files and remove the ones deleted from the repository
async function updateZip() {
  let state = {};
  try { state = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch {}
  const sha = (await (await get(`https://api.github.com/repos/${REPO}/commits/${BRANCH}`, 'application/vnd.github.sha')).text()).trim();
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('Unexpected answer from GitHub');
  if (sha === state.sha) return say('Up to date / Al día.');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-update-'));
  try {
    const zip = path.join(tmp, 'repo.zip'), out = path.join(tmp, 'out');
    fs.writeFileSync(zip, Buffer.from(await (await get(`https://codeload.github.com/${REPO}/zip/${sha}`)).arrayBuffer()));
    fs.mkdirSync(out);
    const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'bsdtar';
    execFileSync(tar, ['-xf', zip, '-C', out]);
    const src = path.join(out, fs.readdirSync(out)[0]);
    const files = list(src);
    for (const f of files) {
      fs.mkdirSync(path.dirname(at(f)), { recursive: true });
      fs.copyFileSync(path.join(src, f), at(f));
    }
    for (const f of state.files || []) if (!files.includes(f)) fs.rmSync(at(f), { force: true });
    fs.writeFileSync(STATE, JSON.stringify({ sha, files }));
    say('Updated / Actualizado.');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// New or changed libraries: install them. The marker is written only on success, so a failure retries.
function updateLibraries() {
  if (!fs.existsSync(at('node_modules'))) return;   // first run: the .bat installs everything
  const hash = crypto.createHash('sha1');
  for (const f of ['package.json', 'package-lock.json']) if (fs.existsSync(at(f))) hash.update(fs.readFileSync(at(f), 'utf8').replace(/\r/g, ''));
  const now = hash.digest('hex'), marker = at('node_modules', '.tf_deps');
  if (fs.existsSync(marker) && fs.readFileSync(marker, 'utf8') === now) return;
  say('Installing libraries / Instalando librerías...');
  const before = fs.readFileSync(at('package-lock.json'));
  execSync('npm install --no-audit --no-fund', { cwd: ROOT, stdio: 'inherit' });
  fs.writeFileSync(at('package-lock.json'), before);   // keep the repository's file, so clones stay clean
  // some npm versions skip install scripts, which would leave the old Electron
  const read = f => { try { return fs.readFileSync(f, 'utf8').trim().replace(/^v/, ''); } catch { return ''; } };
  const wanted = require(at('node_modules', 'electron', 'package.json')).version;
  if (process.platform === 'win32' && read(at('node_modules', 'electron', 'dist', 'version')) !== wanted) execFileSync(process.execPath, [at('instalar.js')], { stdio: 'inherit' });
  fs.writeFileSync(marker, now);
}

(async () => {
  // any failure (no internet, no git...) must not stop the editor from opening
  try { if (fs.existsSync(at('.git'))) updateClone(); else await updateZip(); }
  catch (e) { say('Could not check for updates / No se pudo actualizar: ' + e.message.split('\n')[0]); }
  try { updateLibraries(); }
  catch (e) { say('Could not install libraries / No se pudieron instalar las librerías: ' + e.message.split('\n')[0]); }
})();
