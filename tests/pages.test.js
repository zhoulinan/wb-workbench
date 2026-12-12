// W-P3 页面数据测试（node 环境）：下载页 36 单元与 pep.json 一致、单元名非空、册次分组两级。
// 数据源：public/data/vocab_banks/人教版PEP（小学）/pep.json（只读）。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { listBooks, statsOf, bookShort } from '../src/site/bank.js';
import { renderNav } from '../src/site/nav.js';

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; }
  else { failed++; console.error('  x FAIL: ' + msg); }
}
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bank = JSON.parse(readFileSync(path.join(root, 'public/data/vocab_banks/人教版PEP（小学）/pep.json'), 'utf8'));

console.log('[download page data]');
{
  const books = listBooks(bank);
  // 册次：6 册，顺序 三年级上册 → 五年级下册，简称齐全
  eq(books.length, 6, '册次数 = 6');
  eq(books.map(b => b.short).join(','), '三上,三下,四上,四下,五上,五下', '册次顺序与简称（三上/三下/四上/四下/五上/五下）');
  eq(books.map(b => b.book).join(','),
    '三年级上册,三年级下册,四年级上册,四年级下册,五年级上册,五年级下册',
    '册次全称与词库一致');
  ok(books.every(b => ['三年级', '四年级', '五年级'].includes(b.grade)), '册次均属于三四五年级（不做多版本）');
  ok(books.every(b => Array.isArray(b.units) && b.units.length === 6), '每册 6 个单元');
  // 两级层级：册次 → 单元，无更深嵌套
  ok(books.every(b => b.units.every(u => typeof u.name === 'string' && Array.isArray(u.words))), '层级为 册次→单元 两级');

  // 单元：36 个，名称与 pep.json 一致且非空（跨册允许同名，如三上/三下均有 Unit 6 How many?）
  const units = books.flatMap(b => b.units);
  eq(units.length, 36, '单元总数 = 36（6 册 × 6 单元）');
  ok(units.every(u => u.name.trim().length > 0), '单元名全部非空');
  ok(books.every(b => new Set(b.units.map(u => u.name)).size === b.units.length), '册内单元名唯一（跨册同名以源数据为准）');
  // 与源数据逐单元核对（名称 + 词数）
  const srcUnits = [];
  for (const gd of Object.values(bank.grades)) for (const bd of Object.values(gd.books)) srcUnits.push(...bd.units);
  eq(units.length, srcUnits.length, '单元数与 pep.json 实数据一致');
  ok(units.every((u, i) => u.name === srcUnits[i].name && u.words.length === srcUnits[i].words.length),
    '单元名与词表条数与 pep.json 逐单元一致');

  // 页头统计
  const stats = statsOf(bank);
  eq(stats.books, 6, '统计：册次 6');
  eq(stats.units, 36, '统计：单元 36');
  ok(stats.words > 0, `统计：词表 ${stats.words} 条（>0）`);
}

console.log('[book label]');
{
  eq(bookShort('三年级上册'), '三上', '简称映射：三年级上册 → 三上');
  eq(bookShort('不存在'), '不存在', '未知册次原样返回');
}

console.log('[nav]');
{
  for (const active of ['home', 'workbench', 'download']) {
    const html = renderNav(active);
    ok(html.includes(`href="home.html"`), `导航含首页链接（active=${active}）`);
    ok(html.includes(`href="index.html"`), `导航含工作台链接（active=${active}）`);
    ok(html.includes(`href="download.html"`), `导航含课件下载链接（active=${active}）`);
    ok(html.includes(`class="site-nav-link active"`), `active 页有 active 态（active=${active}）`);
    ok((html.match(/site-nav-link/g) || []).length === 3, `导航条恰 3 个链接（active=${active}）`);
  }
  ok(!renderNav('home').match(/会员|注册|登录/), '导航无会员/注册/登录项（硬约束）');
}

console.log(`\npages.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
