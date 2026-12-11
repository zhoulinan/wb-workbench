// 播放画面几何与排版核心（纯函数，Node 可测，工作台/导出/离屏样张共用）。
// 目标量值见 docs/specs/W-003r-visual-rebuild.md（1920×1080 逻辑坐标）。
//
// 画面分区（占画面比例）：
//   左 5.5% / 右 4.5% / 上 18.5% / 下 5%   （目标 5±2 / 4±2 / 19±2 / 5±2）
//   卡宽 44.5%（目标 43±2） / 卡高 37.5%   / 水平间距 1.0% / 垂直间距 1.5%
//   2×44.5 + 1.0 + 5.5 + 4.5 = 100
//   2×37.5 + 1.5 + 18.5 + 5   = 100

export const W = 1920;
export const H = 1080;

/** 卡片内容盒（四宫格/双排/单格共用外边距）。 */
export const CARD_BOX = Object.freeze({
  x: 0.055 * W,          // 105.6
  y: 0.185 * H,          // 199.8
  w: 0.9 * W,            // 1728
  h: 0.765 * H,          // 826.2
});

export const GAP_X = 0.01 * W;   // 19.2
export const GAP_Y = 0.015 * H;  // 16.2

/** 卡片不透明近白填充（#FAFAFA–#FFFFFF）。 */
export const CARD_FILL_TOP = '#FEFEFE';
export const CARD_FILL_BOTTOM = '#FBFBFC';

/** 每卡固定强调色：蓝 / 红 / 近黑 / 琥珀。四卡同词同显，颜色与位置绑定。 */
export const CARD_ACCENTS = Object.freeze([
  Object.freeze({ id: 'blue', color: '#4F86F7', label: '蓝' }),
  Object.freeze({ id: 'red', color: '#CE2042', label: '红' }),
  Object.freeze({ id: 'ink', color: '#23262F', label: '近黑' }),
  Object.freeze({ id: 'amber', color: '#E39A1C', label: '琥珀' }),
]);

/** 单词墨迹高度目标（占画面高）。 */
export const WORD_INK_RATIO = Object.freeze({
  quad: 0.245,   // ≤5 字母 22–25%
  double: 0.245,
  single: 0.32,  // 单格 30–34%
  long: 0.12,    // 长词下限
});

export const MIN_FONT_PX = 32;

const CARD_LAYOUTS = ['quad', 'double', 'single'];

function clampNum(n, min, max) { return Math.max(min, Math.min(max, Number(n) || 0)); }

/** 行列解析：quad 固定 2×2；double 默认 2×1（可 1–3 行 × 1–4 列）；single 1×1。 */
export function cardGridRowsCols(layout, rows, cols) {
  if (layout === 'quad') return { rows: 2, cols: 2 };
  if (layout === 'double') {
    return {
      rows: Math.round(clampNum(rows == null ? 2 : rows, 1, 3)),
      cols: Math.round(clampNum(cols == null ? 1 : cols, 1, 4)),
    };
  }
  return { rows: 1, cols: 1 };
}

/**
 * 计算卡片矩形（含间距）。返回顺序为行优先。
 * @param {'quad'|'double'|'single'} layout
 * @param {number} [rows]
 * @param {number} [cols]
 * @param {{x:number,y:number,w:number,h:number}} [box]
 * @returns {Array<{x:number,y:number,w:number,h:number,row:number,col:number}>}
 */
export function computeCardRects(layout, rows, cols, box = CARD_BOX) {
  const mode = CARD_LAYOUTS.includes(layout) ? layout : 'quad';
  const { rows: r, cols: c } = cardGridRowsCols(mode, rows, cols);
  const gapX = c > 1 ? GAP_X : 0;
  const gapY = r > 1 ? GAP_Y : 0;
  const cw = (box.w - gapX * (c - 1)) / c;
  const ch = (box.h - gapY * (r - 1)) / r;
  const rects = [];
  for (let ri = 0; ri < r; ri++) {
    for (let ci = 0; ci < c; ci++) {
      rects.push({
        x: box.x + ci * (cw + gapX),
        y: box.y + ri * (ch + gapY),
        w: cw,
        h: ch,
        row: ri,
        col: ci,
      });
    }
  }
  return rects;
}

