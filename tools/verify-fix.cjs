// 修复轮复现+验证：含 </script> 标题、DataURL 背景、标题同步的导出文件实测
const CDP_PORT = 9223;
const fs = require('fs');
const http = require('http');
const path = require('path');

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

// 1x1 红色 PNG → 放大 DataURL（真实格式）
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const BG_DATAURL = 'data:image/png;base64,' + PNG_B64;

async function main() {
  const targets = await getJson('/json/list');
  const page = targets.find(t => t.type === 'page' && t.url.startsWith('http://localhost:5199'));
  if (!page) { console.error('no workbench page'); process.exit(1); }
  const c = await CDP.connect(page.webSocketDebuggerUrl);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const evalJs = async expr => {
    const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval error: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };

  await c.send('Page.enable');
  await c.send('Page.navigate', { url: 'http://localhost:5199/' });
  await sleep(1500);

  // 加入词表（刷新后状态干净）
  const count = await evalJs(`(async () => {
    const sel = document.querySelector('#selGrade');
    for (let i = 0; i < 20 && !sel.options.length; i++) await new Promise(r=>setTimeout(r,200));
    document.querySelector('#btnAddUnit').click();
    return document.querySelector('#wordCount').textContent;
  })()`);
  console.log('words:', count);

  // 在页面内构建三份导出：注入标题、背景图、标题同步
  const htmlInject = await evalJs(`(async () => {
    const { buildStandaloneHtml } = await import('/src/export/exporter.js');
    const rows = [...document.querySelectorAll('#wordList li')].map(li => ({
      word: li.querySelector('.w-word').textContent,
      meaning: li.querySelector('.w-meaning').textContent,
    }));
    return buildStandaloneHtml({
      words: rows,
      title: '</script><img src=x onerror=window.__XSS=1>标题',
      subtitle: '注入测试',
      themeId: 'neon-night', bpm: 120, loopCount: 1,
      bgImageDataUrl: null, credit: '技术支持 · WB-Workbench',
    });
  })()`);
  fs.writeFileSync(path.join(__dirname, '..', '.local', 'exp-inject.html'), htmlInject, 'utf8');
  console.log('exp-inject.html:', htmlInject.length, 'B');

  const htmlBg = await evalJs(`(async () => {
    const { buildStandaloneHtml } = await import('/src/export/exporter.js');
    const rows = [...document.querySelectorAll('#wordList li')].map(li => ({
      word: li.querySelector('.w-word').textContent,
      meaning: li.querySelector('.w-meaning').textContent,
    }));
    return buildStandaloneHtml({
      words: rows, title: '背景图课件', subtitle: '背景测试',
      themeId: 'bright-stage', bpm: 120, loopCount: 1,
      bgImageDataUrl: '${PNG_B64 === '' ? '' : 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='}',
      credit: '技术支持 · WB-Workbench',
    });
  })()`);
  fs.writeFileSync(path.join(__dirname, '..', '.local', 'exp-bg.html'), htmlBg, 'utf8');
  console.log('exp-bg.html:', htmlBg.length, 'B');

  // 标题同步：先导出 A，改标题后导出 B
  const htmlT1 = await evalJs(`(async () => {
    const { buildStandaloneHtml } = await import('/src/export/exporter.js');
    const rows = [...document.querySelectorAll('#wordList li')].map(li => ({
      word: li.querySelector('.w-word').textContent, meaning: li.querySelector('.w-meaning').textContent }));
    return buildStandaloneHtml({ words: rows, title: '第一版标题', subtitle: '', themeId: 'bright-stage', bpm: 120, loopCount: 1, credit: '' });
  })()`);
  await evalJs(`(() => { const el = document.querySelector('#inTitle'); el.value = '第二版标题'; el.dispatchEvent(new Event('input', {bubbles:true})); return document.title; })()`);
  const stateTitle = await evalJs(`(window.__stateTitle ? window.__stateTitle : 'unknown')`);
  const htmlT2 = await evalJs(`(async () => {
    const { buildStandaloneHtml } = await import('/src/export/exporter.js');
    const rows = [...document.querySelectorAll('#wordList li')].map(li => ({
      word: li.querySelector('.w-word').textContent, meaning: li.querySelector('.w-meaning').textContent }));
    return buildStandaloneHtml({ words: rows, title: document.querySelector('#inTitle').value, subtitle: '', themeId: 'bright-stage', bpm: 120, loopCount: 1, credit: '' });
  })()`);
  fs.writeFileSync(path.join(__dirname, '..', '.local', 'exp-t1.html'), htmlT1, 'utf8');
  fs.writeFileSync(path.join(__dirname, '..', '.local', 'exp-t2.html'), htmlT2, 'utf8');
  console.log('title sync exports written');

  // 打开注入导出文件，验证可打开可播 + 无 XSS 执行
  const t = await c.send('Target.createTarget', { url: 'file:///' + path.resolve(__dirname, '..', '.local', 'exp-inject.html').replace(/\\/g, '/') });
  let pg = null;
  for (let i = 0; i < 10 && !pg; i++) {
    await sleep(500);
    const ts = await getJson('/json/list');
    pg = ts.find(x => x.targetId === t.targetId) || ts.find(x => x.url.includes('exp-inject.html'));
  }
  if (!pg) throw new Error('inject page target not found');
  const c2 = await CDP.connect(pg.webSocketDebuggerUrl);
  await c2.send('Runtime.enable');
  const errs = [];
  c2.listeners.push(msg => {
    if (msg.method === 'Runtime.exceptionThrown') errs.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  });
  const info = await c2.send('Runtime.evaluate', { expression: `JSON.stringify({
    title: document.title,
    xss: !!window.__XSS,
    hasData: !!window.__EXPORT_DATA__,
    words: window.__EXPORT_DATA__ ? window.__EXPORT_DATA__.words.length : -1,
    dataTitle: window.__EXPORT_DATA__ ? window.__EXPORT_DATA__.title : null,
  })`, returnByValue: true });
  console.log('inject page:', info.result.value, 'exceptions:', errs.length ? errs : 'none');
  // 点击播放
  await c2.send('Runtime.evaluate', { expression: `document.querySelector('#cv').click()`, returnByValue: true });
  await sleep(1200);
  const s1 = await c2.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(__dirname, '..', '.local', 'shots', 'fix-inject-playing.png'), Buffer.from(s1.data, 'base64'));
  const playing = await c2.send('Runtime.evaluate', { expression: `(()=>{const c=document.querySelector('#cv'),x=c.getContext('2d');const d=x.getImageData(800,420,320,80).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]!==0)n++;return n>0})()`, returnByValue: true });
  console.log('inject playing has content:', playing.result.value);

  // 背景图导出页验证
  await c.send('Target.createTarget', { url: 'file:///' + path.resolve(__dirname, '..', '.local', 'exp-bg.html').replace(/\\/g, '/') });
  let pgBg = null;
  for (let i = 0; i < 10 && !pgBg; i++) {
    await sleep(500);
    const ts = await getJson('/json/list');
    pgBg = ts.find(x => x.url.includes('exp-bg.html'));
  }
  if (!pgBg) throw new Error('bg page target not found');
  const c3 = await CDP.connect(pgBg.webSocketDebuggerUrl);
  const bgInfo = await c3.send('Runtime.evaluate', {
    expression: `new Promise(res => {
      const d = window.__EXPORT_DATA__;
      const img = new Image();
      img.onload = () => res(JSON.stringify({hasUrl: !!d.bgImageDataUrl, loaded: true, w: img.naturalWidth}));
      img.onerror = () => res(JSON.stringify({hasUrl: !!d.bgImageDataUrl, loaded: false}));
      img.src = d.bgImageDataUrl;
      setTimeout(() => res(JSON.stringify({hasUrl: !!d.bgImageDataUrl, loaded: img.complete && img.naturalWidth>0, w: img.naturalWidth})), 800);
    })`, awaitPromise: true, returnByValue: true,
  });
  console.log('bg page:', bgInfo.result.value);
  const s2 = await c3.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(__dirname, '..', '.local', 'shots', 'fix-bg-idle.png'), Buffer.from(s2.data, 'base64'));

  console.log('FIX-VERIFY-DONE');
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
