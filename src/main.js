// 工作台主界面：三栏布局 + 高级参数微调 + BGM + TTS 声音选择。
import { estimateSyllables, effectiveSyllables, beatLayout, scheduleBeats, BPM_OPTIONS, SPEED_LABELS } from './beat/engine.js';
import { THEMES, getTheme } from './themes.js';
import { defaultThemeParams, normalizeThemeParams, defaultBgmForTheme, defaultBgmVolumeForTheme, BORDER_SHAPES, LINE_STYLES, BACKGROUND_TYPES } from './theme-params.js';
import { BGM_TRACKS, getTrack } from './bgm.js';
import { listEnglishVoices, groupVoices, pickDefaultVoice } from './voice.js';
import { renderFrame } from './render/renderer.js';
import { Player } from './play/player.js';
import { buildStandaloneHtml } from './export/exporter.js';

const MAX_WORDS = 30;
const state = {
  words: [],          // [{word, meaning, syllables}]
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
            <input id="rngLineWidth" class="rng" type="range" min="3" max="20" step="1" value="6">
          </label>
          <label class="field">背景类型
            <select id="selBackground" class="sel">
              <option value="stars">星空</option><option value="grid">网格</option><option value="gradient">渐变</option>
            </select>
          </label>
          <label class="field">特效浓度 <b id="valEffects">55</b>%
            <input id="rngEffects" class="rng" type="range" min="0" max="100" step="5" value="55">
          </label>
          <button id="btnResetTheme" class="btn small">恢复该模板默认</button>
        </div>
      </details>
      <div class="controls">
        <button id="btnPlay" class="btn primary">▶ 播放</button>
        <button id="btnPause" class="btn" disabled>⏸ 暂停</button>
        <button id="btnStop" class="btn">⏹ 停止</button>
        <button id="btnFull" class="btn">⛶ 全屏</button>
        <span id="bpmInfo" class="muted small"></span>
      </div>
      <div id="playHint" class="play-hint muted small">0 词 · 点击播放</div>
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
      </label>
      <label class="field">跟读声音（女声）
        <select id="selFollowVoice" class="sel"></select>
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
  updateBpmInfo();
}
function removeWord(i) { state.words.splice(i, 1); renderWordList(); updateBpmInfo(); }
$('#btnClear').addEventListener('click', () => { state.words = []; renderWordList(); updateBpmInfo(); });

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
  updatePlayUi();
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

// ---------- 中栏：主题选择（含小色块缩略图） ----------
const themeRow = $('#themeRow');
THEMES.forEach(t => {
  const b = document.createElement('button');
  b.className = 'theme-btn' + (t.id === state.themeId ? ' active' : '');
  b.dataset.theme = t.id;
  b.title = `${t.name} · ${t.bgmLabel}`;
  b.innerHTML = `<span class="sw" style="background:linear-gradient(135deg,${t.cells.male[0]} 0 50%,${t.cells.female[0]} 50% 100%)"></span>${t.name}`;
  b.addEventListener('click', () => setTheme(t.id));
  themeRow.appendChild(b);
});

function setTheme(id) {
  state.themeId = id;
  state.themeParams = defaultThemeParams(id);
  state.bgmId = defaultBgmForTheme(id);
  state.bgmVolume = defaultBgmVolumeForTheme(id);
  themeRow.querySelectorAll('.theme-btn').forEach(x => x.classList.toggle('active', x.dataset.theme === id));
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
  // 恢复该模板默认必须同时回滚 BGM 强度，并由 syncControls 同步滑杆与数值标签
  state.bgmVolume = defaultBgmVolumeForTheme(state.themeId);
  syncControls();
  if (player) {
    player.setBgmTrack(state.bgmId);
    player.setBgmVolume(state.bgmVolume);
  }
});
syncControls();

// ---------- 中栏：播放控制 ----------
const cv = $('#cv');
const ctx = cv.getContext('2d');
let player = null;
let frameInfo = { currentIndex: -1, currentCell: -1, currentSyllableIndex: null };

