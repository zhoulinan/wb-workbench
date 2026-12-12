// 工作台主界面：①单词录入 ②课件预览 ③主体模板 ④参数与操作。
// P1.5：两行式条目行、跟读开关只控声音（拍数不变）、全屏实时设置、待机预览。
// P2 视觉层：模板缩略图（渲染预览）、状态栏样式与 A 方向外壳一致。
import {
  scheduleBeats, entryBeatPlan, detectType, effectiveEntrySyllables,
  BPM_OPTIONS, SPEED_LABELS, IMPORT_MAX_ENTRIES, COUNTDOWN_BEATS,
} from './beat/engine.js';
import { THEMES, getTheme } from './themes.js';
import { defaultThemeParams, normalizeThemeParams, defaultBgmForTheme, defaultBgmVolumeForTheme } from './theme-params.js';
import { BGM_TRACKS, getTrack } from './bgm.js';
import { listEnglishVoices, groupVoices, pickDefaultVoice } from './voice.js';
import { renderFrame } from './render/renderer.js';
import { LAYOUT_LABELS, effectiveLayout, isOverlongSentence } from './render/layout.js';
import { decodeImportBuffer, parseImportText, overlongHint } from './importer.js';
import { buildFontFaceCss } from './fonts.js';
import andikaRegularUrl from './assets/fonts/Andika-Regular.woff2?url';
import andikaRegularExtUrl from './assets/fonts/Andika-RegularExt.woff2?url';
import andikaBoldUrl from './assets/fonts/Andika-Bold.woff2?url';
import andikaBoldExtUrl from './assets/fonts/Andika-BoldExt.woff2?url';
import { Player } from './play/player.js';
import { buildStandaloneHtml } from './export/exporter.js';
import { loadStageImages, stageAssetsDataUrls } from './stage-assets.js';

const MAX_ENTRIES = IMPORT_MAX_ENTRIES;
const state = {
  entries: [],        // [{id, text, type, phonetic, meaning, syllables}]
  nextId: 1,
  title: '单词节拍闪读',
  subtitle: '跟着节拍大声读',
  themeId: THEMES[0].id,
  themeParams: defaultThemeParams(THEMES[0].id),
  bgmId: defaultBgmForTheme(THEMES[0].id),
  bgmVolume: defaultBgmVolumeForTheme(THEMES[0].id),
  leadVoice: '',
  followVoice: '',
  voices: [],
  bpm: 120,
  loopCount: 1,
  leadEnabled: true,
  followEnabled: true,
  muted: false,
  layout: 'auto',     // auto | quad | double | single
  gridRows: 2,        // double 版式行数（默认 2×1）
  gridCols: 1,        // double 版式列数
  credit: '技术支持 · WB-Workbench',
  bgImage: null,
  bgImageDataUrl: null,
  endPage: null,      // {at, count}
};

// Andika 字体：本地资源加载（构建时内联为 data URI，无外部请求）
document.head.appendChild(Object.assign(document.createElement('style'), {
  textContent: buildFontFaceCss({
    regular: andikaRegularUrl,
    regularExt: andikaRegularExtUrl,
    bold: andikaBoldUrl,
    boldExt: andikaBoldExtUrl,
  }),
}));

const $ = sel => document.querySelector(sel);
const app = $('#app');

