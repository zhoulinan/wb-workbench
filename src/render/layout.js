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

/**
 * 解析当前应显示的条目：播放/暂停时取当前条目；待机取第一条（待机预览，不空框）。
 * @returns {{item, isIdle, index}} item 为条目对象（可能为 null）
 */
export function resolveDisplayEntry(words, currentIndex, previewIndex = 0) {
  const list = Array.isArray(words) ? words : [];
  const idx = Number.isFinite(currentIndex) && currentIndex >= 0 && currentIndex < list.length
    ? currentIndex
    : -1;
  if (idx >= 0) return { item: list[idx] || null, isIdle: false, index: idx };
  const p = Math.min(Math.max(0, previewIndex | 0), Math.max(0, list.length - 1));
  return { item: list[p] || null, isIdle: true, index: p };
}

/** 已点亮格集合：当前单元序之前的所有格位（补白停最后单元）。 */
export function computeLitCells(entryCells, unitIdx) {
  const cells = Array.isArray(entryCells) ? entryCells : [];
  const u = Math.max(0, Math.min(Number(unitIdx) || 0, cells.length - 1));
  const lit = new Set();
  for (let i = 0; i <= u && i < cells.length; i++) lit.add(cells[i]);
  return lit;
}

/** 3-2-1 倒计时显示数字：本场第 1 拍 → 3，第 2 拍 → 2，第 3 拍 → 1。 */
export function countdownNumber(beatInPhase, countdownBeats = 3) {
  const n = countdownBeats - (Math.max(1, beatInPhase | 0) - 1);
  return Math.max(1, Math.min(countdownBeats, n));
}

/** 纸卡配色（浅卡深字，投影视读性硬门槛）：领读暖纸 / 跟读冷纸 + 深色文字。 */
export const PAPER = {
  male: { fillTop: '#fff8e8', fillBottom: '#fbeecb', tint: 'rgba(245,166,35,0.10)' },
  female: { fillTop: '#f4f9ff', fillBottom: '#dfeafc', tint: 'rgba(91,155,213,0.10)' },
  ink: '#3b2f1e',
  inkSoft: '#6b5a40',
  grain: 'rgba(120,90,40,0.05)',
  glowActive: '#4aa3ff',
  dashLit: 'rgba(90,120,180,0.75)',
};

/** 画布字体栈：英文用 Andika（本地加载，单层 a/g）；中文回退系统黑体。 */
export const EN_FONT = "'Andika', 'Segoe UI', 'Microsoft YaHei', sans-serif";
export const CN_FONT = "'Microsoft YaHei', 'PingFang SC', 'Segoe UI', sans-serif";
