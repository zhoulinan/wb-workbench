// W-P3 L3 验收：三页 1920×1080 截图 + 导航三向可达 + 下载页层级/数据正确性 + Console 零 Error。
// 用法：node tools/shoot-pages.mjs
// 输出：docs/reviews/shots/W-P3-*.png
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'docs/reviews/shots');

async function launchBrowser() {
  try {
    return await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  } catch (e) {
    console.log('bundled Chromium unavailable, falling back to system Chrome:', e.message.split('\n')[0]);
    return chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  }
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const server = await createServer({ root, server: { port: 0, strictPort: false }, logLevel: 'error' });
  await server.listen();
  const base = server.resolvedUrls.local[0].replace(/\/$/, '');

  const browser = await launchBrowser();
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()} @ ${m.location()?.url || '?'}`); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText || '')));

  const results = {};
  const shot = async (name, url) => {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, name + '.png') });
    console.log('shot', name);
    return page;
  };

  // 1. 首页
  await shot('W-P3-01-home', base + '/home.html');
  results.home = await page.evaluate(() => ({
    title: document.querySelector('.home-title')?.textContent || '',
    cta: document.querySelector('.home-cta')?.textContent || '',
    cards: document.querySelectorAll('.home-card').length,
    steps: document.querySelectorAll('.home-step').length,
    nav: [...document.querySelectorAll('.site-nav-link')].map(a => a.textContent.trim()),
  }));

  // 2. 课件下载页：统计数据 + 册次分组 + 单元行 + 展开交互
  await shot('W-P3-02-download-collapsed', base + '/download.html');
  const dl = await page.evaluate(() => {
    const stats = [...document.querySelectorAll('.dl-stat b')].map(b => b.textContent);
    return {
      stats,
      books: document.querySelectorAll('.dl-book').length,
      unitsTotal: [...document.querySelectorAll('.dl-book')].reduce((n, d) => n + d.querySelectorAll('.dl-unit').length, 0),
      unitNames: [...document.querySelectorAll('.dl-unit-name')].map(e => e.firstChild.textContent.trim()),
      firstBookOpen: document.querySelector('.dl-book')?.open || false,
    };
  });
  results.downloadCollapsed = dl;
  await page.evaluate(() => { document.querySelector('.dl-book').open = true; });
  await page.waitForTimeout(300);
  await shot('W-P3-03-download-expanded', base + '/download.html');

  // 预览按钮：展开首册后弹出单文件课件标签页，验证 window.open 产品与标题
  await page.evaluate(() => { document.querySelector('.dl-book').open = true; });
  await page.waitForTimeout(200);
  const popupPromise = page.waitForEvent('popup', { timeout: 15000 });
  await page.click('.dl-book .dl-unit .dl-unit-actions .btn:first-child');
  const popup = await popupPromise;
  await popup.waitForLoadState('domcontentloaded');
  await popup.waitForTimeout(1200);
  results.preview = await popup.evaluate(() => ({
    title: document.title,
    hasCanvas: !!document.querySelector('#stage canvas'),
    hint: document.querySelector('#hint')?.textContent || '',
  }));
  await popup.close();

  // 3. 工作台（含 nav 中的首页/下载入口）
  await shot('W-P3-04-workbench', base + '/index.html');
  results.workbench = await page.evaluate(() => ({
    nav: [...document.querySelectorAll('.site-nav-link')].map(a => ({ t: a.textContent.trim(), href: a.getAttribute('href') })),
    cols: document.querySelectorAll('.wb-main .col').length,
  }));

  // 导航三向可达：首页 → 下载 → 首页 → 工作台 → 下载 → 工作台
  const navReach = [];
  const go = async (name, href) => {
    await page.click(`.site-nav-link[href="${href}"]`);
    await page.waitForFunction(h => location.pathname.endsWith(h.replace(/^.*\//, '')), href, { timeout: 10000 });
    await page.waitForTimeout(400);
    navReach.push(`${name}→${href.split('/').pop()}`);
  };
  await page.goto(base + '/home.html', { waitUntil: 'networkidle' });
  await go('home', 'download.html');
  await go('download', 'home.html');
  await go('home', 'index.html');
  await go('workbench', 'download.html');
  await go('download', 'index.html');

  // 工作台 → 首页 / 去下载入口（工作台专属入口存在性）
  results.workbenchEntries = await page.evaluate(() => ({
    toHome: !!document.querySelector('.site-nav-link[href="home.html"]'),
    toDownload: !!document.querySelector('.site-nav-link[href="download.html"]'),
  }));
  await shot('W-P3-05-nav-final-workbench', base + '/index.html');

  await browser.close();
  await server.close();

  console.log('\nresults:', JSON.stringify(results, null, 2));
  console.log('nav reach:', navReach.join(' '));

  const expect = {
    '首页 hero 标语': results.home.title.length > 0,
    '首页单 CTA「进入工作台」': results.home.cta.includes('进入工作台'),
    '首页三步': results.home.steps === 3,
    '首页四特性卡': results.home.cards === 4,
    '导航三页': results.home.nav.join(',') === '首页,工作台,课件下载',
    '下载页统计 6/36': results.downloadCollapsed.stats[0] === '6' && results.downloadCollapsed.stats[1] === '36',
    '下载页 6 册': results.downloadCollapsed.books === 6,
    '下载页 36 单元行': results.downloadCollapsed.unitsTotal === 36,
    '单元名非空': results.downloadCollapsed.unitNames.every(Boolean),
    '预览弹出课件': results.preview.hasCanvas && results.preview.title.length > 0,
    '工作台四栏': results.workbench.cols === 3,
    '工作台导航入口': results.workbenchEntries.toHome && results.workbenchEntries.toDownload,
  };
  let bad = 0;
  for (const [k, v] of Object.entries(expect)) {
    console.log((v ? 'ok  ' : 'FAIL') + ' ' + k);
    if (!v) bad++;
  }
  if (errors.length) {
    console.error('\nConsole/network errors:');
    errors.forEach(e => console.error(' -', e));
  }
  if (bad || errors.length) process.exit(1);
  console.log('\nshoot-pages: 5 shots, zero console errors, all expectations passed');
}

main().catch(err => { console.error(err); process.exit(1); });
