// 工作台主界面：三栏布局。
import { estimateSyllables, effectiveSyllables, beatLayout, scheduleBeats, BPM_OPTIONS, SPEED_LABELS } from './beat/engine.js';
import { THEMES, getTheme } from './themes.js';
import { renderFrame } from './render/renderer.js';
import { Player } from './play/player.js';
import { buildStandaloneHtml } from './export/exporter.js';

const MAX_WORDS = 30;
const state = {
  words: [],          // [{word, meaning, syllables}]
  title: '单词节拍闪读',
  subtitle: '跟着节拍大声读',
  themeId: THEMES[0].id,
  bpm: 120,
  loopCount: 1,
  leadEnabled: true,
  followEnabled: true,
  credit: '技术支持 · WB-Workbench',
  bgImage: null,
  bgImageDataUrl: null,
};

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
  <main class="wb-main">
    <!-- 左栏：单词录入 -->
    <section class="col col-left">
      <div class="tabs">
        <button class="tab active" data-tab="bank">按词库</button>
        <button class="tab" data-tab="custom">自定义</button>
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
        <textarea id="customInput" class="ta" rows="6" placeholder="每行：word 释义&#10;例如：apple 苹果"></textarea>
        <button id="btnParse" class="btn small">解析并加入</button>
        <div class="hint muted">每行「单词 释义」，支持音节自动估算</div>
      </div>
      <div class="list-head">
        <span>当前词序（<span id="wordCount">0</span>/30）</span>
        <button id="btnClear" class="btn tiny danger">清空</button>
      </div>
      <ol id="wordList" class="word-list"></ol>
    </section>

    <!-- 中栏：预览 -->
    <section class="col col-center">
      <div class="canvas-wrap" id="canvasWrap">
        <canvas id="cv" width="1920" height="1080"></canvas>
      </div>
      <div class="theme-row" id="themeRow"></div>
      <div class="controls">
        <button id="btnPlay" class="btn primary">▶ 播放</button>
        <button id="btnPause" class="btn">⏸ 暂停</button>
        <button id="btnStop" class="btn">⏹ 停止</button>
        <button id="btnFull" class="btn">⛶ 全屏</button>
        <span id="bpmInfo" class="muted small"></span>
      </div>
    </section>

    <!-- 右栏：参数 -->
    <section class="col col-right">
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
let unitPreviewWords = [];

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
  unitPreviewWords = unit?.words || [];
  $('#unitPreview').textContent = unitPreviewWords.length
    ? `${unit.name}：${unitPreviewWords.length} 词，如 ${unitPreviewWords.slice(0, 3).map(w => w.word).join('、')}…`
    : `${unit?.name || ''}：该单元词表待补充`;
}

$('#selGrade').addEventListener('change', onGradeChange);
$('#selBook').addEventListener('change', onBookChange);
$('#selUnit').addEventListener('change', onUnitChange);
$('#btnAddUnit').addEventListener('click', () => {
  addWords(unitPreviewWords.map(w => ({ word: w.word, meaning: w.meaning, syllables: w.syllables })));
});

// ---------- 左栏：自定义 ----------
$('#btnParse').addEventListener('click', () => {
  const text = $('#customInput').value || '';
  const parsed = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const m = t.match(/^(\S+)\s+(.*)$/);
    if (!m) continue;
    parsed.push({ word: m[1], meaning: m[2] });
  }
  if (!parsed.length) { alert('未解析到词条，请按「word 释义」每行一条填写'); return; }
  addWords(parsed);
  $('#customInput').value = '';
});

function addWords(list) {
  for (const w of list) {
    if (state.words.length >= MAX_WORDS) { alert('词序上限 30 词'); break; }
    if (!w.word) continue;
    state.words.push({
      word: w.word,
      meaning: w.meaning || '',
      syllables: effectiveSyllables(w),
    });
  }
  renderWordList();
  drawIdle();
}
function removeWord(i) { state.words.splice(i, 1); renderWordList(); drawIdle(); }
$('#btnClear').addEventListener('click', () => { state.words = []; renderWordList(); drawIdle(); });

function renderWordList() {
  const ol = $('#wordList');
  $('#wordCount').textContent = state.words.length;
  ol.innerHTML = state.words.map((w, i) => {
    const { bars, beats } = beatLayout(w.syllables);
    return `<li>
      <span class="w-word">${esc(w.word)}</span>
      <span class="w-meaning">${esc(w.meaning || '')}</span>
      <span class="w-meta">${w.syllables} 音节 · ${bars}小节·${beats}拍</span>
      <button class="btn tiny danger" data-rm="${i}">移除</button>
    </li>`;
  }).join('');
  ol.querySelectorAll('[data-rm]').forEach(b =>
    b.addEventListener('click', () => removeWord(Number(b.dataset.rm))));
}
function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// ---------- Tab 切换 ----------
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
  $('#tabBank').classList.toggle('hidden', t.dataset.tab !== 'bank');
  $('#tabCustom').classList.toggle('hidden', t.dataset.tab !== 'custom');
}));

