// Backup installer: on some Node.js versions the bundled one unpacks only part of the files
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const dir = path.join(__dirname, 'node_modules', 'electron'), dist = path.join(dir, 'dist');
const { downloadArtifact } = require(require.resolve('@electron/get', { paths: [dir] }));
(async () => {
  const zip = await downloadArtifact({ version: require(path.join(dir, 'package.json')).version, artifactName: 'electron', platform: 'win32', arch: process.arch, checksums: require(path.join(dir, 'checksums.json')) });
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });
  execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', zip, '-C', dist], { stdio: 'inherit' });
  fs.writeFileSync(path.join(dir, 'path.txt'), 'electron.exe');
})().catch(e => { console.error(e.message); process.exit(1); });