// 导出：单文件离线 HTML。
// 内联主题/渲染器/节拍引擎源码 + 词表 + 参数，双击可离线播放。

// 注：以下模块源码以字符串形式参与拼接（Vite 下用 ?raw 导入，保持单一来源）。
import engineSrc from '../beat/engine.js?raw';
import rendererSrc from '../render/renderer.js?raw';
import themesSrc from '../themes.js?raw';
import playerSrc from '../play/player.js?raw';

/**
 * 生成单文件离线课件 HTML。
 * @param {{words, title, subtitle, themeId, bpm, loopCount,
 *          leadEnabled, followEnabled, credit, bgImageDataUrl}} opts
 */
export function buildStandaloneHtml(opts) {
  const data = {
    words: opts.words.map(w => ({
      word: w.word,
      meaning: w.meaning || '',
      syllables: w.syllables || undefined,
    })),
    title: opts.title || '',
    subtitle: opts.subtitle || '',
    themeId: opts.themeId || 'bright-stage',
    bpm: opts.bpm || 120,
    loopCount: opts.loopCount || 1,
    leadEnabled: opts.leadEnabled !== false,
    followEnabled: opts.followEnabled !== false,
    credit: opts.credit || 'WB-Workbench',
    bgImageDataUrl: opts.bgImageDataUrl || null,
  };
  const dataJson = JSON.stringify(data).replace(/<\/script/g, '<\\/script');

  // 内联前做两件事：
  // 1) 去掉模块间 import 语句（依序拼接后名字在同一 module 作用域内可见）；
  // 2) 去掉 export 关键字与 export { ... } 声明（拼接后不再需要，且避免重复导出报错）。
  const stripModule = src => src
    .replace(/^\s*import\s[^;]*;?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
    .replace(/^(\s*)export\s+(const|let|var|function|class)\b/gm, '$1$2');
  const inline = `
/* === themes === */
${stripModule(themesSrc)}
/* === engine === */
${stripModule(engineSrc)}
/* === renderer === */
${stripModule(rendererSrc)}
/* === player === */
${stripModule(playerSrc)}
`;

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(data.title || '单词节拍闪读课件')}</title>
<style>
  html,body{margin:0;padding:0;background:#000;height:100%;overflow:hidden}
  #stage{width:100vw;height:56.25vw;max-height:100vh;max-width:177.78vh;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%)}
  canvas{width:100%;height:100%;display:block}
  #hint{position:fixed;left:12px;bottom:10px;color:#666;font:12px sans-serif;opacity:.6}
</style>
</head>
<body>
<div id="stage"><canvas id="cv" width="1920" height="1080"></canvas></div>
<div id="hint">双击画布全屏 · 点击开始</div>
<script>
window.__EXPORT_DATA__ = ${dataJson};
</script>
<script type="module">
/* 内联运行时（原创实现）：themes → engine → renderer → player 依序拼接 */
${inline}
const DATA = window.__EXPORT_DATA__;
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');

let bgImage = null;
if (DATA.bgImageDataUrl) {
  bgImage = new Image();
  bgImage.src = DATA.bgImageDataUrl;
}

const state = {
  themeId: DATA.themeId,
  title: DATA.title,
  subtitle: DATA.subtitle,
  words: DATA.words.map(w => ({ word: w.word, meaning: w.meaning, syllables: effectiveSyllables(w) })),
  currentIndex: -1,
  currentCell: -1,
  currentSyllableIndex: null,
  bgImage: null,
  credit: DATA.credit,
};

function drawIdle() {
  const s = { ...state, currentIndex: -1, currentCell: -1, bgImage };
  renderFrame(ctx, s);
}
bgImage && (bgImage.onload = drawIdle);
drawIdle();

let player = null;
function start() {
  if (player && player.playing) return;
  player = new Player({
    words: state.words,
    bpm: DATA.bpm,
    loopCount: DATA.loopCount,
    leadEnabled: DATA.leadEnabled,
    followEnabled: DATA.followEnabled,
    bgImage: null,
    credit: DATA.credit,
    onFrame(f) {
      state.currentIndex = f.currentIndex;
      state.currentCell = f.currentCell;
      state.currentSyllableIndex = f.currentSyllableIndex;
      renderFrame(ctx, { ...state, bgImage });
    },
    onEnd() {
      state.currentIndex = -1; state.currentCell = -1; state.currentSyllableIndex = null;
      drawIdle();
    },
  });
  player.build();
  player.play();
}
cv.addEventListener('click', start);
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
