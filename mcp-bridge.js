// stdio <-> HTTP bridge for MCP clients that start a command (e.g. Claude Desktop)
const fs = require('fs'), path = require('path'), readline = require('readline');
const file = path.join(process.env.APPDATA, 'ThreeFrame Animator', 'mcp.json');

readline.createInterface({ input: process.stdin }).on('line', async line => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  try {
    const { port, token } = JSON.parse(fs.readFileSync(file, 'utf8'));
    const res = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: line });
    const text = await res.text();
    if (msg.id !== undefined) process.stdout.write((text || JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: 'HTTP ' + res.status } })) + '\n');
  } catch {
    if (msg.id === undefined) return;
    // the editor is closed or the connector is off: still let the client start
    const off = 'Open ThreeFrame Animator and activate the MCP connector.';
    const result = msg.method === 'initialize' ? { protocolVersion: msg.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'threeframe-editor', version: '1.0.0' } } : null;
    process.stdout.write(JSON.stringify(result ? { jsonrpc: '2.0', id: msg.id, result } : { jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: off } }) + '\n');
  }
});
