// 调试导出页：收集 console / 异常
const CDP_PORT = 9223;
const http = require('http');
function getJson(p) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port: CDP_PORT, path: p }, r => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } });
    }).on('error', rej);
  });
}
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = []; }
  static async connect(url) {
    const WebSocket = (await import('ws')).default;
    const ws = new WebSocket(url, { perMessageDeflate: false });
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
    const c = new CDP(ws);
    ws.on('message', m => {
      const msg = JSON.parse(m);
      if (msg.id && c.pending.has(msg.id)) {
        const { res, rej } = c.pending.get(msg.id);
        c.pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      } else if (msg.method) c.listeners.forEach(f => f(msg));
    });
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}
async function main() {
  const targets = await getJson('/json/list');
  const exp = targets.find(t => t.url.startsWith('file:'));
  if (!exp) { console.error('no file: target'); process.exit(1); }
  const c = await CDP.connect(exp.webSocketDebuggerUrl);
  c.listeners.push(msg => {
    if (msg.method === 'Runtime.consoleAPICalled')
      console.log('[console.' + msg.params.type + ']', msg.params.args.map(a => a.value || a.description || '').join(' '));
    if (msg.method === 'Runtime.exceptionThrown')
      console.log('[EXCEPTION]', msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Log.entryAdded')
      console.log('[log.' + msg.params.entry.level + ']', msg.params.entry.text, msg.params.entry.url || '');
  });
  await c.send('Runtime.enable');
  await c.send('Log.enable');
  const r = await c.send('Runtime.evaluate', { expression: `document.querySelector('#cv').click(); 'clicked'`, returnByValue: true });
  console.log('click:', r.result.value);
  await new Promise(r2 => setTimeout(r2, 1500));
  const st = await c.send('Runtime.evaluate', {
    expression: `JSON.stringify({title: document.title, hasData: !!window.__EXPORT_DATA__, words: window.__EXPORT_DATA__ && window.__EXPORT_DATA__.words.length})`,
    returnByValue: true,
  });
  console.log('state:', st.result.value);
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
