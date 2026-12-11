// M4 验收截图：启动 Vite dev server + Playwright，采集 8 张 1920×1080 定帧与并排对照图。
// 用法：node tools/shoot.mjs [--theme bright-stage]
// 输出：docs/reviews/shots/*.png
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'docs/reviews/shots');
const REF_WORKBENCH = path.join(root, 'docs/reviews/W-003-P2-verify-reference-workbench.png');

const WORDS = [
  { text: 'cat', meaning: '猫', type: 'word' },
  { text: 'dog', meaning: '狗', type: 'word' },
  { text: 'sun', meaning: '太阳', type: 'word' },
  { text: 'book', meaning: '书', type: 'word' },
  { text: 'fish', meaning: '鱼', type: 'word' },
  { text: 'bird', meaning: '鸟', type: 'word' },
  { text: 'apple', meaning: '苹果', type: 'word' },
  { text: 'milk', meaning: '牛奶', type: 'word' },
];
// 双音节 apple（cells=[1,0]）：领读第 1 音节亮红卡，跟读第 2 音节亮蓝卡，用于区分领/跟状态。
const APPLE_FIRST = [{ text: 'apple', meaning: '苹果', type: 'word', syllables: 2 }, ...WORDS.filter(w => w.text !== 'apple')];

function dataUrlToBuffer(dataUrl) {
  return Buffer.from(String(dataUrl).replace(/^data:image\/png;base64,/, ''), 'base64');
}

/** 在浏览器里按比例裁剪参考图（参考 workbench 预览区），返回 PNG buffer。 */
async function cropByRatio(page, buf, ratios) {
  const data = `data:image/png;base64,${buf.toString('base64')}`;
  const out = await page.evaluate(async ({ data, ratios }) => {
    const img = new Image();
    img.src = data;
    await img.decode();
    const sx = Math.round(img.naturalWidth * ratios.x);
    const sy = Math.round(img.naturalHeight * ratios.y);
    const sw = Math.round(img.naturalWidth * ratios.w);
    const sh = Math.round(img.naturalHeight * ratios.h);
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    return c.toDataURL('image/png');
  }, { data, ratios });
  return dataUrlToBuffer(out);
}

async function launchBrowser() {
  try {
    return await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  } catch (e) {
    console.log('bundled Chromium unavailable, falling back to system Chrome:', e.message.split('\n')[0]);
    return chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  }
}

async function snapshot(page, opts) {
  const dataUrl = await page.evaluate(o => window.__wbDebug.snapshot(o), opts);
  return dataUrlToBuffer(dataUrl);
}

