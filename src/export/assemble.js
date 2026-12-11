// 导出 HTML 拼装（纯字符串函数，node 可直接测；浏览器工作台与测试共用同一实现）。
// 新增参数（主题微调 / BGM / 声音选择）全部内联进单文件离线 HTML。

import { normalizeThemeParams, defaultBgmForTheme } from '../theme-params.js';
import { detectType, effectiveEntrySyllables } from '../beat/engine.js';

/** 只接受 data URI 形式的舞台背景板，避免导出文件引用外部资源。 */
function normalizeStageAssets(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const [id, pair] of Object.entries(raw)) {
    if (!pair || typeof pair !== 'object') continue;
    const base = typeof pair.base === 'string' && /^data:image\//.test(pair.base) ? pair.base : null;
    const fx = typeof pair.fx === 'string' && /^data:image\//.test(pair.fx) ? pair.fx : null;
    if (base) out[id] = { base, fx };
  }
  return Object.keys(out).length ? out : null;
}

/** 归一化导出数据（纯函数，node 可测）。条目兼容旧 word 字段，新模型 text/type。 */
export function normalizeLessonData(opts) {
  const themeId = opts.themeId || 'bright-stage';
  const v = Number(opts.bgmVolume);
  return {
    words: (opts.words || []).map(w => {
      const text = String(w.text ?? w.word ?? '');
      return {
        text,
        word: text,
        type: w.type || detectType(text),
        phonetic: w.phonetic || '',
        meaning: w.meaning || '',
        syllables: w.syllables || undefined,
      };
    }),
    title: opts.title || '',
    subtitle: opts.subtitle || '',
    themeId,
    bpm: opts.bpm || 120,
    loopCount: opts.loopCount || 1,
    leadEnabled: opts.leadEnabled !== false,
    followEnabled: opts.followEnabled !== false,
    credit: opts.credit || 'WB-Workbench',
    bgImageDataUrl: opts.bgImageDataUrl || null,
    // 本轮新增：所有参数随导出内联，离线行为与在线一致
    themeParams: normalizeThemeParams(themeId, opts.themeParams || opts.params),
    bgmId: opts.bgmId || defaultBgmForTheme(themeId),
    bgmVolume: Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 50,
    leadVoice: typeof opts.leadVoice === 'string' ? opts.leadVoice : '',
    followVoice: typeof opts.followVoice === 'string' ? opts.followVoice : '',
    // W-003 P1：版式（auto = 按条目类型推荐）与双排格行列参数
    layout: opts.layout || 'auto',
    gridRows: Number.isFinite(Number(opts.gridRows)) ? Number(opts.gridRows) : 2,
    gridCols: Number.isFinite(Number(opts.gridCols)) ? Number(opts.gridCols) : 1,
    // 舞台背景板（data URI，按当前主题内联；无则运行期回落到程序化背景）
    stageAssets: normalizeStageAssets(opts.stageAssets),
  };
}

/**
 * 拼装导出 HTML（纯字符串函数，node 可测）。
 * @param {object} data normalizeLessonData 的产物
 * @param {{engineSrc, rendererSrc, layoutSrc?, themesSrc, playerSrc, themeParamsSrc?,
 *          bgmSrc?, voiceSrc?, fontCssSrc?}} sources 模块源码字符串
 */
