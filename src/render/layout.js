// 版式布局（纯函数，node 可测）：三种版式的网格计算、字号自适应、按类型推荐。
// quad   = 四宫格（2 行 × 2 列，固定）
// double = 双排格（rows × cols 参数化，默认 2 行 × 1 列）
// single = 单格铺满（显示 词条 + 音标 + 中文）

export const LAYOUTS = ['quad', 'double', 'single'];
export const LAYOUT_LABELS = { quad: '四宫格', double: '双排格', single: '单格' };
export const LAYOUT_MODES = ['auto', ...LAYOUTS];

/** 按条目类型推荐版式：单词→quad，短语→double，句子→single。 */
export function recommendLayout(type) {
  if (type === 'sentence') return 'single';
  if (type === 'phrase') return 'double';
  return 'quad';
}

/** 解析生效版式：auto 模式按当前条目类型推荐，其余原样返回（非法值回落 quad）。 */
export function effectiveLayout(layoutMode, currentType) {
  if (layoutMode === 'auto') return recommendLayout(currentType);
  return LAYOUTS.includes(layoutMode) ? layoutMode : 'quad';
}

function clampRange(n, min, max) {
  n = Math.round(Number(n));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

/**
 * 行列参数解析：quad 固定 2×2；double 用 rows/cols（默认 2×1，可 1–3 行 × 1–4 列）；single 固定 1×1。
 */
export function gridRowsCols(layout, rows, cols) {
  if (layout === 'quad') return { rows: 2, cols: 2 };
  if (layout === 'double') return { rows: clampRange(rows ?? 2, 1, 3), cols: clampRange(cols ?? 1, 1, 4) };
  return { rows: 1, cols: 1 };
}

/**
 * 计算网格单元矩形（相对内容盒子）。
 * @returns {Array<{x,y,w,h}>}
 */
export function computeGridRects(layout, rows, cols, box) {
  const { rows: r, cols: c } = gridRowsCols(layout, rows, cols);
  const gap = 40;
  const cw = Math.floor((box.w - (c - 1) * gap) / c);
  const ch = Math.floor((box.h - (r - 1) * gap) / r);
  const rects = [];
  for (let ri = 0; ri < r; ri++) {
    for (let ci = 0; ci < c; ci++) {
      rects.push({
        x: box.x + ci * (cw + gap),
        y: box.y + ri * (ch + gap),
        w: cw,
        h: ch,
      });
    }
  }
  return rects;
}

/**
 * 不换行自适应字号：在 [minPx, basePx] 内找到使单行文本放进 boxW 的最大字号。
 * @param {string} text 文本
 * @param {number} boxW 可用宽度
 * @param {number} basePx 初始字号
 * @param {number} minPx 最小字号
 * @param {number} ratio 平均字符宽/字号（拉丁文约 0.52，中文约 1.0）
 */
export function pickFontSize(text, boxW, basePx, minPx, ratio = 0.52) {
  const t = String(text || '');
  if (!t) return Math.max(minPx, Math.min(basePx, minPx));
  const usable = Math.max(1, boxW - 48); // 两侧内边距
  let px = Math.min(basePx, Math.floor(usable / (ratio * t.length)));
  px = Math.max(minPx, Math.min(basePx, px));
  return px;
}

/** 超长句判定阈值：超过 60 字符的句子提示确认或拆分。 */
export const SENTENCE_LENGTH_LIMIT = 60;

export function isOverlongSentence(text) {
  return String(text || '').replace(/\s+/g, '').length > SENTENCE_LENGTH_LIMIT;
}

/** 画布字体栈：英文用 Andika（本地加载，单层 a/g）；中文回退系统黑体。 */
export const EN_FONT = "'Andika', 'Segoe UI', 'Microsoft YaHei', sans-serif";
export const CN_FONT = "'Microsoft YaHei', 'PingFang SC', 'Segoe UI', sans-serif";
