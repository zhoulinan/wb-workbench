// W-001r 修复轮无头验收：完整播放时长 / 循环次数 / 暂停与停止后无残留朗读 /
// 恢复模板默认同步 BGM 强度。使用方式：
//   1) npm run dev -- --host 127.0.0.1 --port 5199
//   2) Chrome --headless=new --remote-debugging-port=9223
//   3) node tools/verify-w001r-fix.cjs
const fs = require('fs');
const http = require('http');
const path = require('path');

const PORT = 9223;
const LOCAL = 'http://127.0.0.1:5199/';
const ROOT = path.resolve(__dirname, '..');
const TEMP = path.join(ROOT, '.local');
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
    const ws = new WebSocket(url, { perMessageDeflate: false, maxPayload: 64 * 1024 * 1024 });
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
async function instrument(c) {
  await c.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      window.__speakLog = []; window.__cancelLog = []; window.__ctxCloseLog = []; window.__errs = [];
      window.addEventListener('error', e => window.__errs.push(String(e.message)));
      window.addEventListener('unhandledrejection', e => window.__errs.push(String(e.reason)));
      try {
        if (!window.SpeechSynthesisUtterance) {
          window.SpeechSynthesisUtterance = function (text) { this.text = text; };
        }
        var ss = window.speechSynthesis;
        if (!ss) {
          ss = window.speechSynthesis = {
            speak: function (u) {}, cancel: function () {}, pause: function () {}, resume: function () {},
            getVoices: function () { return []; },
          };
        }
        var origSpeak = ss.speak, origCancel = ss.cancel;
        ss.speak = function (u) { window.__speakLog.push({ t: performance.now(), text: u && u.text }); return origSpeak.call(ss, u); };
        ss.cancel = function () { window.__cancelLog.push({ t: performance.now() }); return origCancel.call(ss); };
      } catch (e) { window.__errs.push('speech instrument: ' + e); }
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        var origClose = AC.prototype.close;
        AC.prototype.close = function () { window.__ctxCloseLog.push({ t: performance.now() }); return origClose.call(this); };
      } catch (e) { window.__errs.push('audio instrument: ' + e); }
    `,
  });
}
async function setViewport(c) {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.bringToFront');
}

const report = { steps: [], errors: [] };
const log = (k, v) => { report.steps.push({ [k]: v }); console.log(k + ': ' + JSON.stringify(v)); };

const SAMPLE = 'cat 猫\ndog 狗\nsun 太阳\nbook 书\nwater 水\napple 苹果\npencil 铅笔\nrabbit 兔子\nelephant 大象\nbanana 香蕉\numbrella 雨伞\ncomputer 电脑';

async function addWords(c, text) {
  return evalJs(c, `(function(){
    document.querySelector('[data-tab="custom"]').click();
    var t = document.querySelector('#customInput');
    t.value = ${JSON.stringify(text)};
    document.querySelector('#btnParse').click();
    return document.querySelector('#wordCount').textContent;
  })()`);
}
async function clearWords(c) {
  return evalJs(c, `(function(){
    document.querySelector('#btnClear').click();
    return document.querySelector('#wordCount').textContent;
  })()`);
}
async function setSelect(c, sel, value, evt = 'change') {
  return evalJs(c, `(function(){
    var el = document.querySelector(${JSON.stringify(sel)});
    el.value = ${JSON.stringify(String(value))};
    el.dispatchEvent(new Event(${JSON.stringify(evt)}, { bubbles: true }));
    return el.value;
  })()`);
}

/** 点击播放并轮询到自然结束，返回实测时长与音频上下文关闭时刻。 */
async function measurePlayback(c, expectedWords) {
  const start = await evalJs(c, `(function(){
    window.__playStart = performance.now();
    document.querySelector('#btnPlay').click();
    return {
      playText: document.querySelector('#btnPlay').textContent,
      hint: document.querySelector('#playHint').textContent,
      bpmInfo: document.querySelector('#bpmInfo').textContent,
    };
  })()`);
  let finished = false, end = 0, last = null;
  const maxWait = 70000;
  const t0 = Date.now();
  while (Date.now() - t0 < maxWait) {
    await sleep(100);
    last = await evalJs(c, `({
      playText: document.querySelector('#btnPlay').textContent,
      hint: document.querySelector('#playHint').textContent,
      speakCount: window.__speakLog.length,
      cancelCount: window.__cancelLog.length,
      closeCount: window.__ctxCloseLog.length,
    })`);
    if (last.playText.trim() === '▶ 播放' && last.hint.includes('点击播放')) {
      end = await evalJs(c, 'performance.now()');
      finished = true;
      break;
    }
  }
  if (!finished) throw new Error('playback did not end within ' + maxWait + 'ms: ' + JSON.stringify(last));
  const audio = await evalJs(c, `({ playStart: window.__playStart, closes: window.__ctxCloseLog, cancels: window.__cancelLog, speaks: window.__speakLog, errors: window.__errs })`);
  const durationMs = end - audio.playStart;
  const closeTs = audio.closes.length ? audio.closes[audio.closes.length - 1].t : null;
  return {
    startedAs: start.playText,
    bpmInfo: start.bpmInfo,
    expectedWords,
    durationMs: Math.round(durationMs),
    audioCloseMs: closeTs == null ? null : Math.round(closeTs - audio.playStart),
    speakCount: audio.speaks.length,
    cancelCount: audio.cancels.length,
    errors: audio.errors,
  };
}

(async () => {
  // ---------- 工作台页面 ----------
  let page = (await getJson('/json/list')).find(t => t.type === 'page' && t.url.startsWith(LOCAL));
  if (!page) page = await newTarget(LOCAL);
  const c = await CDP.connect(page.webSocketDebuggerUrl);
  await c.send('Page.enable');
  await instrument(c);
  await setViewport(c);
  await c.send('Page.navigate', { url: LOCAL });
  await sleep(2000);

  const count = await addWords(c, SAMPLE);
  log('wordsAdded', count);
  const bpmInfo = await evalJs(c, `document.querySelector('#bpmInfo').textContent`);
  log('bpmInfo', bpmInfo);

  // ---------- 缺陷 3：恢复模板默认同步 BGM 强度 ----------
  const resetCheck = await evalJs(c, `(function(){
    document.querySelector('[data-theme="ink-mono"]').click();
    document.querySelector('#advPanel').open = true;
    var r = document.querySelector('#rngBgm');
    r.value = '100'; r.dispatchEvent(new Event('input', { bubbles: true }));
    var before = { label: document.querySelector('#valBgm').textContent, slider: document.querySelector('#rngBgm').value, bgm: document.querySelector('#selBgm').value };
    document.querySelector('#btnResetTheme').click();
    var after = { label: document.querySelector('#valBgm').textContent, slider: document.querySelector('#rngBgm').value, bgm: document.querySelector('#selBgm').value };
    document.querySelector('[data-theme="bright-stage"]').click();
    return { theme: 'ink-mono', before: before, after: after, backToBright: { label: document.querySelector('#valBgm').textContent, bgm: document.querySelector('#selBgm').value } };
  })()`);
  log('resetThemeDefaults', resetCheck);

  // ---------- 缺陷 1：12 词全表完整播放（理论 64 拍 × 0.5s = 32s） ----------
  const runA = await measurePlayback(c, 12);
  const theoryA = 64 * 0.5 * 1000;
  runA.theoryMs = theoryA;
  runA.deltaMs = runA.durationMs - theoryA;
  log('playback12Words', runA);

  // ---------- 循环次数：3 词 × 2 遍 × 140 BPM（理论 24 拍 × 0.42857s） ----------
  await clearWords(c);
  await addWords(c, 'cat 猫\ndog 狗\nsun 太阳');
  await setSelect(c, '#selSpeed', 140);
  await setSelect(c, '#selLoop', 2);
  const loopInfo = await evalJs(c, `document.querySelector('#bpmInfo').textContent`);
  log('loopBpmInfo', loopInfo);
  const runB = await measurePlayback(c, 3);
  const theoryB = 24 * (60 / 140) * 1000;
  runB.theoryMs = Math.round(theoryB);
  runB.deltaMs = runB.durationMs - Math.round(theoryB);
  log('playbackLoop2', runB);

  // ---------- 缺陷 2：停止后无残留朗读 ----------
  const stopCheck = await evalJs(c, `(function(){
    window.__stopMark = window.__speakLog.length;
    document.querySelector('#btnPlay').click();
    return { playText: document.querySelector('#btnPlay').textContent };
  })()`);
  await sleep(2500);
  const atStop = await evalJs(c, `(function(){
    var speak = window.__speakLog.length, cancel = window.__cancelLog.length;
    document.querySelector('#btnStop').click();
    return { speakBeforeStop: speak, cancelBeforeStop: cancel, cancelAfterStop: window.__cancelLog.length, hint: document.querySelector('#playHint').textContent };
  })()`);
  await sleep(2500);
  const afterStop = await evalJs(c, `({
    speakCount: window.__speakLog.length,
    cancelCount: window.__cancelLog.length,
    playText: document.querySelector('#btnPlay').textContent,
    hint: document.querySelector('#playHint').textContent,
  })`);
  log('stopCleanup', { ...stopCheck, atStop, afterStop, residualSpeaks: afterStop.speakCount - atStop.speakBeforeStop });

  // ---------- 缺陷 2：暂停后无残留朗读，恢复继续 ----------
  await evalJs(c, `document.querySelector('#btnPlay').click()`);
  await sleep(2500);
  const pauseMark = await evalJs(c, `(function(){
    window.__pauseSpeak = window.__speakLog.length;
    document.querySelector('#btnPause').click();
    return { pausedHint: document.querySelector('#playHint').textContent, speakAtPause: window.__pauseSpeak, cancelAtPause: window.__cancelLog.length };
  })()`);
  await sleep(2500);
  const afterPause = await evalJs(c, `({
    speakCount: window.__speakLog.length,
    hint: document.querySelector('#playHint').textContent,
    pauseText: document.querySelector('#btnPause').textContent,
  })`);
  const resumed = await evalJs(c, `(function(){
    document.querySelector('#btnPause').click();
    return { hint: document.querySelector('#playHint').textContent, pauseText: document.querySelector('#btnPause').textContent };
  })()`);
  await sleep(1500);
  const afterResume = await evalJs(c, `({ speakCount: window.__speakLog.length, hint: document.querySelector('#playHint').textContent })`);
  await evalJs(c, `document.querySelector('#btnStop').click()`);
  log('pauseCleanup', { ...pauseMark, afterPause, residualSpeaksDuringPause: afterPause.speakCount - pauseMark.speakAtPause, resumed, afterResume, resumedSpeaks: afterResume.speakCount - afterPause.speakCount });

  // ---------- 导出单文件：生成并实测完整播放 ----------
  const html = await evalJs(c, `(async () => {
    const { buildStandaloneHtml } = await import('/src/export/exporter.js');
    const rows = [...document.querySelectorAll('#wordList li')].map(li => ({
      word: li.querySelector('.w-word').textContent,
      meaning: li.querySelector('.w-meaning').textContent,
    }));
    const set = v => document.querySelector(v).value;
    return buildStandaloneHtml({
      words: rows,
      title: 'W-001r 修复轮导出',
      subtitle: '完整播放验收',
      themeId: document.querySelector('.theme-btn.active').dataset.theme,
      themeParams: {
        borderShape: set('#selBorderShape'), lineStyle: set('#selLineStyle'),
        lineWidth: Number(set('#rngLineWidth')), background: set('#selBackground'),
        effects: Number(set('#rngEffects')),
      },
      bgmId: set('#selBgm'), bgmVolume: Number(set('#rngBgm')),
      leadVoice: set('#selLeadVoice'), followVoice: set('#selFollowVoice'),
      bpm: Number(set('#selSpeed')), loopCount: Number(set('#selLoop')),
      credit: document.querySelector('#inCredit').value,
    });
  })()`);
  const exportPath = path.join(TEMP, 'W-001r-fix-exported.html');
  fs.writeFileSync(exportPath, html, 'utf8');
  log('exportBytes', html.length);
  log('exportContainsBeatTimeline', /beatTimeline/.test(html) && /tl\.totalBeats/.test(html));

  const expTarget = await newTarget('file:///' + exportPath.replace(/\\/g, '/'));
  const e = await CDP.connect(expTarget.webSocketDebuggerUrl);
  await e.send('Page.enable');
  await instrument(e);
  await setViewport(e);
  await e.send('Page.reload');
  await sleep(1200);
  const expRun = await evalJs(e, `(function(){
    window.__playStart = performance.now();
    document.querySelector('#cv').click();
    return { hint: document.querySelector('#hint').textContent };
  })()`);
  let expLast = null, expFinished = false;
  const expT0 = Date.now();
  while (Date.now() - expT0 < 30000) {
    await sleep(100);
    expLast = await evalJs(e, `({ hint: document.querySelector('#hint').textContent, speakCount: window.__speakLog.length })`);
    if (expLast.hint.includes('点击播放')) { expFinished = true; break; }
  }
  const expEnd = await evalJs(e, 'performance.now()');
  const expAudio = await evalJs(e, `({ playStart: window.__playStart, closes: window.__ctxCloseLog, errors: window.__errs })`);
  const expDuration = expFinished ? Math.round(expEnd - expAudio.playStart) : null;
  log('exportPlayback', {
    startedAs: expRun.hint,
    finished: expFinished,
    expectedMs: Math.round(theoryB),
    durationMs: expDuration,
    deltaMs: expDuration == null ? null : expDuration - Math.round(theoryB),
    audioCloseMs: expAudio.closes.length ? Math.round(expAudio.closes[expAudio.closes.length - 1].t - expAudio.playStart) : null,
    speakCount: expLast && expLast.speakCount,
    errors: expAudio.errors,
  });

  const pathJson = path.join(TEMP, 'W-001r-fix-report.json');
  fs.writeFileSync(pathJson, JSON.stringify(report, null, 2));
  console.log('report: ' + pathJson);
  console.log('VERIFY-W001R-FIX-DONE');
  process.exit(0);
})().catch(e => { console.error('VERIFY-W001R-FIX-FAILED', e); process.exit(1); });
