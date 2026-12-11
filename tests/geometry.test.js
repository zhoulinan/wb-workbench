// 播放画面几何/字号/参数映射单元测试：node tests/geometry.test.js
// 断言目标量值来自 docs/specs/W-003r-visual-rebuild.md（1920×1080）。
import {
  W, H, CARD_BOX, CARD_FILL_TOP, CARD_FILL_BOTTOM, CARD_ACCENTS,
  PILL_BAND, MEANING_LAYOUT, MIN_FONT_PX,
  computeCardRects, checkGeometry, fitWordFont, accentForCell, wavePolygon,
  cardGridRowsCols, WORD_INK_RATIO,
} from '../src/render/geometry.js';

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('  x FAIL: ' + msg); }
}
function near(a, b, tol, msg) { ok(Math.abs(a - b) <= tol, `${msg} (got ${a}, want ${b}±${tol})`); }

// ---------- 卡片区外边距与尺寸 ----------
console.log('[quad geometry]');
{
  const g = checkGeometry('quad');
  near(g.left, 0.05, 0.02, '左边距 5%±2');
  near(g.right, 0.04, 0.02, '右边距 4%±2');
  near(g.top, 0.19, 0.02, '上边距 19%±2');
  near(g.bottom, 0.05, 0.02, '下边距 5%±2');
  near(g.cardW, 0.43, 0.02, '单卡宽 43%±2');
  near(g.cardH, 0.375, 0.02, '单卡高 37.5%±2');
  near(g.gapX, 0.01, 0.01, '水平间距 1%+1');
  near(g.gapY, 0.015, 0.011, '垂直间距 1.5%+1');
  ok(g.rects.length === 4, '四宫格 = 4 张卡');
  // 四卡等大
  for (const r of g.rects.slice(1)) {
    ok(Math.abs(r.w - g.rects[0].w) < 1e-6 && Math.abs(r.h - g.rects[0].h) < 1e-6, '四卡等大');
  }
}

console.log('[double / single geometry]');
{
  const d = computeCardRects('double', 2, 1);
  ok(d.length === 2, '双排默认 2×1 = 2 张卡');
  near(d[0].w / W, 0.9, 1e-9, '双排卡宽 = 内容盒宽 90%');
  near(d[0].h / H, 0.375, 0.02, '双排卡高沿用 37.5%±2');
  ok(d[1].y > d[0].y + d[0].h, '双排第二卡在下方且留有间距');
  const d2 = computeCardRects('double', 1, 2);
  ok(d2.length === 2 && d2[0].y === d2[1].y, '双排 1×2 为左右排列');
  const s = computeCardRects('single');
  ok(s.length === 1, '单格 = 1 张卡');
  near(s[0].w / W, 0.9, 1e-9, '单格卡宽 = 90%');
  near(s[0].h / H, 0.765, 1e-9, '单格卡高 = 76.5%');
  ok(cardGridRowsCols('double', 9, 9).rows === 3 && cardGridRowsCols('double', 9, 9).cols === 4, 'double 行列夹取 3×4');
}

// ---------- 填充与强调色 ----------
console.log('[fill / accents]');
{
  const isNearWhite = hex => {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return r >= 0xFA && g >= 0xFA && b >= 0xFA;
  };
  ok(isNearWhite(CARD_FILL_TOP) && isNearWhite(CARD_FILL_BOTTOM), '卡面填充在 #FAFAFA–#FFFFFF 且不透明');
  ok(CARD_ACCENTS.length === 4, '四张卡四个固定强调色');
  ok(new Set(CARD_ACCENTS.map(a => a.color)).size === 4, '强调色互不相同');
  ok(accentForCell(0).id === 'blue' && accentForCell(1).id === 'red'
    && accentForCell(2).id === 'ink' && accentForCell(3).id === 'amber', '强调色顺序 蓝/红/近黑/琥珀');
}

// ---------- 字号自适应 ----------
console.log('[font fit]');
{
  // 模拟 Andika：宽度 0.52em/字符；墨迹高 0.72em（小写 bbox）。
  const measure = (text, px) => ({ width: 0.52 * px * Math.max(1, text.length), inkHeight: 0.72 * px });
  const rect = computeCardRects('quad')[0];
  const three = fitWordFont('cat', rect, { layout: 'quad', measure });
  near(three.inkHeight / H, WORD_INK_RATIO.quad, 0.02, '三字母词墨迹 ≈23.5% 画面（22–25% 带内）');
  ok(three.fontPx > 0, '字号为正');
  const five = fitWordFont('apple', rect, { layout: 'quad', measure });
  near(five.inkHeight / H, WORD_INK_RATIO.quad, 0.02, '五字母词墨迹 22–25%');
  ok(five.condense >= 0.85 && five.condense <= 1, '五字母词允许 ≤15% 横向压缩以保字高');
  ok(five.width <= rect.w * 0.98, '压缩后不越过卡宽');
  const long = fitWordFont('internationalization', rect, { layout: 'quad', measure });
  ok(long.width <= rect.w, '长词不超出卡宽（不换行）');
  ok(long.widthLimited, '长词由宽度约束');
  ok(long.fontPx >= MIN_FONT_PX, '字号不低于 32px 逻辑下限');
  ok(long.condense === 1, '长词不做横向压缩');

  const singleRect = computeCardRects('single')[0];
  const single = fitWordFont('cat', singleRect, { layout: 'single', measure });
  near(single.inkHeight / H, WORD_INK_RATIO.single, 0.02, '单格词墨迹 30–34% 画面');
  ok(single.fontPx > three.fontPx, '单格字号大于四宫格');

  // 真实字符数按可见字符计（中文/空格）
  const zh = fitWordFont('早上好', rect, { layout: 'quad', measure });
  ok(zh.fontPx >= MIN_FONT_PX, '中文词也遵守最小字号');
}

// ---------- 波浪边 ----------
console.log('[wave]');
{
  const rect = computeCardRects('quad')[0];
  const pts = wavePolygon(rect, { amplitude: 6, segments: 16, phase: 0.4 });
  ok(pts.length > 40, '波浪边点集足够密');
  const inX = pts.every(p => p.x >= rect.x - 6.001 && p.x <= rect.x + rect.w + 6.001);
  const inY = pts.every(p => p.y >= rect.y - 6.001 && p.y <= rect.y + rect.h + 6.001);
  ok(inX && inY, '波浪扰动限制在振幅范围内');
}

// ---------- 顶部词条 / 中文提示 ----------
console.log('[bands]');
{
  near(PILL_BAND.w / W, 0.9, 1e-9, '顶部词条占宽 90%');
  ok(PILL_BAND.y / H < 0.05, '顶部词条位于画面顶部');
  const ink = MEANING_LAYOUT.fontPx * 0.86;
  ok(ink / H >= 0.05 && ink / H <= 0.06, '中文提示墨迹 5–6% 画面（owner 修正）');
  ok(MEANING_LAYOUT.centerY < CARD_BOX.y, '中文提示在卡片区上方');
  ok(CARD_BOX.y / H > MEANING_LAYOUT.centerY / H, '中文提示不进卡');
}

console.log(`\ngeometry.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
