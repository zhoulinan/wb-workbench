// 版式布局单元测试：node tests/layout.test.js
// 覆盖：三种版式行列参数、网格矩形计算、按类型推荐、字号自适应、超长句阈值、Andika @font-face。
import {
  LAYOUTS, recommendLayout, effectiveLayout, gridRowsCols,
  computeGridRects, pickFontSize, isOverlongSentence, EN_FONT,
  resolveDisplayEntry, computeLitCells, countdownNumber, PAPER,
} from '../src/render/layout.js';
import { buildFontFaceCss, ANDIKA_FAMILY } from '../src/fonts.js';

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('  x FAIL: ' + msg); } }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

const BOX = { x: 140, y: 220, w: 1640, h: 660 };

// ---------- 按类型推荐 ----------
console.log('[recommend]');
eq(LAYOUTS.join(','), 'quad,double,single', '三种版式');
eq(recommendLayout('word'), 'quad', '单词 → quad');
eq(recommendLayout('phrase'), 'double', '短语 → double');
eq(recommendLayout('sentence'), 'single', '句子 → single');
eq(effectiveLayout('auto', 'phrase'), 'double', 'auto 按类型推荐');
eq(effectiveLayout('single', 'word'), 'single', '用户手动覆盖生效');
eq(effectiveLayout('bogus', 'word'), 'quad', '非法版式回落 quad');

// ---------- 行列参数 ----------
console.log('[rows/cols]');
{
  eq(gridRowsCols('quad').rows, 2, 'quad 固定 2 行');
  eq(gridRowsCols('quad').cols, 2, 'quad 固定 2 列');
  eq(gridRowsCols('single').rows, 1, 'single 1 行');
  eq(gridRowsCols('single').cols, 1, 'single 1 列');
  eq(gridRowsCols('double').rows, 2, 'double 默认 2 行');
  eq(gridRowsCols('double').cols, 1, 'double 默认 1 列');
  eq(gridRowsCols('double', 3, 2).rows, 3, 'double 行数可调 3');
  eq(gridRowsCols('double', 2, 4).cols, 4, 'double 列数可调 4');
  eq(gridRowsCols('double', 0, 99).rows, 1, '行数下限 1');
  eq(gridRowsCols('double', 0, 99).cols, 4, '列数上限 4');
}

// ---------- 网格矩形 ----------
console.log('[grid rects]');
{
  const quad = computeGridRects('quad', 2, 1, BOX);
  eq(quad.length, 4, 'quad 4 格');
  ok(quad.every(r => r.w > 0 && r.h > 0), 'quad 每格尺寸为正');
  // 2×2：上排 y 相同，左列 x 相同
  eq(quad[0].y, quad[1].y, 'quad 上排对齐');
  eq(quad[0].x, quad[2].x, 'quad 左列对齐');
  ok(quad[0].w + quad[1].w <= BOX.w, 'quad 宽度不超内容盒');
  ok(quad[0].h + quad[2].h <= BOX.h, 'quad 高度不超内容盒');

  const dbl = computeGridRects('double', 2, 1, BOX);
  eq(dbl.length, 2, 'double（2×1）2 格');
  eq(dbl[0].x, dbl[1].x, 'double 上下两格左对齐');
  ok(dbl[0].y + dbl[0].h <= dbl[1].y, 'double 上下两格不重叠');
  ok(dbl[0].w > quad[0].w, 'double 单格更宽（1 列铺满行宽）');
  ok(dbl[0].w === BOX.w, 'double 单格宽度 = 内容盒宽度');

  const single = computeGridRects('single', 2, 1, BOX);
  eq(single.length, 1, 'single 1 格');
  ok(single[0].w === BOX.w && single[0].h === BOX.h, 'single 铺满内容盒');

  const wide = computeGridRects('double', 1, 2, BOX);
  eq(wide.length, 2, '行列参数化：1 行 × 2 列也合法');
  eq(wide[0].y, wide[1].y, '1 行 × 2 列同一行');
}

