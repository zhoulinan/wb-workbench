// 生成舞台背景板：node tools/stage-render/render.mjs [--probe] [theme...]
// 输出 src/assets/stage/stage-*.webp（底板 + 光效层），PNG 预览写入 tools/stage-render/.cache/。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT_DIR = path.join(ROOT, 'src/assets/stage');
const CACHE_DIR = path.join(HERE, '.cache');
const FILE = {
  'bright-stage': 'stage-bright',
  'neon-night': 'stage-neon',
  'starry-mono': 'stage-starry',
};

const args = process.argv.slice(2);
const probeOnly = args.includes('--probe');
const wanted = args.filter(a => !a.startsWith('--'));
const themes = wanted.length ? wanted : Object.keys(FILE);

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(CACHE_DIR, { recursive: true });

const server = await startServer();
// 优先使用 Playwright 自带 Chromium；未下载完成时回退到本机 Chrome（同样可跑 WebGL）。
const bundled = chromium.executablePath();
const launchOpts = {
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
};
if (!fs.existsSync(bundled)) launchOpts.channel = 'chrome';
const browser = await chromium.launch(launchOpts);
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('console', msg => {
  if (msg.type() === 'error') console.error('[page error]', msg.text());
});
page.on('pageerror', err => console.error('[pageerror]', err.message));
await page.goto(server.url + '/tools/stage-render/scene.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__stageReady, null, { timeout: 120000 });
await page.evaluate(() => window.__stageReady);

if (probeOnly) {
  const info = await page.evaluate(() => window.StageRender.probe());
  console.log(JSON.stringify(info, null, 2));
  await browser.close();
  await server.close();
  process.exit(0);
}

function writeDataUrl(file, dataUrl) {
  const m = /^data:image\/(\w+);base64,(.*)$/.exec(dataUrl || '');
  if (!m) throw new Error('bad data url for ' + file);
  const buf = Buffer.from(m[2], 'base64');
  fs.writeFileSync(file, buf);
  return buf.length;
}

for (const themeId of themes) {
  if (!FILE[themeId]) { console.error('unknown theme: ' + themeId); continue; }
  const t0 = Date.now();
  const res = await page.evaluate(id => window.StageRender.render(id), themeId);
  const baseFile = path.join(OUT_DIR, FILE[themeId] + '.webp');
  const fxFile = path.join(OUT_DIR, FILE[themeId] + '-fx.webp');
  const baseSize = writeDataUrl(baseFile, res.base);
  const fxSize = writeDataUrl(fxFile, res.fx);
  await page.evaluate(() => null);
  // 供人工查看的 PNG 预览（不入库）
  await page.evaluate(id => window.StageRender.screenshot(id), themeId);
  await page.screenshot({ path: path.join(CACHE_DIR, 'preview-' + FILE[themeId] + '.png') });
  console.log(`${themeId}: base=${(baseSize / 1024).toFixed(1)}KB fx=${(fxSize / 1024).toFixed(1)}KB ${(Date.now() - t0)}ms`);
}

await browser.close();
await server.close();
