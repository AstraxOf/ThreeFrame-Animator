const { contextBridge, ipcRenderer, webUtils } = require('electron');
const api = {};
for (const n of ['pick', 'open', 'encoders', 'saveAs', 'start', 'frame', 'finish', 'cancel', 'testInfo', 'pickAudio', 'readAudio', 'openProject', 'saveProjectAs', 'readProject', 'writeProject', 'newWindow', 'exists', 'polyhaven', 'sketchfab', 'mcpInfo', 'mcpToggle', 'mcpLite', 'watch', 'stamps', 'writeScene', 'good', 'createProject', 'template'])
  api[n] = a => ipcRenderer.invoke(n, a);
api.testDone = m => ipcRenderer.send('testDone', m);
api.pathOf = f => webUtils.getPathForFile(f);
api.onFolder = cb => ipcRenderer.on('folder-changed', (_, files) => cb(files));
api.onMcp = cb => ipcRenderer.on('mcp-call', (_, m) => cb(m));
api.mcpResult = m => ipcRenderer.send('mcp-result', m);
contextBridge.exposeInMainWorld('api', api);