function currentState(extra = {}) {
  return {
    themeId: state.themeId,
    themeParams: state.themeParams,
    title: state.title,
    subtitle: state.subtitle,
    words: state.words,
    ...frameInfo,
    bgImage: state.bgImage,
    bgmName: getTrack(state.bgmId).name,
    credit: state.credit,
    ...extra,
  };
}

function updatePlayUi() {
  const playing = !!player && player.playing;
  const paused = playing && player.paused;
  $('#btnPlay').textContent = playing ? '⏸ 暂停' : '▶ 播放';
  $('#btnPause').disabled = !playing;
  $('#btnPause').textContent = paused ? '▶ 继续' : '⏸ 暂停';
  $('#playHint').textContent = `${state.words.length} 词 · ${!playing ? '点击播放' : (paused ? '已暂停' : '播放中')}`;
}

function renderLoop() {
  const ph = player ? player.phase() : { time: performance.now(), beatPhase: 0 };
  renderFrame(ctx, currentState(ph));
  requestAnimationFrame(renderLoop);
}
requestAnimationFrame(renderLoop);

function stopPlayer() {
  if (player) { player.stop(); player = null; }
  frameInfo = { currentIndex: -1, currentCell: -1, currentSyllableIndex: null };
  updatePlayUi();
}

function startPlayer() {
  if (!state.words.length) { alert('请先在左侧添加单词'); return; }
  stopPlayer();
  player = new Player({
    words: state.words,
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
      };
    },
    onEnd() { stopPlayer(); },
  });
  player.build();
  player.play();
  updatePlayUi();
}

function togglePlay() {
  if (!player || !player.playing) { startPlayer(); return; }
  if (player.paused) player.resume(); else player.pause();
  updatePlayUi();
}
$('#btnPlay').addEventListener('click', togglePlay);
$('#btnPause').addEventListener('click', () => {
  if (!player) return;
  if (player.paused) player.resume(); else player.pause();
  updatePlayUi();
});
$('#btnStop').addEventListener('click', stopPlayer);
cv.addEventListener('click', togglePlay);
$('#btnFull').addEventListener('click', () => {
  const wrap = $('#canvasWrap');
  if (document.fullscreenElement) document.exitFullscreen();
  else wrap.requestFullscreen();
});

// ---------- 右栏：参数 ----------
$('#inTitle').addEventListener('input', e => { state.title = e.target.value.slice(0, 24); });
$('#inSubtitle').addEventListener('input', e => { state.subtitle = e.target.value; });
$('#inCredit').addEventListener('input', e => { state.credit = e.target.value; });
$('#selSpeed').addEventListener('change', e => { state.bpm = Number(e.target.value); updateBpmInfo(); });
$('#selLoop').addEventListener('change', e => { state.loopCount = Number(e.target.value); updateBpmInfo(); });
$('#ckLead').addEventListener('change', e => { state.leadEnabled = e.target.checked; });
$('#ckFollow').addEventListener('change', e => { state.followEnabled = e.target.checked; });
$('#selBgm').addEventListener('change', e => {
  state.bgmId = e.target.value;
  if (player) player.setBgmTrack(state.bgmId);
});
$('#rngBgm').addEventListener('input', e => {
  state.bgmVolume = Number(e.target.value);
  $('#valBgm').textContent = state.bgmVolume;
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
  const tl = scheduleBeats(state.words, { bpm: state.bpm, loopCount: state.loopCount });
  $('#bpmInfo').textContent = `${state.bpm} BPM · 每拍 ${tl.beatSec.toFixed(2)}s · 总 ${tl.totalBeats} 拍`;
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
}
refreshVoices();
if ('speechSynthesis' in window && speechSynthesis.addEventListener) {
  speechSynthesis.addEventListener('voiceschanged', refreshVoices);
}
$('#selLeadVoice').addEventListener('change', e => { state.leadVoice = e.target.value; });
$('#selFollowVoice').addEventListener('change', e => { state.followVoice = e.target.value; });

// ---------- 导出 ----------
$('#btnExport').addEventListener('click', () => {
  if (!state.words.length) { alert('请先添加单词再导出'); return; }
  const html = buildStandaloneHtml({
    words: state.words,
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
updatePlayUi();