// ---------- 字号自适应（不换行，设最小字号） ----------
console.log('[font fit]');
{
  eq(pickFontSize('apple', 800, 140, 32), 140, '短词不缩');
  ok(pickFontSize('banana split ice cream', 400, 140, 32) < 140, '长短语缩字号');
  eq(pickFontSize('x'.repeat(200), 400, 140, 32), 32, '超长文本落到最小字号');
  ok(pickFontSize('', 400, 140, 32) >= 32, '空文本返回合法字号');
  const a = pickFontSize('apple', 800, 140, 32);
  ok(a * 0.52 * 5 <= 800 - 48, '字号下文本宽度不超过可用宽度');
  // 中文按 ratio 1.0
  const cn = pickFontSize('这是一句比较长的中文释义', 400, 56, 32, 1.0);
  ok(cn <= 56 && cn >= 32, '中文释义字号在范围内');
}

// ---------- 超长句 ----------
console.log('[overlong]');
eq(isOverlongSentence('I like apples.'), false, '短句不算超长');
eq(isOverlongSentence('word '.repeat(20)), true, '超过 60 字符算超长');

// ---------- 待机态显示 / 点亮集合 / 倒计时（P1.5） ----------
console.log('[idle preview + lit cells]');
{
  const words = [{ text: 'apple', type: 'word' }, { text: 'good morning', type: 'phrase' }];
  // 待机：取第一条内容，不空框
  eq(resolveDisplayEntry(words, -1).isIdle, true, '待机态标记');
  eq(resolveDisplayEntry(words, -1).item, words[0], '待机显示第一条');
  eq(resolveDisplayEntry(words, -1).index, 0, '待机索引 0');
  // 播放：取当前条目
  eq(resolveDisplayEntry(words, 1).item, words[1], '播放显示当前条目');
  eq(resolveDisplayEntry(words, 1).isIdle, false, '播放非待机');
  eq(resolveDisplayEntry([], -1).item, null, '空列表待机无条目');

  // 点亮集合：当前单元及之前全部点亮（补白停最后单元）
  eq([...computeLitCells([2, 3, 0, 1], 0)].join(','), '2', '第 1 单元点亮格位 2');
  eq([...computeLitCells([2, 3, 0, 1], 2)].sort().join(','), '0,2,3', '第 3 单元点亮 3 格');
  eq([...computeLitCells([2, 3, 0, 1], 99)].sort().join(','), '0,1,2,3', '补白停最后单元（不越界）');
  eq([...computeLitCells([], 3)].length, 0, '空格位表不点亮');

  // 3-2-1 倒计时
  eq(countdownNumber(1), 3, '倒计时第 1 拍 → 3');
  eq(countdownNumber(2), 2, '倒计时第 2 拍 → 2');
  eq(countdownNumber(3), 1, '倒计时第 3 拍 → 1');
  eq(countdownNumber(9), 1, '越界拍回落 1');

  // 纸卡配色：浅卡深字（投影可读性硬门槛）
  ok(PAPER.ink.startsWith('#'), '纸卡文字为深色');
  ok(PAPER.male.fillTop.startsWith('#fff') || PAPER.male.fillTop.startsWith('#ffe'), '领读纸卡为暖白纸面');
  ok(PAPER.female.fillTop.startsWith('#f4') || PAPER.female.fillTop.startsWith('#f'), '跟读纸卡为浅色纸面');
}

// ---------- Andika 字体 CSS ----------
console.log('[font face]');
{
  const css = buildFontFaceCss({
    regular: 'fonts/Andika-Regular.woff2',
    regularExt: 'fonts/Andika-RegularExt.woff2',
    bold: 'fonts/Andika-Bold.woff2',
    boldExt: 'fonts/Andika-BoldExt.woff2',
  });
  eq((css.match(/@font-face/g) || []).length, 4, '4 条 @font-face（400/700 × latin/latin-ext）');
  ok(css.includes("font-family:'Andika'"), '字体族名 Andika');
  ok(css.includes('format(\'woff2\')'), 'woff2 格式声明');
  ok(css.includes('unicode-range'), 'latin-ext 带 unicode-range（覆盖音标）');
  ok(!/https?:\/\//.test(css), '无外部 URL（离线可用）');
  ok(EN_FONT.includes('Andika'), '画布英文文字栈含 Andika');
  eq(ANDIKA_FAMILY, 'Andika', '字体族常量');
  // 单 url 也能生成
  eq((buildFontFaceCss({ regular: 'a.woff2' }).match(/@font-face/g) || []).length, 1, '只传 regular 生成 1 条');
  eq(buildFontFaceCss({}), '', '空参数生成空 CSS');
}

console.log(`\nlayout.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