app.innerHTML = `
<div class="wb-root">
  <header class="wb-header">
    <div class="wb-logo">WB<span>·</span>Workbench</div>
    <div class="wb-tagline">四宫格单词节拍闪读课件工作台</div>
    <div class="wb-header-actions">
      <button id="btnExport" class="btn primary">导出课件 HTML</button>
      <button id="btnMp4" class="btn" disabled title="规划中">导出 MP4</button>
    </div>
  </header>
  <nav class="site-nav" aria-label="页面导航">
    <a class="site-nav-link" href="home.html">首页</a>
    <a class="site-nav-link active" href="index.html" aria-current="page">工作台</a>
    <a class="site-nav-link" href="download.html">课件下载</a>
  </nav>
  <main class="wb-main">
    <!-- ① 单词录入 -->
    <section class="col col-left">
      <div class="col-head"><span class="col-num">①</span> 单词录入</div>
      <div class="tabs">
        <button class="tab active" data-tab="bank">按词库</button>
        <button class="tab" data-tab="custom">自定义</button>
        <button class="tab" data-tab="import">导入文件</button>
      </div>
      <div id="tabBank" class="tab-body">
        <div class="row">
          <select id="selGrade" class="sel"></select>
          <select id="selBook" class="sel"></select>
        </div>
        <div class="row">
          <select id="selUnit" class="sel"></select>
          <button id="btnAddUnit" class="btn small">加入词表</button>
        </div>
        <div id="unitPreview" class="unit-preview muted">选择单元后可预览</div>
      </div>
      <div id="tabCustom" class="tab-body hidden">
        <textarea id="customInput" class="ta" rows="6" placeholder="每行一条，支持：&#10;apple 苹果&#10;good morning 早上好（2+ 空格或 Tab 分隔）&#10;I like apples. 我喜欢苹果。"></textarea>
        <button id="btnParse" class="btn small">解析并加入</button>
        <div class="hint muted">类型自动识别：1 词=单词，2–4 词=短语，含 .?! 或 >4 词=句子</div>
      </div>
      <div id="tabImport" class="tab-body hidden">
        <input id="inImportFile" type="file" accept=".txt,.csv,text/plain,text/csv" class="in">
        <div class="hint muted">.txt / .csv，UTF-8 优先，自动识别 GBK；每行「英文」「英文<Tab>中文」「英文  中文」；CSV 可选列 text,meaning,type</div>
        <div id="importPreview" class="import-preview muted">选择文件后显示导入预览</div>
        <button id="btnImportConfirm" class="btn small" disabled>确认导入</button>
      </div>
      <div class="list-head">
        <span>当前条目（<span id="wordCount">0</span>/300）</span>
        <button id="btnClear" class="btn tiny danger">清空</button>
      </div>
      <ol id="wordList" class="word-list"></ol>
    </section>

    <!-- ② 课件预览 + ③ 主体模板 -->
    <section class="col col-center">
      <div class="col-head"><span class="col-num">②</span> 课件预览 <span id="previewThemeName" class="muted small"></span></div>
      <div class="canvas-wrap" id="canvasWrap">
        <canvas id="cv" width="1920" height="1080"></canvas>
        <div id="fsSettings">
          <button id="btnFsGear" class="fs-gear" title="实时设置">⚙</button>
          <div id="fsPanel" class="fs-panel hidden">
            <label class="fs-row">音乐强度 <b id="fsBgmVal">50</b>%
              <input id="fsBgm" class="rng" type="range" min="0" max="100" step="5" value="50">
            </label>
            <label class="fs-row">播放速度
              <select id="fsSpeed" class="sel">
                ${BPM_OPTIONS.map(b => `<option value="${b}" ${b === 120 ? 'selected' : ''}>${SPEED_LABELS[b]}（${b} BPM）</option>`).join('')}
              </select>
            </label>
            <label class="fs-row check"><input id="fsLead" type="checkbox" checked> 领读</label>
            <label class="fs-row check"><input id="fsFollow" type="checkbox" checked> 跟读</label>
            <label class="fs-row check"><input id="fsMute" type="checkbox"> 静音</label>
          </div>
        </div>
      </div>
      <div class="controls">
        <button id="btnPlay" class="btn primary">▶ 播放</button>
        <button id="btnPause" class="btn" disabled>⏸ 暂停</button>
        <button id="btnStop" class="btn">⏹ 停止</button>
        <button id="btnFull" class="btn">⛶ 全屏</button>
        <span id="bpmInfo" class="muted small"></span>
      </div>
      <div id="playHint" class="play-hint muted small">0 条 · 点击播放</div>
      <div class="tpl-block">
        <div class="col-head"><span class="col-num">③</span> 主体模板</div>
        <div class="theme-row" id="themeRow"></div>
        <details class="adv-panel" id="advPanel">
          <summary>高级参数微调 ▾</summary>
          <div class="adv-grid">
            <label class="field">边框形状
              <select id="selBorderShape" class="sel">
                <option value="rounded">圆角</option><option value="capsule">胶囊</option><option value="wave">波浪</option>
              </select>
            </label>
            <label class="field">线条样式
              <select id="selLineStyle" class="sel">
                <option value="solid">实线</option><option value="dashed">虚线</option><option value="dotted">点线</option>
              </select>
            </label>
            <label class="field">线条粗细 <b id="valLineWidth">6</b>px
              <input id="rngLineWidth" class="rng" type="range" min="4" max="16" step="1" value="6">
            </label>
            <label class="field">背景类型
              <select id="selBackground" class="sel">
                <option value="stage">舞台</option><option value="stars">星空</option><option value="grid">网格</option><option value="gradient">渐变</option>
              </select>
            </label>
            <label class="field">特效浓度 <b id="valEffects">55</b>%
              <input id="rngEffects" class="rng" type="range" min="0" max="100" step="5" value="55">
            </label>
            <button id="btnResetTheme" class="btn small">恢复该模板默认</button>
          </div>
        </details>
      </div>
      <div class="layout-row" id="layoutRow">
        <label class="field inline">版式
          <select id="selLayout" class="sel">
            <option value="auto">按类型推荐</option>
            <option value="quad">四宫格（2×2）</option>
            <option value="double">双排格</option>
            <option value="single">单格铺满</option>
          </select>
        </label>
        <label class="field inline" id="gridRowField">行数
          <select id="selGridRows" class="sel">
            ${[1, 2, 3].map(n => `<option value="${n}" ${n === 2 ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </label>
        <label class="field inline" id="gridColField">列数
          <select id="selGridCols" class="sel">
            ${[1, 2, 3, 4].map(n => `<option value="${n}" ${n === 1 ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </label>
        <span id="layoutInfo" class="muted small"></span>
      </div>
    </section>

    <!-- ④ 参数与操作 -->
    <section class="col col-right">
      <div class="col-head"><span class="col-num">④</span> 参数与操作</div>
      <label class="field">课件标题（≤24 字）
        <input id="inTitle" class="in" maxlength="24" value="${state.title}">
      </label>
      <label class="field">副标题
        <input id="inSubtitle" class="in" value="${state.subtitle}">
      </label>
      <label class="field">背景图片（可选，自动压暗）
        <input id="inBg" type="file" accept="image/*" class="in">
        <button id="btnBgClear" class="btn tiny" style="margin-top:6px">移除背景图</button>
      </label>
      <label class="field">播放速度
        <select id="selSpeed" class="sel">
          ${BPM_OPTIONS.map(b => `<option value="${b}" ${b === 120 ? 'selected' : ''}>${SPEED_LABELS[b]}（${b} BPM）</option>`).join('')}
        </select>
      </label>
      <label class="field">循环次数
        <select id="selLoop" class="sel">
          ${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === 1 ? 'selected' : ''}>${n} 遍</option>`).join('')}
        </select>
      </label>
      <label class="field">背景音乐
        <select id="selBgm" class="sel">
          ${BGM_TRACKS.map(t => `<option value="${t.id}">${t.name} · ${t.desc}</option>`).join('')}
        </select>
      </label>
      <label class="field">背景音乐强度 <b id="valBgm">50</b>%
        <input id="rngBgm" class="rng" type="range" min="0" max="100" step="5" value="50">
      </label>
      <label class="field">领读声音（男声）
        <select id="selLeadVoice" class="sel"></select>
        <span id="leadVoiceHint" class="hint muted small"></span>
      </label>
      <label class="field">跟读声音（女声）
        <select id="selFollowVoice" class="sel"></select>
        <span id="followVoiceHint" class="hint muted small"></span>
      </label>
      <label class="check"><input id="ckLead" type="checkbox" checked> 领读（男声节拍）</label>
      <label class="check"><input id="ckFollow" type="checkbox" checked> 跟读（女声节拍）</label>
      <label class="field">技术支持署名
        <input id="inCredit" class="in" value="${state.credit}">
      </label>
    </section>
  </main>
</div>
`;

// ---------- 左栏：词库 ----------
let bankData = null;
let unitPreviewEntries = [];

async function loadBank() {
  try {
    const res = await fetch('./data/vocab_banks/人教版PEP（小学）/pep.json');
    bankData = await res.json();
  } catch (e) {
    bankData = null;
  }
  const selGrade = $('#selGrade');
  selGrade.innerHTML = Object.keys(bankData?.grades || {}).map(g => `<option>${g}</option>`).join('');
  onGradeChange();
}

function onGradeChange() {
  const grade = $('#selGrade').value;
  const books = bankData?.grades?.[grade]?.books || {};
  $('#selBook').innerHTML = Object.keys(books).map(b => `<option>${b}</option>`).join('');
  onBookChange();
}
function onBookChange() {
  const grade = $('#selGrade').value;
  const book = $('#selBook').value;
  const units = bankData?.grades?.[grade]?.books?.[book]?.units || [];
  $('#selUnit').innerHTML = units.map((u, i) => `<option value="${i}">${u.name}${u.words.length ? '' : '（暂无词表）'}</option>`).join('');
  onUnitChange();
}
function onUnitChange() {
  const grade = $('#selGrade').value, book = $('#selBook').value;
  const i = Number($('#selUnit').value || 0);
  const unit = bankData?.grades?.[grade]?.books?.[book]?.units?.[i];
  unitPreviewEntries = (unit?.words || []).map(w => ({
    text: w.word, phonetic: w.phonetic || '', meaning: w.meaning || '',
    type: 'word', syllables: w.syllables,
  }));
  $('#unitPreview').textContent = unit?.words?.length
    ? `${unit.name}：${unit.words.length} 词，如 ${unit.words.slice(0, 3).map(w => w.word).join('、')}…`
    : `${unit?.name || ''}：该单元词表待补充`;
}

$('#selGrade').addEventListener('change', onGradeChange);
$('#selBook').addEventListener('change', onBookChange);
$('#selUnit').addEventListener('change', onUnitChange);
$('#btnAddUnit').addEventListener('click', () => addEntries(unitPreviewEntries));

// ---------- 左栏：自定义 ----------
$('#btnParse').addEventListener('click', () => {
  const text = $('#customInput').value || '';
  const result = parseImportText(text, { format: 'txt', existing: state.entries.map(e => e.text) });
  if (!result.items.length) {
    alert(result.errors.length
      ? `未解析到有效词条：\n${result.errors.slice(0, 5).map(e => `第${e.lineNo}行 ${e.reason}`).join('\n')}`
      : '未解析到词条，请每行填写一条内容');
    return;
  }
  if (result.errors.length) {
    alert(`已跳过 ${result.errors.length} 行无效内容：\n${result.errors.slice(0, 5).map(e => `第${e.lineNo}行 ${e.reason}`).join('\n')}`);
  }
  const added = addEntries(result.items, { confirmOverlong: true });
  if (added > 0) $('#customInput').value = '';
});

/** 加入条目：归一化（类型/音节）+ 上限 + 超长句确认。返回实际加入数。 */
function addEntries(list, { confirmOverlong = true } = {}) {
  const pending = [];
  for (const raw of list) {
    const text = String(raw.text ?? raw.word ?? '').trim();
    if (!text) continue;
    if (state.entries.length + pending.length >= MAX_ENTRIES) {
      alert(`条目上限 ${MAX_ENTRIES} 条，超出部分未加入`); break;
    }
    const type = raw.type || detectType(text);
    pending.push({
      id: state.nextId++,
      text,
      type,
      phonetic: raw.phonetic || '',
      meaning: raw.meaning || '',
      syllables: effectiveEntrySyllables({ text, type, syllables: raw.syllables }),
    });
  }
  const overlong = pending.filter(p => p.type === 'sentence' && isOverlongSentence(p.text));
  if (confirmOverlong && overlong.length) {
    const ok = window.confirm(overlongHint(overlong.length) + '\n仍要加入吗？（取消 = 放弃本批）');
    if (!ok) return 0;
  }
  state.entries.push(...pending);
  renderWordList();
  updateBpmInfo();
  return pending.length;
}

function updateEntry(i, patch) {
  const e = state.entries[i];
  if (!e) return;
  Object.assign(e, patch);
  if (patch.text != null) {
    // 文本被修改 → 重估类型与音节（手动选过的类型也被覆盖）
    e.text = String(e.text).trim();
    e.type = detectType(e.text);
    e.syllables = effectiveEntrySyllables(e);
  }
  if (patch.type != null) {
    e.type = patch.type;
    e.syllables = effectiveEntrySyllables({ text: e.text, type: e.type });
  }
  renderWordList();
  updateBpmInfo();
}

function moveEntry(i, dir) {
  const j = i + dir;
  if (j < 0 || j >= state.entries.length) return;
  const [e] = state.entries.splice(i, 1);
  state.entries.splice(j, 0, e);
  renderWordList();
  updateBpmInfo();
}
function removeEntry(i) { state.entries.splice(i, 1); renderWordList(); updateBpmInfo(); }
$('#btnClear').addEventListener('click', () => { state.entries = []; renderWordList(); updateBpmInfo(); });

/** 两行式条目行：第一行文本占满宽度，第二行类型/拍数/操作。 */
function renderWordList() {
  const ol = $('#wordList');
  $('#wordCount').textContent = state.entries.length;
  ol.innerHTML = state.entries.map((e, i) => {
    const plan = entryBeatPlan(e);
    return `<li data-i="${i}">
      <span class="w-idx">${i + 1}</span>
      <span class="w-main">
        <input class="in w-text" value="${esc(e.text)}" title="原文" placeholder="英文（单词 / 短语 / 句子）">
        <span class="w-row2">
          <select class="sel w-type" title="类型">
            <option value="word" ${e.type === 'word' ? 'selected' : ''}>单词</option>
            <option value="phrase" ${e.type === 'phrase' ? 'selected' : ''}>短语</option>
            <option value="sentence" ${e.type === 'sentence' ? 'selected' : ''}>句子</option>
          </select>
          <input class="in w-meaning" value="${esc(e.meaning || '')}" title="释义" placeholder="释义">
          <span class="w-meta">${e.syllables}音节 · ${plan.bars}小节·${plan.beats}拍</span>
          <span class="w-ops">
            <button class="btn tiny" data-up="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="btn tiny" data-down="${i}" ${i === state.entries.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn tiny danger" data-rm="${i}">✕</button>
          </span>
        </span>
      </span>
    </li>`;
  }).join('');
  ol.querySelectorAll('li').forEach(li => {
    const i = Number(li.dataset.i);
    li.querySelector('.w-text').addEventListener('change', ev => updateEntry(i, { text: ev.target.value }));
    li.querySelector('.w-meaning').addEventListener('change', ev => updateEntry(i, { meaning: ev.target.value }));
    li.querySelector('.w-type').addEventListener('change', ev => updateEntry(i, { type: ev.target.value }));
    li.querySelectorAll('[data-up]').forEach(b => b.addEventListener('click', () => moveEntry(i, -1)));
    li.querySelectorAll('[data-down]').forEach(b => b.addEventListener('click', () => moveEntry(i, 1)));
    li.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => removeEntry(i)));
  });
  updatePlayUi();
}
function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// ---------- 左栏：导入文件 ----------
let importResult = null;
$('#inImportFile').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0];
  importResult = null;
  $('#btnImportConfirm').disabled = true;
  if (!f) { $('#importPreview').textContent = '选择文件后显示导入预览'; return; }
  const buf = await f.arrayBuffer();
  const text = decodeImportBuffer(buf);
  const format = /\.csv$/i.test(f.name) ? 'csv' : 'txt';
  importResult = parseImportText(text, { format, existing: state.entries.map(en => en.text) });
  renderImportPreview(f.name);
});
$('#btnImportConfirm').addEventListener('click', () => {
  if (!importResult || !importResult.items.length) return;
  const overlong = importResult.stats.overlong;
  if (overlong > 0 && !window.confirm(overlongHint(overlong) + '\n仍要导入吗？')) return;
  addEntries(importResult.items, { confirmOverlong: false });
  importResult = null;
  $('#inImportFile').value = '';
  $('#importPreview').textContent = '导入完成。选择文件后显示导入预览';
  $('#btnImportConfirm').disabled = true;
});
function renderImportPreview(fileName) {
  const { items, errors, stats } = importResult;
  const dist = `${stats.typeCounts.word} 单词 / ${stats.typeCounts.phrase} 短语 / ${stats.typeCounts.sentence} 句子`;
  const lines = [];
  lines.push(`<b>${esc(fileName)}</b>：${stats.totalLines} 行，可导入 <b>${items.length}</b> 条`);
  lines.push(`类型分布：${dist}`);
  if (stats.deduped) lines.push(`去重：跳过 ${stats.deduped} 条重复`);
  if (stats.overlong) lines.push(`<span class="warn">⚠ ${esc(overlongHint(stats.overlong))}</span>`);
  if (stats.truncated) lines.push(`<span class="warn">⚠ 超出上限：跳过 ${stats.truncated} 条</span>`);
  if (errors.length) {
    lines.push(`<span class="warn">错误行（已跳过 ${errors.length} 行）：</span>`);
    lines.push('<ul>' + errors.slice(0, 8).map(e => `<li>第${e.lineNo}行：${esc(e.reason)} · ${esc(String(e.line).slice(0, 40))}</li>`).join('') + (errors.length > 8 ? `<li>…共 ${errors.length} 行</li>` : '') + '</ul>');
  }
  if (items.length) {
    const sample = items.slice(0, 8).map(it => `<li>${esc(it.text)}${it.meaning ? ` · ${esc(it.meaning)}` : ''} <i>(${typeLabel(it.type)})</i></li>`).join('');
    lines.push(`预览：<ul>${sample}</ul>${items.length > 8 ? `…共 ${items.length} 条` : ''}`);
  }
  $('#importPreview').innerHTML = lines.join('<br>');
  $('#btnImportConfirm').disabled = !items.length;
}
const typeLabel = t => ({ word: '单词', phrase: '短语', sentence: '句子' }[t] || t);

// ---------- Tab 切换 ----------
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
  ['bank', 'custom', 'import'].forEach(name => {
    $(`#tab${name[0].toUpperCase()}${name.slice(1)}`).classList.toggle('hidden', t.dataset.tab !== name);
  });
}));

