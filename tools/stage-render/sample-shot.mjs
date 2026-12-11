// 生成样张门禁截图：node tools/stage-render/sample-shot.mjs
// 产出 docs/reviews/W-003r-sample-frame.png（1920×1080，四卡 + 词 + 背景板）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(ROOT, 'docs/reviews');
fs.mkdirSync(OUT, { recursive: true });

const server = await startServer();
const bundled = chromium.executablePath();
const opts = { headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
if (!fs.existsSync(bundled)) opts.channel = 'chrome';
const browser = await chromium.launch(opts);
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.error('[pageerror]', e.message));
page.on('console', m => { if (m.type() === 'error') console.error('[console]', m.text()); });

const theme = process.env.SAMPLE_THEME || 'bright';
const layout = process.env.SAMPLE_LAYOUT || 'quad';
await page.goto(`${server.url}/tools/stage-render/sample.html?theme=${theme}&layout=${layout}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__sampleReady || window.__sampleError, null, { timeout: 60000 });
const err = await page.evaluate(() => window.__sampleError);
if (err) throw new Error(err);
const file = path.join(OUT, 'W-003r-sample-frame.png');
await page.screenshot({ path: file });
console.log('sample frame ->', path.relative(ROOT, file));
await browser.close();
await server.close();
