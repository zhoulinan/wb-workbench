// 导出 HTML 拼装（纯字符串函数，node 可直接测，无任何模块依赖）。

/**
 * 归一化导出数据（纯函数，node 可测）。
 * @param {object} opts 同 buildStandaloneHtml
 */
export function normalizeLessonData(opts) {
  return {
    words: (opts.words || []).map(w => ({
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
}

/**
 * 拼装导出 HTML（纯字符串函数，node 可测；浏览器工作台与测试共用同一实现）。
 * @param {object} data normalizeLessonData 的产物
 * @param {{engineSrc, rendererSrc, themesSrc, playerSrc}} sources 四个模块源码字符串
 */
export function assembleLessonHtml(data, sources) {
  // 安全序列化：把 JSON 里的所有「<」转义为反斜杠 u003c（JSON 与 JS 字符串字面量均合法）。
  // 只替换 </script 不够——HTML 解析器大小写不敏感（</SCRIPT> 会击穿），
  // 且 HTML 注释转义序列也会击穿解析器；全量转义「<」一次性杜绝所有变体，
  // 含 </script> 的标题或 base64 DataURL 都不会再提前闭合脚本块。
  const dataJson = JSON.stringify(data).replace(/</g, '\\u003c');

  // 内联前做两件事：
  // 1) 去掉模块间 import 语句（依序拼接后名字在同一 module 作用域内可见）；
  // 2) 去掉 export 关键字与 export { ... } 声明（拼接后不再需要，且避免重复导出报错）。
  const stripModule = src => src
    .replace(/^\s*import\s[^;]*;?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
    .replace(/^(\s*)export\s+(const|let|var|function|class)\b/gm, '$1$2');
  const inline = `
/* === themes === */
${stripModule(sources.themesSrc)}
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
// 标题单一来源：画布与 <title> 均取 DATA.title，保证标题始终同步到导出产物
document.title = DATA.title || '单词节拍闪读课件';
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