// ---------- 版式 ----------
$('#selLayout').addEventListener('change', e => { state.layout = e.target.value; syncLayoutControls(); });
$('#selGridRows').addEventListener('change', e => { state.gridRows = Number(e.target.value); });
$('#selGridCols').addEventListener('change', e => { state.gridCols = Number(e.target.value); });

function currentEntryType() {
  const cur = frameInfo.currentIndex >= 0 ? state.entries[frameInfo.currentIndex] : state.entries[0];
  return cur ? cur.type : 'word';
}
function syncLayoutControls() {
  const eff = effectiveLayout(state.layout, currentEntryType());
  const isGrid = eff !== 'single';
  $('#gridRowField').style.display = isGrid ? '' : 'none';
  $('#gridColField').style.display = isGrid ? '' : 'none';
  const modeLabel = state.layout === 'auto' ? `自动 → ${LAYOUT_LABELS[eff]}` : LAYOUT_LABELS[state.layout];
  $('#layoutInfo').textContent = `${modeLabel} · 不换行不分页 · 过长自动缩字号（下限 32px）`;
}

// ---------- ③ 主体模板：缩略图（渲染预览） ----------
const themeRow = $('#themeRow');
const THEME_THUMB = { w: 168, h: 94 };
let stageImages = {};   // 主题 id → { base, fx }（异步加载，加载完成后重绘缩略图）
function buildThemeButtons() {
  themeRow.innerHTML = '';
  THEMES.forEach(t => {
    const b = document.createElement('button');
    b.className = 'theme-btn' + (t.id === state.themeId ? ' active' : '');
    b.dataset.theme = t.id;
    b.title = `${t.name} · ${t.bgmLabel}`;
    const cv = document.createElement('canvas');
    cv.width = THEME_THUMB.w * 2;   // 2x 密度避免模糊
    cv.height = THEME_THUMB.h * 2;
    cv.style.width = THEME_THUMB.w + 'px';
    cv.style.height = THEME_THUMB.h + 'px';
    const cctx = cv.getContext('2d');
    cctx.scale((THEME_THUMB.w * 2) / 1920, (THEME_THUMB.h * 2) / 1080);
    renderFrame(cctx, {
      themeId: t.id,
      themeParams: defaultThemeParams(t.id),
      title: '', subtitle: '',
      words: [{ text: 'apple', meaning: '苹果' }],
      currentIndex: -1, previewIndex: 0, entryCells: [],
      layout: 'quad', gridRows: 2, gridCols: 1,
      phase: null, currentRole: null,
      bgmName: '', credit: '',
      stageImages: stageImages[t.id] || null,
      progress: { i: 0, total: 0 },
      time: 800, beatPhase: 0,
    });
    const name = document.createElement('span');
    name.textContent = t.name;
    b.appendChild(cv);
    b.appendChild(name);
    b.addEventListener('click', () => setTheme(t.id));
    themeRow.appendChild(b);
  });
}