export function assembleLessonHtml(data, sources) {
  // 安全序列化：把 JSON 里的所有「<」转义为 \u003c，杜绝 </script> 大小写/注释变体击穿。
  const dataJson = JSON.stringify(data).replace(/</g, '\\u003c');

  // 内联前去掉模块间 import / export 语句（依序拼接后名字在同一 module 作用域内可见）。
  const stripModule = src => String(src || '')
    .replace(/^\s*import\s[^;]*;?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
    .replace(/^(\s*)export\s+(const|let|var|function|class)\b/gm, '$1$2');
  const inline = `
/* === layout === */
${stripModule(sources.layoutSrc)}
/* === geometry === */
${stripModule(sources.geometrySrc)}
/* === themes === */
${stripModule(sources.themesSrc)}
/* === theme-params === */
${stripModule(sources.themeParamsSrc)}
/* === bgm === */
${stripModule(sources.bgmSrc)}
/* === voice === */
${stripModule(sources.voiceSrc)}
/* === engine === */
${stripModule(sources.engineSrc)}
/* === renderer === */
${stripModule(sources.rendererSrc)}
/* === player === */
${stripModule(sources.playerSrc)}
`;

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(data.title || '单词节拍闪读课件')}</title>
<!-- 用户数据经 __EXPORT_DATA__（JSON，全部「<」已转义）进入页面，不会提前闭合脚本块 -->
<style>
  html,body{margin:0;padding:0;background:#000;height:100%;overflow:hidden}
  #stage{width:100vw;height:56.25vw;max-height:100vh;max-width:177.78vh;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%)}
  canvas{width:100%;height:100%;display:block}
  #hint{position:fixed;left:12px;bottom:10px;color:#888;font:12px sans-serif;opacity:.75}
  /* Andika 字体（SIL OFL 1.1）：数据 URI 内联，离线可用 */
  ${sources.fontCssSrc || ''}
</style>
</head>
<body>
<div id="stage"><canvas id="cv" width="1920" height="1080"></canvas></div>
<div id="hint">点击播放 · 再次点击暂停</div>
<script>
window.__EXPORT_DATA__ = ${dataJson};
</script>
<script type="module">
/* 内联运行时（原创实现）：themes → params → bgm → voice → engine → renderer → player */
${inline}
const DATA = window.__EXPORT_DATA__;
// 标题单一来源：画布与 <title> 均取 DATA.title，保证标题始终同步到导出产物
document.title = DATA.title || '单词节拍闪读课件';
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const hint = document.getElementById('hint');

let bgImage = null;
if (DATA.bgImageDataUrl) {
  bgImage = new Image();
  bgImage.src = DATA.bgImageDataUrl;
}

// 舞台背景板（导出时按当前主题内联为 data URI）
const stageImages = {};
if (DATA.stageAssets) {
  Object.entries(DATA.stageAssets).forEach(([id, pair]) => {
    const imgs = {};
    ['base', 'fx'].forEach(k => {
      if (pair && pair[k]) {
        const im = new Image();
        im.onload = () => { if (typeof renderFrameNow === 'function') renderFrameNow(); };
        im.src = pair[k];
        imgs[k] = im;
      }
    });
    stageImages[id] = imgs;
  });
}
const currentStageImages = stageImages[DATA.themeId] || null;

const state = {
  themeId: DATA.themeId,
  title: DATA.title,
  subtitle: DATA.subtitle,
  words: DATA.words.map(w => ({
    text: w.text ?? w.word,
    word: w.word ?? w.text,
    type: w.type || detectType(w.text ?? w.word),
    phonetic: w.phonetic || '',
    meaning: w.meaning || '',
    syllables: effectiveEntrySyllables({ text: w.text ?? w.word, type: w.type, syllables: w.syllables }),
  })),
  currentIndex: -1,
  currentCell: -1,
  currentSyllableIndex: null,
  currentRole: null,
  entryCells: [],
  layout: DATA.layout || 'auto',
  gridRows: DATA.gridRows || 2,
  gridCols: DATA.gridCols || 1,
  themeParams: DATA.themeParams,
  bgmName: (typeof getTrack === 'function' ? getTrack(DATA.bgmId).name : ''),
  credit: DATA.credit,
};

let player = null;
function updateHint() {
  const n = state.words.length;
  if (!player || !player.playing) hint.textContent = n + ' 词 · 点击播放';
  else if (player.paused) hint.textContent = n + ' 词 · 已暂停，点击继续';
  else hint.textContent = n + ' 词 · 播放中';
}
function renderFrameNow() {
  const ph = player ? player.phase() : { time: performance.now(), beatPhase: 0 };
  renderFrame(ctx, { ...state, bgImage, stageImages: currentStageImages, time: ph.time, beatPhase: ph.beatPhase });
}
function loop() { renderFrameNow(); requestAnimationFrame(loop); }
bgImage && (bgImage.onload = renderFrameNow);
// Andika 字体就绪后再开始绘制（字体加载失败也在 1.5s 后兜底启动）
let loopStarted = false;
function startLoop() {
  if (loopStarted) return;
  loopStarted = true;
  loop();
  updateHint();
}
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(startLoop);
  setTimeout(startLoop, 1500);
} else {
  startLoop();
}

function startOrToggle() {
  if (player && player.playing) {
    if (player.paused) { player.resume(); } else { player.pause(); }
    updateHint();
    return;
  }
  player = new Player({
    words: state.words,
    bpm: DATA.bpm,
    loopCount: DATA.loopCount,
    leadEnabled: DATA.leadEnabled,
    followEnabled: DATA.followEnabled,
    bgmId: DATA.bgmId,
    bgmVolume: DATA.bgmVolume,
    leadVoice: DATA.leadVoice,
    followVoice: DATA.followVoice,
    credit: DATA.credit,
    onFrame(f) {
      state.currentIndex = f.currentIndex;
      state.currentCell = f.currentCell;
      state.currentSyllableIndex = f.currentSyllableIndex;
      state.currentRole = f.role;
      state.entryCells = f.entryCells || [];
      renderFrameNow();
    },
    onEnd() {
      state.currentIndex = -1; state.currentCell = -1; state.currentSyllableIndex = null;
      state.currentRole = null; state.entryCells = [];
      player = null;
      updateHint();
    },
  });
  player.build();
  player.play();
  updateHint();
}
cv.addEventListener('click', startOrToggle);
cv.addEventListener('dblclick', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
});
</script>
</body>
</html>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
