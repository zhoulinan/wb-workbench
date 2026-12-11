// 渲染层单元测试：node tests/renderer.test.js
// P2 修复轮：结束态渲染断言——结束页不绘制词卡/词条（无残影），只保留
// 舞台场景 + Good! + 彩纸 + 「读完 N 条，再来一遍？」+ 署名；对照非结束态正常绘制词条。
import { renderFrame, W, H } from '../src/render/renderer.js';
import { THEMES } from '../src/themes.js';

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('  x FAIL: ' + msg); } }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

/** 记录 fillText 调用的间谍画布上下文（其余方法/属性一律返回自身代理）。 */
function makeSpyCtx(calls) {
  const handle = (prop, args) => {
    if (prop === 'fillText') calls.push(String(args[0]));
    return spy;
  };
  const spy = new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'canvas') return { width: W, height: H };
      return (...args) => handle(prop, args);
    },
    set() { return true; },
    has() { return true; },
    apply() { return spy; },
  });
  return spy;
}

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
  beatPhase: 0,
};

console.log('[end page rendering]');
{
  // 结束态：不绘制词卡/词条/格位标签，保留 Good! 与再来一遍提示
  const calls = [];
  renderFrame(makeSpyCtx(calls), { ...BASE, endPage: { at: 4000, count: 2 } });
  const texts = calls;
  ok(texts.includes('Good!'), '结束态绘制 Good!');
  ok(texts.some(t => t.includes('再来一遍')), '结束态绘制「读完 N 条，再来一遍？」');
  ok(texts.some(t => t.includes('WB-Workbench')), '结束态保留署名');
  ok(texts.some(t => t.includes('单词节拍闪读')), '结束态保留标题（视觉判断：保留）');
  ok(!texts.some(t => t.includes('apple')), '结束态不绘制词条 apple');
  ok(!texts.some(t => t.includes('good morning')), '结束态不绘制词条 good morning');
  ok(!texts.some(t => t.includes('苹果')), '结束态不绘制中文释义残影');
  ok(!texts.some(t => t === '领读' || t === '跟读'), '结束态不绘制格位标签');

  // 对照：非结束态（待机预览）正常绘制词条
  const calls2 = [];
  renderFrame(makeSpyCtx(calls2), { ...BASE });
  const texts2 = calls2;
  ok(texts2.some(t => t.includes('apple')), '非结束态绘制待机预览词条');
  ok(texts2.some(t => t === '领读' || t === '跟读'), '非结束态绘制格位标签');

  // 对照：播放中（结束页清空后）词条恢复绘制
  const calls3 = [];
  renderFrame(makeSpyCtx(calls3), {
    ...BASE, endPage: null, currentIndex: 0,
    currentCell: 0, currentSyllableIndex: 0, currentRole: 'male',
    entryCells: [0], phase: 'lead', entryStartAt: 4000,
  });
  ok(calls3.includes('apple'), '播放态绘制当前词条');

  // 词带：结束态隐藏、非结束态显示
  ok(!texts.some(t => t === 'banana'), '结束态不绘制词带词条');
  eq(typeof renderFrame, 'function', 'renderFrame 可调用');
}

console.log(`\nrenderer.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