function setTheme(id) {
  state.themeId = id;
  state.themeParams = defaultThemeParams(id);
  state.bgmId = defaultBgmForTheme(id);
  state.bgmVolume = defaultBgmVolumeForTheme(id);
  themeRow.querySelectorAll('.theme-btn').forEach(x => x.classList.toggle('active', x.dataset.theme === id));
  $('#previewThemeName').textContent = getTheme(id).name;
  syncControls();
  if (player) {
    player.setBgmTrack(state.bgmId);
    player.setBgmVolume(state.bgmVolume);
  }
}

// ---------- 高级参数微调面板 ----------
function syncControls() {
  const p = state.themeParams;
  $('#selBorderShape').value = p.borderShape;
  $('#selLineStyle').value = p.lineStyle;
  $('#rngLineWidth').value = p.lineWidth;
  $('#valLineWidth').textContent = p.lineWidth;
  $('#selBackground').value = p.background;
  $('#rngEffects').value = p.effects;
  $('#valEffects').textContent = p.effects;
  $('#selBgm').value = state.bgmId;
  $('#rngBgm').value = state.bgmVolume;
  $('#valBgm').textContent = state.bgmVolume;
}

function onParamChange(key, value) {
  state.themeParams = normalizeThemeParams(state.themeId, { ...state.themeParams, [key]: value });
  syncControls();
}
$('#selBorderShape').addEventListener('change', e => onParamChange('borderShape', e.target.value));
$('#selLineStyle').addEventListener('change', e => onParamChange('lineStyle', e.target.value));
$('#selBackground').addEventListener('change', e => onParamChange('background', e.target.value));
$('#rngLineWidth').addEventListener('input', e => onParamChange('lineWidth', Number(e.target.value)));
$('#rngEffects').addEventListener('input', e => onParamChange('effects', Number(e.target.value)));
$('#btnResetTheme').addEventListener('click', () => {
  state.themeParams = defaultThemeParams(state.themeId);
  state.bgmId = defaultBgmForTheme(state.themeId);
  state.bgmVolume = defaultBgmVolumeForTheme(state.themeId);
  syncControls();
  if (player) {
    player.setBgmTrack(state.bgmId);
    player.setBgmVolume(state.bgmVolume);
  }
});
syncControls();

