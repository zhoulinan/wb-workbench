// 驱动 Chrome DevTools Protocol 验证页面（导航、截图、交互、导出验证）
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
      } else if (msg.method) {
        c.listeners.forEach(f => f(msg));
      }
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
  on(fn) { this.listeners.push(fn); }
}

async function main() {
  const targets = await getJson('/json/list');
  const page = targets.find(t => t.type === 'page' && t.url.startsWith('http://localhost:5199'));
  if (!page) { console.error('no page target'); process.exit(1); }
  const c = await CDP.connect(page.webSocketDebuggerUrl);

  const shots = path.join(__dirname, '..', '.local', 'shots');
  fs.mkdirSync(shots, { recursive: true });

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const evalJs = async expr => {
    const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('page eval error: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };

  // 0. 刷新页面，规避上次运行的 alert 阻塞与状态残留
  await c.send('Page.enable');
  await c.send('Page.navigate', { url: 'http://localhost:5199/' });
  await sleep(1500);

  // 1. 三栏布局截图
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(600);
  let shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(shots, 'layout-full.png'), Buffer.from(shot.data, 'base64'));
  console.log('layout-full.png saved');

  // 2. 通过 UI 加入词库单元
  const added = await evalJs(`(async () => {
    const sel = document.querySelector('#selGrade');
    // 等待词库加载
    for (let i = 0; i < 20 && !sel.options.length; i++) await new Promise(r=>setTimeout(r,200));
    document.querySelector('#btnAddUnit').click();
    const count = document.querySelector('#wordCount').textContent;
    return count;
  })()`);
  console.log('words added:', added);

  // 3. 播放中截图
  await evalJs(`document.querySelector('#btnPlay').click()`);
  await sleep(2200);
  shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(shots, 'playing-frame.png'), Buffer.from(shot.data, 'base64'));
  console.log('playing-frame.png saved');

  // 播放状态检查
  const playing = await evalJs(`(function(){
    // 检查 canvas 有无内容（当前词中栏绘制）
    const cv = document.querySelector('#cv');
    const ctx = cv.getContext('2d');
    const d = ctx.getImageData(0,0,1920,100).data;
    let nonBg = 0;
    for (let i=0;i<d.length;i+=4) if (d[i+3]!==0) nonBg++;
    return {canvasHasContent: nonBg > 0};
  })()`);
  console.log('playing state:', JSON.stringify(playing));

  // 停止
  await evalJs(`document.querySelector('#btnStop').click()`);

  // 4. 导出 HTML 并保存
  const exported = await evalJs(`(function(){
    // 拦截 a.click 下载：直接调用构建函数拿 HTML
    // 简便方式：直接在页面里重新构建导出串
    return null;
  })()`);
  // 直接用模块导入构建
  const html = await evalJs(`(async () => {
    const mod = await import('/src/export/exporter.js');
    const words = window.__testWords || null;
    return mod.buildStandaloneHtml ? 'exporter-loadable' : 'missing';
  })()`);
  console.log('exporter loadable:', exported, html);

  // 真实导出：替换 blob URL 流程，读取下载文件比较复杂；改为在页面内直接构建并回传
  const htmlOut = await evalJs(`(async () => {
    const { buildStandaloneHtml } = await import('/src/export/exporter.js');
    // 从页面 state 取词（main.js 里 state 未暴露；直接用 UI 词表数据重建）
    const rows = [...document.querySelectorAll('#wordList li')].map(li => ({
      word: li.querySelector('.w-word').textContent,
      meaning: li.querySelector('.w-meaning').textContent,
    }));
    return buildStandaloneHtml({
      words: rows,
      title: '测试课件',
      subtitle: '验收导出',
      themeId: 'neon-night',
      bpm: 120,
      loopCount: 1,
      credit: '技术支持 · WB-Workbench',
    });
  })()`);
  const outPath = path.join(__dirname, '..', '.local', 'exported-lesson.html');
  fs.writeFileSync(outPath, htmlOut, 'utf8');
  console.log('exported-lesson.html saved:', htmlOut.length, 'bytes');

  // 5. 在新标签打开导出文件验证可播
  const { Target } = { Target: null };
  const t = await c.send('Target.createTarget', { url: 'file:///' + outPath.replace(/\\\\/g, '/').replace(/\\/g, '/') });
  await sleep(1500);
  const targets2 = await getJson('/json/list');
  const exp = targets2.find(t2 => t2.targetId === t.targetId) || targets2.find(t2 => t2.url.startsWith('file:'));
  const c2 = await CDP.connect(exp.webSocketDebuggerUrl);
  const ok2 = await c2.send('Runtime.evaluate', { expression: `document.title`, returnByValue: true });
  console.log('exported page title:', ok2.result.value);
  // 点击 canvas 开始播放，验证无异常
  const playRes = await c2.send('Runtime.evaluate', {
    expression: `(function(){ document.querySelector('#cv').click(); return 'clicked'; })()`,
    returnByValue: true,
  });
  await sleep(1000);
  const errs = await c2.send('Runtime.evaluate', {
    expression: `window.__errs ? JSON.stringify(window.__errs) : 'no-err-hook'`,
    returnByValue: true,
  });
  console.log('exported play:', playRes.result.value, errs.result.value);
  await c2.send('Page.captureScreenshot', { format: 'png' }).then(s => {
    fs.writeFileSync(path.join(shots, 'exported-playing.png'), Buffer.from(s.data, 'base64'));
    console.log('exported-playing.png saved');
  });

  console.log('VERIFY-DONE');
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
