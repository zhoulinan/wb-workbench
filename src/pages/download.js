// 课件下载页：页头统计 + 按册次分组（两级：册次 → 单元）。
// 数据只读引用 public/data/vocab_banks/人教版PEP（小学）/pep.json；不做登录/会员。
// 预览复用导出能力：buildStandaloneHtml 生成该单元的单文件离线课件，新标签页打开。
import { renderNav } from '../site/nav.js';
import { listBooks, statsOf } from '../site/bank.js';
import { buildStandaloneHtml } from '../export/exporter.js';

const BANK_URL = './data/vocab_banks/人教版PEP（小学）/pep.json';

function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/** 生成某单元的单文件离线课件 HTML（复用导出拼装，不新造播放链路）。 */
export function buildUnitPreview(unit) {
  const words = (unit.words || []).map(w => ({
    text: w.word, phonetic: w.phonetic || '', meaning: w.meaning || '',
    type: 'word', syllables: w.syllables,
  }));
  return buildStandaloneHtml({
    words,
    title: `${unit.name} · 单词节拍闪读`,
    subtitle: 'PEP 小学词库单元',
    themeId: 'bright-stage',
    credit: '数据源：人教版 PEP（小学）',
  });
}

function renderBookGroup(book, unitIndex) {
  const units = book.units.map((u, i) => {
    const idx = unitIndex(book, i);
    return `
    <div class="dl-unit">
      <div class="dl-unit-name">${esc(u.name)} <span class="muted small">${u.words.length} 词</span></div>
      <div class="dl-unit-actions">
        <button class="btn small" data-preview="${idx}">预览</button>
        <a class="btn small" href="index.html">去工作台自制</a>
      </div>
    </div>`;
  }).join('');

  return `
  <details class="dl-book">
    <summary>
      <span class="dl-book-short">${esc(book.short)}</span>
      <span class="dl-book-name">${esc(book.book)}</span>
      <span class="muted small">${book.units.length} 单元</span>
    </summary>
    <div class="dl-units">${units}
    </div>
  </details>`;
}

let bank = null;

async function renderDownload() {
  const app = document.getElementById('app');
  app.innerHTML = `
<div class="wb-root page-download">
  <header class="wb-header">
    <div class="wb-logo">WB<span>·</span>Workbench</div>
    <div class="wb-tagline">课件下载 · 人教版 PEP 小学</div>
  </header>
  ${renderNav('download')}
  <main class="dl-main">
    <section class="dl-hero">
      <h1 class="dl-title">课件库</h1>
      <p class="muted">人教版 PEP 小学 · 三年级至五年级词库。点击单元「预览」可直接打开该单元的单文件离线课件。</p>
      <div class="dl-stats" id="dlStats"><span class="dl-stat"><b>…</b> 册次</span><span class="dl-stat"><b>…</b> 单元</span><span class="dl-stat"><b>…</b> 词表</span></div>
    </section>
    <div id="dlBody" class="dl-body"><div class="muted">正在加载词库…</div></div>
  </main>
</div>`;
}

function renderBank(bankData) {
  const stats = statsOf(bankData);
  const books = listBooks(bankData);
  const body = document.getElementById('dlBody');
  body.innerHTML = books.map((b, bi) => renderBookGroup(b, (book, i) => `${bi}:${i}`)).join('');
  document.getElementById('dlStats').innerHTML =
    `<span class="dl-stat"><b>${stats.books}</b> 册次</span>` +
    `<span class="dl-stat"><b>${stats.units}</b> 单元</span>` +
    `<span class="dl-stat"><b>${stats.words}</b> 词表</span>`;
  body.querySelectorAll('[data-preview]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [bi, ui] = btn.dataset.preview.split(':').map(Number);
      const unit = bank.grades[books[bi].grade]?.books[books[bi].book]?.units?.[ui];
      if (!unit) return;
      const html = buildUnitPreview(unit);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      window.open(URL.createObjectURL(blob), '_blank');
    });
  });
}

async function init() {
  await renderDownload();
  try {
    const res = await fetch(BANK_URL);
    bank = await res.json();
  } catch (e) {
    bank = null;
  }
  if (!bank?.grades) {
    document.getElementById('dlBody').innerHTML = '<div class="dl-error">词库加载失败，请检查 data/vocab_banks 目录。</div>';
    return;
  }
  renderBank(bank);
}

init();