// ---------- ② 播放控制 ----------
const cv = $('#cv');
const ctx = cv.getContext('2d');
let player = null;
let frameInfo = {
  currentIndex: -1, currentCell: -1, currentSyllableIndex: null,
  currentRole: null, entryCells: [], absoluteBeat: 0,
  phase: null, countdown: null, entryStartAt: 0,
};
let lastSchedule = null;

function currentState(extra = {}) {
  return {
    themeId: state.themeId,
    themeParams: state.themeParams,
    title: state.title,
    subtitle: state.subtitle,
    words: state.entries,
    layout: state.layout,
    gridRows: state.gridRows,
    gridCols: state.gridCols,
    previewIndex: 0,
    entryCells: frameInfo.entryCells.length
      ? frameInfo.entryCells
      : (lastSchedule && lastSchedule.entries[0] ? lastSchedule.entries[0].cells : []),
    endPage: state.endPage,
    progress: { i: Math.max(0, frameInfo.currentIndex), total: state.entries.length },
    ...frameInfo,
    bgImage: state.bgImage,
    stageImages: stageImages[state.themeId] || null,
    bgmName: getTrack(state.bgmId).name,
    credit: state.credit,
    ...extra,
  };
}

function statusText() {
  const n = state.entries.length;
  const mode = !state.leadEnabled ? '静默' : state.followEnabled ? '领读+跟读' : '仅领读';
  if (state.endPage) return `结束 · ${n} 条 · 点击播放再来一遍`;
  if (!player || !player.playing) {
    return `待机 · 0.0s · ${n} 条 · ${mode} · 拍 0 · ${n ? (state.entries[0].text || '—') : '—'}`;
  }
  const beat = frameInfo.absoluteBeat || 0;
  const beatSec = player.timeline ? player.timeline.beatSec : 60 / state.bpm;
  const secs = (beat * beatSec).toFixed(1);
  const cur = frameInfo.currentIndex >= 0 ? state.entries[frameInfo.currentIndex] : null;
  const tail = frameInfo.phase === 'countdown' ? `倒计时 ${frameInfo.countdown}` : (cur ? (cur.text || '—') : '—');
  const paused = player.paused;
  return `${paused ? '已暂停' : '播放中'} · ${secs}s · ${n} 条 · ${mode} · 拍 ${beat + 1} · ${tail}`;
}