async function makeCompare(page, refBuf, curBuf, title, labels) {  const ref = `data:image/png;base64,${refBuf.toString('base64')}`;
  const cur = `data:image/png;base64,${curBuf.toString('base64')}`;
  const boxes = labels.map(l => `<div class="box" style="left:${l.x}%;top:${l.y}%;width:${l.w}%;height:${l.h}%"><span>${l.name}</span></div>`).join('');
  await page.setViewportSize({ width: 1920, height: 700 });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;background:#0b0d18;font-family:'Segoe UI','Microsoft YaHei',sans-serif;color:#e8ecff}
    h1{font-size:20px;font-weight:600;margin:14px 0 10px;text-align:center;letter-spacing:.06em}
    .row{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:0 16px}
    .col{position:relative}
    .col h2{font-size:14px;font-weight:600;margin:0 0 6px;color:#a9b4dd}
    .frame{position:relative;width:100%;aspect-ratio:16/9;background:#000;overflow:hidden}
    .frame img{width:100%;height:100%;display:block;object-fit:contain}
    .box{position:absolute;border:2px solid rgba(79,134,247,.9);background:rgba(79,134,247,.08)}
    .box span{position:absolute;left:0;top:-21px;font-size:12px;line-height:18px;padding:0 6px;background:#4F86F7;color:#fff;white-space:nowrap}
  </style></head><body><h1>${title}</h1><div class="row">
    <div class="col"><h2>参考帧（原站截帧，仅内部对照，不作为素材）</h2><div class="frame"><img src="${ref}"></div></div>
    <div class="col"><h2>当前实现（W-003r）</h2><div class="frame"><img src="${cur}">${boxes}</div></div>
  </div></body></html>`);
  await page.waitForTimeout(150);
  return page.screenshot({ fullPage: true });
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const server = await createServer({ root, server: { port: 0, strictPort: false }, logLevel: 'error' });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  console.log('vite:', url);

  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()} @ ${m.location()?.url || '?'}`); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText || '')));

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__wbDebug && window.__wbDebug.stageReady, null, { timeout: 30000 });
  await page.evaluate(() => window.__wbDebug.stageReady);
  await page.evaluate(words => window.__wbDebug.setEntries(words), WORDS);
  await page.waitForTimeout(500);
  const voiceInfo = await page.evaluate(() => ({
    leadOptions: document.querySelectorAll('#selLeadVoice option').length,
    followOptions: document.querySelectorAll('#selFollowVoice option').length,
    lead: document.querySelector('#selLeadVoice').value,
    follow: document.querySelector('#selFollowVoice').value,
    leadHint: document.querySelector('#leadVoiceHint').textContent,
    followHint: document.querySelector('#followVoiceHint').textContent,
  }));
  console.log('voice selection:', JSON.stringify(voiceInfo));

  // 1. 工作台
  await page.screenshot({ path: path.join(OUT, '01-workbench.png') });
  console.log('shot 01-workbench');

  const base = { themeId: 'bright-stage', words: WORDS, time: 100000, beatPhase: 0.35 };
  const shots = [
    ['02-fullscreen-idle', { ...base, layout: 'quad', endPage: null,
      frame: { currentIndex: -1, currentCell: -1, currentSyllableIndex: null, currentRole: null, entryCells: [], phase: null, entryStartAt: 0 } }],
    ['03-countdown', { ...base, layout: 'quad', endPage: null, words: APPLE_FIRST,
      frame: { currentIndex: 0, currentCell: -1, currentSyllableIndex: -1, currentRole: null, entryCells: [1, 0], phase: 'countdown', countdown: 2, entryStartAt: 0 } }],
    ['04-lead', { ...base, layout: 'quad', endPage: null, words: APPLE_FIRST,
      frame: { currentIndex: 0, currentCell: 1, currentSyllableIndex: 0, currentRole: 'male', entryCells: [1, 0], phase: 'lead', entryStartAt: 0 } }],
    ['05-follow', { ...base, layout: 'quad', endPage: null, words: APPLE_FIRST,
      frame: { currentIndex: 0, currentCell: 0, currentSyllableIndex: 1, currentRole: 'female', entryCells: [1, 0], phase: 'follow', entryStartAt: 0 } }],
    ['06-end', { ...base, layout: 'quad', endPage: { at: 0, count: 8 },
      frame: { currentIndex: -1, currentCell: -1, currentSyllableIndex: null, currentRole: null, entryCells: [], phase: null, entryStartAt: 0 } }],
    ['07-double', { ...base, layout: 'double', rows: 2, cols: 1, endPage: null,
      words: [{ text: 'good morning', meaning: '早上好', type: 'phrase' }, { text: 'good night', meaning: '晚安', type: 'phrase' }],
      frame: { currentIndex: 0, currentCell: 0, currentSyllableIndex: 0, currentRole: 'male', entryCells: [0, 1], phase: 'lead', entryStartAt: 0 } }],
    ['08-single', { ...base, layout: 'single', endPage: null,
      words: [{ text: 'I like apples.', meaning: '我喜欢苹果。', type: 'sentence', phonetic: '' }],
      frame: { currentIndex: 0, currentCell: 0, currentSyllableIndex: 0, currentRole: 'male', entryCells: [0], phase: 'lead', entryStartAt: 0 } }],
    ['10-theme-neon', { ...base, themeId: 'neon-night', layout: 'quad', endPage: null,
      frame: { currentIndex: -1, currentCell: -1, currentSyllableIndex: null, currentRole: null, entryCells: [], phase: null, entryStartAt: 0 } }],
    ['11-theme-starry', { ...base, themeId: 'starry-mono', layout: 'quad', endPage: null,
      frame: { currentIndex: -1, currentCell: -1, currentSyllableIndex: null, currentRole: null, entryCells: [], phase: null, entryStartAt: 0 } }],
    ['12-params-custom', { ...base, themeId: 'bright-stage', layout: 'quad', endPage: null,
      params: { borderShape: 'capsule', lineStyle: 'dotted', lineWidth: 14, background: 'grid', effects: 100 },
      frame: { currentIndex: -1, currentCell: -1, currentSyllableIndex: null, currentRole: null, entryCells: [], phase: null, entryStartAt: 0 } }],
  ];

  const buffers = {};
  for (const [name, opts] of shots) {
    buffers[name] = await snapshot(page, opts);
    await writeFile(path.join(OUT, name + '.png'), buffers[name]);
    console.log('shot', name);
  }

  // 并排对照：参考预览（原站标题页，仅内部对照） vs 当前四宫格
  // 仓库内唯一可用的播放画面参考帧是空状态（0/0），故取参考工作台的预览区作为舞台/词条/控件对照。
  const refWb = await readFile(REF_WORKBENCH);
  const refPreview = await cropByRatio(page, refWb, { x: 0.295, y: 0.155, w: 0.395, h: 0.49 });
  const cmp1 = await makeCompare(page, refPreview, buffers['02-fullscreen-idle'], '播放画面 · 参考预览（原站标题页） vs 当前四宫格（区块标注）', [
    { name: '顶部词条 90% 宽', x: 5, y: 1.8, w: 90, h: 6 },
    { name: '中文提示（舞台上方）', x: 30, y: 9.5, w: 40, h: 6 },
    { name: '卡片区（2×2）', x: 5, y: 18.5, w: 90, h: 76.5 },
    { name: '进度 / 控制', x: 5, y: 93, w: 90, h: 6 },
  ]);
  await writeFile(path.join(OUT, 'compare-reference-demo-vs-current.png'), cmp1);
  console.log('compare demo');

  // 并排对照：参考工作台 vs 当前工作台
  await page.setViewportSize({ width: 1920, height: 1080 });
  const wbCur = await readFile(path.join(OUT, '01-workbench.png'));
  const cmp2 = await makeCompare(page, refWb, wbCur, '工作台 · 参考 vs 当前（区块标注）', [
    { name: '① 单词录入', x: 1, y: 6, w: 27, h: 90 },
    { name: '② 预览', x: 29, y: 6, w: 44, h: 62 },
    { name: '③ 主体模板 / 参数', x: 29, y: 69, w: 44, h: 27 },
    { name: '④ 参数与操作', x: 74, y: 6, w: 25, h: 90 },
  ]);
  await writeFile(path.join(OUT, 'compare-reference-workbench-vs-current.png'), cmp2);
  console.log('compare workbench');

  // 导出单文件离线验证：新开工作台 → 设置词表 → 导出 → file:// 打开 → 截取播放画面
  // （对照图步骤会替换当前页 DOM，故单独开页）
  const exportPage = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  exportPage.on('console', m => { if (m.type() === 'error') errors.push('export-app console: ' + m.text()); });
  exportPage.on('pageerror', e => errors.push('export-app pageerror: ' + e.message));
  await exportPage.goto(url, { waitUntil: 'networkidle' });
  await exportPage.waitForFunction(() => window.__wbDebug && window.__wbDebug.stageReady, null, { timeout: 30000 });
  await exportPage.evaluate(w => window.__wbDebug.setEntries(w), WORDS);
  await exportPage.waitForTimeout(400);
  const [download] = await Promise.all([
    exportPage.waitForEvent('download'),
    exportPage.click('#btnExport'),
  ]);
  const exportPath = path.join(root, '.cache/shoot-export.html');
  await mkdir(path.dirname(exportPath), { recursive: true });
  await download.saveAs(exportPath);
  await exportPage.close();
  const offlineBrowser = await launchBrowser();
  const offline = await offlineBrowser.newPage({ viewport: { width: 1920, height: 1080 } });
  offline.on('console', m => { if (m.type() === 'error') errors.push('export console: ' + m.text()); });
  offline.on('pageerror', e => errors.push('export pageerror: ' + e.message));
  await offline.goto('file:///' + exportPath.replace(/\\/g, '/'), { waitUntil: 'domcontentloaded', timeout: 60000 });
  await offline.waitForTimeout(2500);
  await offline.screenshot({ path: path.join(OUT, '09-export-offline.png') });
  await offlineBrowser.close();
  console.log('shot 09-export-offline');

  await browser.close();
  await server.close();

  if (errors.length) {
    console.error('\nConsole/network errors:');
    errors.forEach(e => console.error(' -', e));
    process.exit(1);
  }
  console.log('\nshoot: 8 shots + 2 comparisons, zero console errors');
}

main().catch(err => { console.error(err); process.exit(1); });
