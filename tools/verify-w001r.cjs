// W-001r 无头浏览器验收：高级参数即时生效、BGM 播放与音量滑杆、星空+波浪渲染帧、
// 导出离线课件行为一致；同时采集原站同状态截图供并排对照。
// 使用方式：先启动 vite dev(:5199) 与 Chrome CDP(:9223)，再 node tools/verify-w001r.cjs
const fs = require('fs');
const http = require('http');
const path = require('path');

const PORT = 9223;
const LOCAL = 'http://127.0.0.1:5199/';
const ORIGIN = 'https://www.wordbeat.cn/workbench/';
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'reviews');
const TEMP = path.join(ROOT, '.local');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(TEMP, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJson = p => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path: p }, r => {
    let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } });
  }).on('error', rej);
});
async function newTarget(url) {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  if (!r.ok) throw new Error('new target failed: ' + r.status);
  return r.json();
}
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); }
  static async connect(url) {
    const WebSocket = (await import('ws')).default;
    const ws = new WebSocket(url, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
    const c = new CDP(ws);
    ws.on('message', m => {
      const msg = JSON.parse(m);
      if (msg.id && c.pending.has(msg.id)) {
        const { res, rej } = c.pending.get(msg.id); c.pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      }
    });
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
}
const evalJs = async (c, expr) => {
  const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('page eval: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
};
async function shot(c, name) {
  const s = await c.send('Page.captureScreenshot', { format: 'png' });
  const p = path.join(SHOTS, name);
  fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
  console.log('shot: ' + p);
}
async function instrument(c) {
  await c.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      window.__audioLog=[]; window.__errs=[];
      window.addEventListener('error',e=>window.__errs.push(String(e.message)));
      window.addEventListener('unhandledrejection',e=>window.__errs.push(String(e.reason)));
      for (const m of ['setValueAtTime','setTargetAtTime']) {
        const orig = AudioParam.prototype[m];
        AudioParam.prototype[m] = function(v,...a){ window.__audioLog.push({m, v}); return orig.call(this,v,...a); };
      }
    `,
  });
}

(async () => {
  const report = { steps: [] };
  const log = (k, v) => { report.steps.push({ [k]: v }); console.log(k + ': ' + JSON.stringify(v)); };

  // ---------- 我们的工作台 ----------
  let page = (await getJson('/json/list')).find(t => t.type === 'page' && t.url.startsWith(LOCAL));
  if (!page) page = await newTarget(LOCAL);
  const c = await CDP.connect(page.webSocketDebuggerUrl);
  await c.send('Page.enable');
  await c.send('Page.bringToFront');
  await instrument(c);
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: LOCAL });
  await sleep(2200);

  const words = 'cat 猫\ndog 狗\nsun 太阳\nbook 书\nwater 水\napple 苹果\npencil 铅笔\nrabbit 兔子\nelephant 大象\nbanana 香蕉\numbrella 雨伞\ncomputer 电脑';
  const added = await evalJs(c, `(function(){
    document.querySelector('[data-tab="custom"]').click();
    document.querySelector('#customInput').value = ${JSON.stringify(words)};
    document.querySelector('#btnParse').click();
    return document.querySelector('#wordCount').textContent;
  })()`);
  log('ourWords', added);
  await shot(c, 'W-001r-shot-ours-default.png');

  const advanced = await evalJs(c, `(function(){ document.querySelector('#advPanel').open=true; return document.querySelector('#advPanel').open; })()`);
  log('advancedOpen', advanced);
  await shot(c, 'W-001r-shot-ours-advanced.png');

  const hashExpr = `(function(){
    const s=document.querySelector('#cv').toDataURL();
    let h=0; for(let i=0;i<s.length;i++) h=(Math.imul(h,31)+s.charCodeAt(i))>>>0;
    return h + ':' + s.length;
  })()`;
  const beforeHash = await evalJs(c, hashExpr);
  const paramsApplied = await evalJs(c, `(function(){
    document.querySelector('[data-theme="wave-rhythm"]').click();
    const set=(sel,v,evt)=>{const e=document.querySelector(sel);e.value=v;e.dispatchEvent(new Event(evt,{bubbles:true}));};
    set('#selBorderShape','wave','change');
    set('#selBackground','stars','change');
    set('#selLineStyle','dashed','change');
    set('#rngEffects','100','input');
    set('#rngLineWidth','20','input');
    return {
      shape:document.querySelector('#selBorderShape').value,
      background:document.querySelector('#selBackground').value,
      line:document.querySelector('#selLineStyle').value,
      effects:document.querySelector('#valEffects').textContent,
      width:document.querySelector('#valLineWidth').textContent,
      bgm:document.querySelector('#selBgm').value,
    };
  })()`);
  await sleep(400);
  const afterHash = await evalJs(c, hashExpr);
  log('paramsApplied', { ...paramsApplied, canvasChanged: beforeHash !== afterHash });

  const before = await evalJs(c, `window.__audioLog.length`);
  await evalJs(c, `document.querySelector('#btnPlay').click()`);
  await sleep(1300);
  const playingUi = await evalJs(c, `JSON.stringify({
    playText:document.querySelector('#btnPlay').textContent,
    pauseDisabled:document.querySelector('#btnPause').disabled,
    hint:document.querySelector('#playHint').textContent,
    audioCalls:window.__audioLog.length,
    errors:window.__errs
  })`);
  log('playingUi', JSON.parse(playingUi));

  const gainZero = await evalJs(c, `(function(){
    const r=document.querySelector('#rngBgm'); r.value='0'; r.dispatchEvent(new Event('input',{bubbles:true}));
    return {label:document.querySelector('#valBgm').textContent, zeros:window.__audioLog.filter(x=>x.v===0).length};
  })()`);
  await sleep(300);
  const gainFull = await evalJs(c, `(function(){
    const r=document.querySelector('#rngBgm'); r.value='100'; r.dispatchEvent(new Event('input',{bubbles:true}));
    return {label:document.querySelector('#valBgm').textContent, positives:window.__audioLog.filter(x=>x.v>0).length};
  })()`);
  log('bgmSlider', { zero: gainZero, full: gainFull });
  await shot(c, 'W-001r-shot-ours-stars-wave.png');

  const toggled = await evalJs(c, `(function(){
    const cv=document.querySelector('#cv'); cv.click();
    const paused=document.querySelector('#playHint').textContent;
    cv.click();
    return {paused, resumed:document.querySelector('#playHint').textContent};
  })()`);
  log('canvasToggle', toggled);
  await evalJs(c, `document.querySelector('#btnStop').click()`);

  // ---------- 导出离线文件 ----------
  const html = await evalJs(c, `(async () => {
    const { buildStandaloneHtml } = await import('/src/export/exporter.js');
    const rows=[...document.querySelectorAll('#wordList li')].map(li=>({
      word:li.querySelector('.w-word').textContent,
      meaning:li.querySelector('.w-meaning').textContent,
    }));
    const set=v=>document.querySelector(v).value;
    return buildStandaloneHtml({
      words:rows,
      title:document.querySelector('#inTitle').value,
      subtitle:document.querySelector('#inSubtitle').value,
      themeId:document.querySelector('.theme-btn.active').dataset.theme,
      themeParams:{
        borderShape:set('#selBorderShape'), lineStyle:set('#selLineStyle'),
        lineWidth:Number(set('#rngLineWidth')), background:set('#selBackground'),
        effects:Number(set('#rngEffects')),
      },
      bgmId:set('#selBgm'), bgmVolume:Number(set('#rngBgm')),
      leadVoice:set('#selLeadVoice'), followVoice:set('#selFollowVoice'),
      bpm:Number(set('#selSpeed')), loopCount:Number(set('#selLoop')),
      credit:document.querySelector('#inCredit').value,
    });
  })()`);
  const exportPath = path.join(TEMP, 'W-001r-exported.html');
  fs.writeFileSync(exportPath, html, 'utf8');
  log('exportBytes', html.length);

  const expTarget = await newTarget('file:///' + exportPath.replace(/\\/g, '/'));
  const e = await CDP.connect(expTarget.webSocketDebuggerUrl);
  await e.send('Page.enable');
  await e.send('Page.bringToFront');
  await instrument(e);
  await e.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await e.send('Page.reload');
  await sleep(1200);
  await evalJs(e, `document.querySelector('#cv').click()`);
  await sleep(1300);
  const offline = await evalJs(e, `JSON.stringify({
    title:document.title,
    hint:document.querySelector('#hint').textContent,
    audioCalls:window.__audioLog.length,
    errors:window.__errs,
    canvasNonEmpty:(()=>{const d=document.querySelector('#cv').getContext('2d').getImageData(0,0,1920,1080).data;let n=0;for(let i=3;i<d.length;i+=997)if(d[i])n++;return n;})()
  })`);
  log('offlineExport', JSON.parse(offline));
  await shot(e, 'W-001r-shot-ours-export-playing.png');

  // ---------- 原站同状态截图 ----------
  let origin = (await getJson('/json/list')).find(t => t.type === 'page' && t.url.includes('wordbeat.cn'));
  if (!origin) origin = await newTarget(ORIGIN);
  const o = await CDP.connect(origin.webSocketDebuggerUrl);
  await o.send('Page.enable');
  await o.send('Page.bringToFront');
  await o.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await o.send('Page.navigate', { url: ORIGIN });
  await sleep(5000);
  await shot(o, 'W-001r-shot-origin-default.png');

  await evalJs(o, `([...document.querySelectorAll('button')].find(b=>b.textContent.includes('高级参数微调'))||{}).click?.()`);
  await sleep(500);
  await shot(o, 'W-001r-shot-origin-advanced.png');

  const originParams = await evalJs(o, `(function(){
    const clickText=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t)?.click();
    const theme=[...document.querySelectorAll('button[title]')].find(b=>b.title==='海浪律动'); theme?.click();
    clickText('波浪'); clickText('星空'); clickText('虚线');
    return {theme:theme?.title, panel:[...document.querySelectorAll('button')].some(b=>b.textContent.includes('收起高级参数'))};
  })()`);
  log('originParams', originParams);
  await sleep(500);
  await evalJs(o, `([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='▶ 播放')||{}).click?.()`);
  await sleep(1300);
  await shot(o, 'W-001r-shot-origin-stars-wave.png');

  fs.writeFileSync(path.join(TEMP, 'W-001r-browser-report.json'), JSON.stringify(report, null, 2));
  console.log('VERIFY-W001R-DONE');
  process.exit(0);
})().catch(e => { console.error('VERIFY-W001R-FAILED', e); process.exit(1); });