/** 某格对应的固定强调色（四宫格按 0..3 循环；双排/单格同样取位置色）。 */
export function accentForCell(index, layout) {
  const i = Math.max(0, Number(index) || 0);
  if (layout === 'single') return CARD_ACCENTS[0];
  return CARD_ACCENTS[i % CARD_ACCENTS.length];
}

/**
 * 计算单词字号：先按目标墨迹高度求字号，再按可用宽度收敛（保证不换行）。
 * measure(text, fontPx) 返回 { width, inkHeight, inkAscent, inkDescent }，由浏览器 ctx.measureText 提供。
 * 未提供 measure 时使用保守估算（拉丁字母宽度 0.55em、墨迹高 0.72em），仅供无浏览器环境预览/测试。
 *
 * @param {string} text
 * @param {{w:number,h:number}} rect
 * @param {object} [opts]
 * @param {'quad'|'double'|'single'} [opts.layout]
 * @param {(text:string, fontPx:number)=>{width:number,inkHeight:number}} [opts.measure]
 * @param {number} [opts.padX] 卡片左右内边距
 * @param {number} [opts.minPx]
 * @param {number} [opts.maxPx]
 * @returns {{fontPx:number, inkHeight:number, width:number, targetInk:number, widthLimited:boolean, heightLimited:boolean}}
 */
export function fitWordFont(text, rect, opts = {}) {
  const t = String(text == null ? '' : text);
  const layout = CARD_LAYOUTS.includes(opts.layout) ? opts.layout : 'quad';
  const measure = typeof opts.measure === 'function'
    ? opts.measure
    : (s, px) => ({ width: 0.55 * px * Math.max(1, s.length), inkHeight: 0.72 * px });
  const padX = Number.isFinite(opts.padX) ? opts.padX : Math.max(16, rect.w * 0.02);
  const minPx = Number.isFinite(opts.minPx) ? opts.minPx : MIN_FONT_PX;
  const maxPx = Number.isFinite(opts.maxPx) ? opts.maxPx : Math.round(H * 0.46);
  const targetInk = H * (layout === 'single' ? WORD_INK_RATIO.single : WORD_INK_RATIO.quad);
  const usable = Math.max(1, rect.w - padX * 2);

  const PROBE = 200;
  const mProbe = measure(t || 'x', PROBE);
  const inkPerPx = mProbe.inkHeight > 0 ? mProbe.inkHeight / PROBE : 0.72;
  const widthPerPx = (mProbe.width > 0 ? mProbe.width / PROBE : 0.55 * Math.max(1, t.length));

  const byHeight = targetInk / inkPerPx;
  const byWidth = usable / Math.max(1e-6, widthPerPx);

  // ≤5 字母以墨迹高度为主；若宽度只差一点（≤15%），用轻微横向压缩保住 22–25% 字高。
  // 更长的词改为按宽度缩字号，保证不换行。
  const shortWord = t.replace(/\s+/g, '').length <= 5;
  let fontPx;
  let condense = 1;
  if (shortWord && byWidth < byHeight && byWidth / byHeight >= 0.85) {
    fontPx = byHeight;
    condense = Math.max(0.85, usable / (widthPerPx * fontPx));
  } else {
    fontPx = Math.min(byHeight, byWidth);
  }
  fontPx = Math.max(minPx, Math.min(maxPx, Math.floor(fontPx)));

  const m = measure(t || 'x', fontPx);
  const rawWidth = m.width;
  if (rawWidth * condense > usable) condense = Math.max(0.6, usable / rawWidth);
  return {
    fontPx,
    condense,
    inkHeight: m.inkHeight,
    width: rawWidth * condense,
    rawWidth,
    targetInk,
    widthLimited: byWidth < byHeight,
    heightLimited: byWidth >= byHeight,
  };
}