function updatePlayUi() {
  const playing = !!player && player.playing;
  const paused = playing && player.paused;
  $('#btnPlay').textContent = playing ? (paused ? '▶ 继续' : '⏸ 暂停') : '▶ 播放';
  $('#btnPause').disabled = !playing;
  $('#btnPause').textContent = paused ? '▶ 继续' : '⏸ 暂停';
  $('#playHint').textContent = statusText();
  syncLayoutControls();
}

function renderLoop() {
  const ph = player && player.playing && !player.paused
    ? player.phase()
    : { time: performance.now(), beatPhase: 0 };
  renderFrame(ctx, currentState(ph));
  requestAnimationFrame(renderLoop);
}

// Andika 字体就绪后再开始绘制（1.5s 兜底，字体缺失也不黑屏）
let loopStarted = false;
function startRenderLoop() {
  if (loopStarted) return;
  loopStarted = true;
  requestAnimationFrame(renderLoop);
}
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => { startRenderLoop(); buildThemeButtons(); });
  setTimeout(() => { startRenderLoop(); buildThemeButtons(); }, 1500);
} else {
  startRenderLoop();
  buildThemeButtons();
}

function stopPlayer() {
  if (player) { player.stop(); player = null; }
  frameInfo = {
    currentIndex: -1, currentCell: -1, currentSyllableIndex: null,
    currentRole: null, entryCells: [], absoluteBeat: 0,
    phase: null, countdown: null, entryStartAt: 0,
  };
  updatePlayUi();
}

function startPlayer() {
  if (!state.entries.length) { alert('请先在左侧添加条目'); return; }
  stopPlayer();
  state.endPage = null;
  player = new Player({
    words: state.entries,
    bpm: state.bpm,
    loopCount: state.loopCount,
    leadEnabled: state.leadEnabled,
    followEnabled: state.followEnabled,
    bgmId: state.bgmId,
    bgmVolume: state.bgmVolume,
    leadVoice: state.leadVoice,
    followVoice: state.followVoice,
    credit: state.credit,
    onFrame(f) {
      frameInfo = {
        currentIndex: f.currentIndex,
        currentCell: f.currentCell,
        currentSyllableIndex: f.currentSyllableIndex,
        currentRole: f.role,
        entryCells: f.entryCells || [],
        absoluteBeat: f.absoluteBeat || 0,
        phase: f.phase,
        countdown: f.countdown,
        entryStartAt: f.entryStartAt || 0,
      };
      updatePlayUi();
    },
    onEnd() {
      // 结束页：Good! + 彩纸（停在结束页直到再次播放）
      frameInfo = {
        currentIndex: -1, currentCell: -1, currentSyllableIndex: null,
        currentRole: null, entryCells: [], absoluteBeat: 0,
        phase: null, countdown: null, entryStartAt: 0,
      };
      state.endPage = { at: performance.now(), count: state.entries.length };
      updatePlayUi();
    },
  });
  player.build();
  player.play();
  updatePlayUi();
}