// ---------- 中栏：主题选择 ----------
const themeRow = $('#themeRow');
THEMES.forEach(t => {
  const b = document.createElement('button');
  b.className = 'theme-btn' + (t.id === state.themeId ? ' active' : '');
  b.textContent = t.name;
  b.title = t.bgmLabel;
  b.addEventListener('click', () => {
    state.themeId = t.id;
    themeRow.querySelectorAll('.theme-btn').forEach(x => x.classList.toggle('active', x === b));
    drawIdle();
  });
  themeRow.appendChild(b);
});

// ---------- 中栏：播放控制 ----------
const cv = $('#cv');
const ctx = cv.getContext('2d');
let player = null;

function currentState() {
  return {
    themeId: state.themeId,
    title: state.title,
    subtitle: state.subtitle,
    words: state.words,
    currentIndex: -1,
    currentCell: -1,
    currentSyllableIndex: null,
    bgImage: state.bgImage,
    credit: state.credit,
  };
}
function drawIdle() { renderFrame(ctx, currentState()); }

function stopPlayer() {
  if (player) { player.stop(); player = null; }
  drawIdle();
}

$('#btnPlay').addEventListener('click', () => {
  if (!state.words.length) { alert('请先在左侧添加单词'); return; }
  stopPlayer();
  player = new Player({
    words: state.words,
    bpm: state.bpm,
    loopCount: state.loopCount,
    leadEnabled: state.leadEnabled,
    followEnabled: state.followEnabled,
    credit: state.credit,
    onFrame(f) {
      renderFrame(ctx, {
        ...currentState(),
        currentIndex: f.currentIndex,
        currentCell: f.currentCell,
        currentSyllableIndex: f.currentSyllableIndex,
      });
    },
    onEnd() { stopPlayer(); },
  });
  player.build();
  player.play();
});
$('#btnPause').addEventListener('click', () => {
  if (!player) return;
  if (player.paused) { player.resume(); $('#btnPause').textContent = '⏸ 暂停'; }
  else { player.pause(); $('#btnPause').textContent = '▶ 继续'; }
});
$('#btnStop').addEventListener('click', stopPlayer);
$('#btnFull').addEventListener('click', () => {
  const wrap = $('#canvasWrap');
  if (document.fullscreenElement) document.exitFullscreen();
  else wrap.requestFullscreen();
});

// ---------- 右栏：参数 ----------
$('#inTitle').addEventListener('input', e => { state.title = e.target.value.slice(0, 24); drawIdle(); });
$('#inSubtitle').addEventListener('input', e => { state.subtitle = e.target.value; drawIdle(); });
$('#inCredit').addEventListener('input', e => { state.credit = e.target.value; drawIdle(); });
$('#selSpeed').addEventListener('change', e => { state.bpm = Number(e.target.value); updateBpmInfo(); });
$('#selLoop').addEventListener('change', e => { state.loopCount = Number(e.target.value); });
$('#ckLead').addEventListener('change', e => { state.leadEnabled = e.target.checked; });
$('#ckFollow').addEventListener('change', e => { state.followEnabled = e.target.checked; });
$('#inBg').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    state.bgImageDataUrl = reader.result;
    const img = new Image();
    img.onload = () => { state.bgImage = img; drawIdle(); };
    img.src = reader.result;
  };
  reader.readAsDataURL(f);
});
$('#btnBgClear').addEventListener('click', () => {
  state.bgImage = null; state.bgImageDataUrl = null;
  $('#inBg').value = '';
  drawIdle();
});

function updateBpmInfo() {
  const tl = scheduleBeats(state.words, { bpm: state.bpm, loopCount: state.loopCount });
  $('#bpmInfo').textContent = `${state.bpm} BPM · 每拍 ${tl.beatSec.toFixed(2)}s · 总 ${tl.totalBeats} 拍`;
}
updateBpmInfo();

// ---------- 导出 ----------
$('#btnExport').addEventListener('click', () => {
  if (!state.words.length) { alert('请先添加单词再导出'); return; }
  const html = buildStandaloneHtml({
    words: state.words,
    title: state.title,
    subtitle: state.subtitle,
    themeId: state.themeId,
    bpm: state.bpm,
    loopCount: state.loopCount,
    leadEnabled: state.leadEnabled,
    followEnabled: state.followEnabled,
    credit: state.credit,
    bgImageDataUrl: state.bgImageDataUrl,
  });
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(state.title || '课件').replace(/[\\/:*?"<>|]/g, '_')}.html`;
  a.click();
  URL.revokeObjectURL(a.href);
});
$('#btnMp4').addEventListener('click', e => e.preventDefault());

// ---------- 初始化 ----------
loadBank();
drawIdle();