/**
 * 波浪卡片路径点（四边正弦扰动）。返回 [{x,y}, ...] 闭合多边形。
 * 渲染层据此构造 Path2D；Node 测试直接检查点集。
 */
export function wavePolygon(rect, opts = {}) {
  const seg = Math.max(4, Math.min(48, Math.round(opts.segments == null ? 16 : opts.segments)));
  const amp = Math.max(0, Number(opts.amplitude == null ? 5 : opts.amplitude));
  const phase = Number(opts.phase) || 0;
  const { x, y, w, h } = rect;
  const stepX = w / seg;
  const stepY = h / seg;
  const wob = (k, edge) => amp * Math.sin((k / seg) * Math.PI * 4 + phase + edge * 1.37);
  const pts = [];
  for (let i = 0; i <= seg; i++) pts.push({ x: x + i * stepX, y: y + wob(i, 0) });
  for (let i = 1; i <= seg; i++) pts.push({ x: x + w + wob(i, 1), y: y + i * stepY });
  for (let i = seg - 1; i >= 0; i--) pts.push({ x: x + i * stepX, y: y + h + wob(i, 2) });
  for (let i = seg - 1; i >= 1; i--) pts.push({ x: x + wob(i, 3), y: y + i * stepY });
  return pts;
}

/** 圆角/胶囊矩形点集（与波浪共用绘制路径接口）。 */
export function roundedPolygon(rect, radius) {
  const { x, y, w, h } = rect;
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const pts = [];
  const arc = (cx, cy, a0, a1) => {
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps);
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
  };
  arc(x + w - r, y + r, -Math.PI / 2, 0);
  arc(x + w - r, y + h - r, 0, Math.PI / 2);
  arc(x + r, y + h - r, Math.PI / 2, Math.PI);
  arc(x + r, y + r, Math.PI, Math.PI * 1.5);
  return pts;
}

/** 顶部词条：90% 画面宽，深色胶囊区。 */
export const PILL_BAND = Object.freeze({
  x: 0.05 * W,
  y: 0.018 * H,
  w: 0.9 * W,
  h: 0.05 * H,
  radius: 0.025 * H,
});

/** 中文提示（舞台上方居中）。owner 修正：墨迹约 5–6% 画面高。 */
export const MEANING_LAYOUT = Object.freeze({
  centerY: 0.127 * H,
  fontPx: 0.062 * H, // 汉字墨迹约 0.86em → 约 5.3–5.8% 画面高
});

/** 底部进度/控制（浮在卡面之上）。 */
export const FOOTER_LAYOUT = Object.freeze({
  baselineY: H - 0.065 * H,
  progressX: 0.055 * W,
  controlsRight: W - 0.045 * W,
  buttonR: 0.024 * H,
});

/** 校验几何是否满足规格容差（测试与验收脚本共用）。 */
export function checkGeometry(layout = 'quad') {
  const rects = computeCardRects(layout);
  const box = CARD_BOX;
  const first = rects[0];
  const last = rects[rects.length - 1];
  const rightMargin = (W - (last.x + last.w)) / W;
  const bottomMargin = (H - (last.y + last.h)) / H;
  return {
    rects,
    left: box.x / W,
    right: rightMargin,
    top: box.y / H,
    bottom: bottomMargin,
    cardW: first.w / W,
    cardH: first.h / H,
    gapX: rects.length > 1 && rects[0].row === rects[1].row ? (rects[1].x - (rects[0].x + rects[0].w)) / W : 0,
    gapY: rects.length > 2 ? (rects[2].y - (rects[0].y + rects[0].h)) / H : 0,
  };
}