function togglePlay() {
  if (!player || !player.playing) { state.endPage = null; startPlayer(); return; }
  if (player.paused) player.resume(); else player.pause();
  updatePlayUi();
}
$('#btnPlay').addEventListener('click', togglePlay);
$('#btnPause').addEventListener('click', () => {
  if (!player) return;
  if (player.paused) player.resume(); else player.pause();
  updatePlayUi();
});
$('#btnStop').addEventListener('click', () => { state.endPage = null; stopPlayer(); });
cv.addEventListener('click', togglePlay);
$('#btnFull').addEventListener('click', () => {
  const wrap = $('#canvasWrap');
  if (document.fullscreenElement) document.exitFullscreen();
  else wrap.requestFullscreen();
});

// ---------- 全屏实时设置 ----------
$('#btnFsGear').addEventListener('click', () => {
  $('#fsPanel').classList.toggle('hidden');
});
function syncFsControls() {
  $('#fsBgm').value = state.bgmVolume;
  $('#fsBgmVal').textContent = state.bgmVolume;
  $('#fsSpeed').value = String(state.bpm);
  $('#fsLead').checked = state.leadEnabled;
  $('#fsFollow').checked = state.followEnabled;
  $('#fsFollow').disabled = !state.leadEnabled;
  $('#fsMute').checked = state.muted;
}
$('#fsBgm').addEventListener('input', e => {
  state.bgmVolume = Number(e.target.value);
  $('#valBgm').textContent = state.bgmVolume;
  $('#rngBgm').value = state.bgmVolume;
  $('#fsBgmVal').textContent = state.bgmVolume;
  if (player) player.setBgmVolume(state.bgmVolume);
});
$('#fsSpeed').addEventListener('change', e => {
  state.bpm = Number(e.target.value);
  $('#selSpeed').value = String(state.bpm);
  if (player) player.setBpm(state.bpm);
  updateBpmInfo();
});
$('#fsLead').addEventListener('change', e => { setLead(e.target.checked); });
$('#fsFollow').addEventListener('change', e => { setFollow(e.target.checked); });
$('#fsMute').addEventListener('change', e => {
  state.muted = e.target.checked;
  if (player) player.setMuted(state.muted);
});

// ---------- 领读/跟读开关（P1.5 语义） ----------
// 取消领读 → 跟读自动取消（UI 同步）；
// 取消跟读 → 只是没有跟读声音，领读/画面节拍/总拍数/格位点亮完全不变。
function applyToggles() {
  $('#ckLead').checked = state.leadEnabled;
  $('#ckFollow').checked = state.followEnabled;
  $('#ckFollow').disabled = !state.leadEnabled;
  syncFsControls();
  if (player) {
    player.setLeadEnabled(state.leadEnabled);
    player.setFollowEnabled(state.followEnabled);
  }
  renderWordList();
  updateBpmInfo();
  updatePlayUi();
}
function setLead(v) {
  state.leadEnabled = v !== false;
  if (!state.leadEnabled) state.followEnabled = false; // 领读关闭 → 跟读自动取消
  applyToggles();
}
function setFollow(v) {
  state.followEnabled = v !== false && state.leadEnabled;
  applyToggles();
}
$('#ckLead').addEventListener('change', e => setLead(e.target.checked));
$('#ckFollow').addEventListener('change', e => setFollow(e.target.checked));

// ---------- 右栏：参数 ----------
$('#inTitle').addEventListener('input', e => { state.title = e.target.value.slice(0, 24); });
$('#inSubtitle').addEventListener('input', e => { state.subtitle = e.target.value; });
$('#inCredit').addEventListener('input', e => { state.credit = e.target.value; });
$('#selSpeed').addEventListener('change', e => {
  state.bpm = Number(e.target.value);
  if (player) player.setBpm(state.bpm);
  updateBpmInfo();
});
$('#selLoop').addEventListener('change', e => { state.loopCount = Number(e.target.value); updateBpmInfo(); });
$('#selBgm').addEventListener('change', e => {
  state.bgmId = e.target.value;
  if (player) player.setBgmTrack(state.bgmId);
});
$('#rngBgm').addEventListener('input', e => {
  state.bgmVolume = Number(e.target.value);
  $('#valBgm').textContent = state.bgmVolume;
  syncFsControls();
  if (player) player.setBgmVolume(state.bgmVolume);
});
$('#inBg').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    state.bgImageDataUrl = reader.result;
    const img = new Image();
    img.onload = () => { state.bgImage = img; };
    img.src = reader.result;
  };
  reader.readAsDataURL(f);
});
$('#btnBgClear').addEventListener('click', () => {
  state.bgImage = null; state.bgImageDataUrl = null;
  $('#inBg').value = '';
});

