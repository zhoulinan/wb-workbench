// 渲染层单元测试：node tests/renderer.test.js
// W-003r：无「领读/跟读」标签；四卡同词同显；中文在卡区上方；顶部词条与进度；
// 结束页只保留 Good!/提示/署名，不绘制词卡与词条残影。
import { renderFrame, W, H } from '../src/render/renderer.js';
import { THEMES } from '../src/themes.js';

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('  x FAIL: ' + msg); } }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

/** 记录 fillText / drawImage 调用的间谍画布上下文（其余方法/属性返回自身代理）。 */
function makeSpyCtx(calls) {
  const handle = (prop, args) => {
    if (prop === 'fillText' || prop === 'strokeText') {
      calls.push({ text: String(args[0]), x: Number(args[1]), y: Number(args[2]), stroke: prop === 'strokeText' });
    }
    if (prop === 'drawImage') calls.push({ image: args[0], dw: args[3], dh: args[4] });
    return spy;
  };
  const spy = new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'canvas') return { width: W, height: H };
      if (prop === 'measureText') return () => ({ width: 100, actualBoundingBoxAscent: 60, actualBoundingBoxDescent: 0 });
      return (...args) => handle(prop, args);
    },
    set() { return true; },
    has() { return true; },
    apply() { return spy; },
  });
  return spy;
}
const texts = calls => calls.filter(c => c.text !== undefined);
const hasText = (calls, s) => texts(calls).some(c => c.text === s);
const countText = (calls, s) => texts(calls).filter(c => c.text === s).length;

const WORDS = [
  { text: 'apple', meaning: '苹果', type: 'word' },
  { text: 'good morning', meaning: '早上好', type: 'phrase' },
];
const BASE = {
  themeId: THEMES[0].id,
  title: '单词节拍闪读',
  subtitle: '跟着节拍大声读',
  words: WORDS,
  currentIndex: -1,
  previewIndex: 0,
  entryCells: [],
  layout: 'quad',
  gridRows: 2,
  gridCols: 1,
  phase: null,
  bgmName: '阳光跳跃',
  credit: '技术支持 · WB-Workbench',
  progress: { i: 0, total: 2 },
  time: 5000,
  beatPhase: 0.25,
};

console.log('[idle rendering]');
{
  const calls = [];
  renderFrame(makeSpyCtx(calls), BASE);
  eq(countText(calls, 'apple'), 5, '四张卡 + 顶部词条都显示当前词（四卡同词）');
  ok(!hasText(calls, '领读') && !hasText(calls, '跟读'), '卡内不得出现领读/跟读标签');
  ok(texts(calls).some(c => c.text === '苹果' && c.y < H * 0.185), '中文提示在卡片区上方');
  ok(hasText(calls, '1 / 2'), '左下进度 n / total');
  ok(hasText(calls, 'good morning'), '顶部词条显示后续词（词带）');
  ok(!hasText(calls, '单词节拍闪读'), '播放画面不画标题（顶部为词条胶囊）');
}

console.log('[lead / follow rendering]');
{
  const lead = [];
  renderFrame(makeSpyCtx(lead), {
    ...BASE, currentIndex: 0, currentCell: 0, currentSyllableIndex: 1,
    currentRole: 'male', entryCells: [0, 1, 2, 3], phase: 'lead', entryStartAt: 4000,
  });
  eq(countText(lead, 'apple'), 5, '领读中四卡 + 词条仍同词');
  ok(!hasText(lead, '领读') && !hasText(lead, '跟读'), '领读中无格位标签');

  const follow = [];
  renderFrame(makeSpyCtx(follow), {
    ...BASE, currentIndex: 0, currentCell: 2, currentSyllableIndex: 0,
    currentRole: 'female', entryCells: [0, 1, 2, 3], phase: 'follow', entryStartAt: 4000,
  });
  eq(countText(follow, 'apple'), 5, '跟读中四卡 + 词条仍同词');
  ok(!hasText(follow, '跟读'), '跟读中无格位标签');
}

console.log('[stage background layers]');
{
  const calls = [];
  const img = name => ({ name, width: 1920, height: 1080, naturalWidth: 1920, naturalHeight: 1080, complete: true });
  renderFrame(makeSpyCtx(calls), {
    ...BASE,
    themeParams: { background: 'stage', effects: 80 },
    stageImages: { base: img('base'), fx: img('fx') },
  });
  const drawn = calls.filter(c => c.image).map(c => c.image.name);
  ok(drawn.includes('base'), 'stage 背景板底板被绘制');
  ok(drawn.includes('fx'), '光效层随特效浓度绘制');
}

console.log('[end page rendering]');
{
  const calls = [];
  renderFrame(makeSpyCtx(calls), { ...BASE, endPage: { at: 4000, count: 2 } });
  ok(hasText(calls, 'Good!'), '结束态绘制 Good!');
  ok(texts(calls).some(c => c.text.includes('再来一遍')), '结束态绘制「读完 N 条，再来一遍？」');
  ok(texts(calls).some(c => c.text.includes('WB-Workbench')), '结束态保留署名');
  ok(hasText(calls, '单词节拍闪读'), '结束态保留标题');
  ok(!hasText(calls, 'apple'), '结束态不绘制词条 apple');
  ok(!hasText(calls, 'good morning'), '结束态不绘制词条 good morning');
  ok(!hasText(calls, '苹果'), '结束态不绘制中文释义残影');
  ok(!hasText(calls, '领读') && !hasText(calls, '跟读'), '结束态不绘制格位标签');
  eq(typeof renderFrame, 'function', 'renderFrame 可调用');
}

console.log(`\nrenderer.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