function updateBpmInfo() {
  const tl = scheduleBeats(state.entries, { bpm: state.bpm, loopCount: state.loopCount });
  lastSchedule = tl;
  const withCountdown = tl.totalBeats + COUNTDOWN_BEATS; // 倒计时只在整段开始时一次
  $('#bpmInfo').textContent = `${state.bpm} BPM · 每拍 ${tl.beatSec.toFixed(2)}s · 总 ${withCountdown} 拍（含倒计时）`;
}
updateBpmInfo();

// ---------- TTS 声音选择 ----------
function fillVoiceSelect(sel, role, current) {
  const groups = groupVoices(state.voices);
  const sections = [
    ['女声', groups.female], ['男声', groups.male], ['其他', groups.other],
  ].filter(([, arr]) => arr.length).map(([label, arr]) =>
    `<optgroup label="${label}">${arr.map(v =>
      `<option value="${esc(v.name)}">${esc(v.name)} (${v.lang})</option>`).join('')}</optgroup>`).join('');
  sel.innerHTML = sections || '<option value="">系统默认</option>';
  const def = pickDefaultVoice(state.voices, role);
  const wanted = current || (def && def.name) || '';
  sel.value = sections && [...sel.options].some(o => o.value === wanted) ? wanted : (sel.options[0]?.value || '');
  return sel.value;
}
function refreshVoices() {
  state.voices = listEnglishVoices('speechSynthesis' in window ? speechSynthesis.getVoices() : []);
  state.leadVoice = fillVoiceSelect($('#selLeadVoice'), 'male', state.leadVoice);
  state.followVoice = fillVoiceSelect($('#selFollowVoice'), 'female', state.followVoice);
  const groups = groupVoices(state.voices);
  $('#leadVoiceHint').textContent = !state.voices.length
    ? '未检测到英文语音，将使用系统默认'
    : (groups.male.length ? '已匹配男声；不可用时回退系统默认' : '未检测到男声，将回退系统默认');
  $('#followVoiceHint').textContent = !state.voices.length
    ? '未检测到英文语音，将使用系统默认'
    : (groups.female.length ? '已匹配女声；不可用时回退系统默认' : '未检测到女声，将回退系统默认');
}
refreshVoices();
if ('speechSynthesis' in window && speechSynthesis.addEventListener) {
  speechSynthesis.addEventListener('voiceschanged', refreshVoices);
}
$('#selLeadVoice').addEventListener('change', e => { state.leadVoice = e.target.value; });
$('#selFollowVoice').addEventListener('change', e => { state.followVoice = e.target.value; });

// ---------- 导出 ----------
$('#btnExport').addEventListener('click', async () => {
  if (!state.entries.length) { alert('请先添加条目再导出'); return; }
  const btn = $('#btnExport');
  const original = btn.textContent;
  btn.disabled = true;
  btn.textContent = '正在打包…';
  try {
    // 背景板按当前主题抓取为 data URL，内联进单文件（仅舞台背景需要；失败则回落程序化背景）
    const useStage = getTheme(state.themeId).stage && state.themeParams.background === 'stage';
    const stageAssets = useStage ? await stageAssetsDataUrls(state.themeId) : null;
    const html = buildStandaloneHtml({
      words: state.entries,
      title: state.title,
      subtitle: state.subtitle,
      themeId: state.themeId,
      themeParams: state.themeParams,
      bgmId: state.bgmId,
      bgmVolume: state.bgmVolume,
      leadVoice: state.leadVoice,
      followVoice: state.followVoice,
      bpm: state.bpm,
      loopCount: state.loopCount,
      leadEnabled: state.leadEnabled,
      followEnabled: state.followEnabled,
      layout: state.layout,
      gridRows: state.gridRows,
      gridCols: state.gridCols,
      credit: state.credit,
      bgImageDataUrl: state.bgImageDataUrl,
      stageAssets,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(state.title || '课件').replace(/[\\/:*?"<>|]/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(a.href);
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
});
$('#btnMp4').addEventListener('click', e => e.preventDefault());

// ---------- 初始化 ----------
// 舞台背景板异步加载；加载完成后重绘模板缩略图（字体循环不受影响）
const stageReady = loadStageImages().then(map => {
  stageImages = map;
  buildThemeButtons();
  return true;
});
loadBank();
renderWordList();
applyToggles();

// ---------- 截图/验收调试钩子（仅本机工具使用，不参与导出） ----------
window.__wbDebug = {
  stageReady,
  setEntries(list) {
    state.entries = [];
    addEntries(list || [], { confirmOverlong: false });
  },
  setTheme(id) { setTheme(id); },
  setLayout(layout, rows, cols) {
    state.layout = layout || 'auto';
    if (rows) state.gridRows = Number(rows);
    if (cols) state.gridCols = Number(cols);
    syncLayoutControls();
  },
  setParams(patch) {
    state.themeParams = normalizeThemeParams(state.themeId, { ...state.themeParams, ...(patch || {}) });
    syncControls();
  },
  snapshot(opts = {}) {
    if (opts.themeId) setTheme(opts.themeId);
    if (opts.words) this.setEntries(opts.words);
    if (opts.layout) this.setLayout(opts.layout, opts.rows, opts.cols);
    if (opts.params) this.setParams(opts.params);
    if (opts.frame) frameInfo = { ...frameInfo, ...opts.frame };
    if ('endPage' in opts) state.endPage = opts.endPage;
    renderFrame(ctx, currentState({
      time: Number.isFinite(opts.time) ? opts.time : performance.now(),
      beatPhase: Number.isFinite(opts.beatPhase) ? opts.beatPhase : 0,
    }));
    return cv.toDataURL('image/png');
  },
};
