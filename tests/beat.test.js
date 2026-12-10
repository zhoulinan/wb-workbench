// 节拍引擎单元测试：node tests/beat.test.js
// 断言：起始拍、拍数、cell 分配合法、bpm 映射正确。
import { scheduleBeats, estimateSyllables, effectiveSyllables, beatLayout, shuffleCells } from '../src/beat/engine.js';

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; }
  else { failed++; console.error('  x FAIL: ' + msg); }
}
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

// ---------- 音节估算 ----------
console.log('[syllables]');
eq(estimateSyllables('apple'), 2, 'apple = 2');
eq(estimateSyllables('eraser'), 3, 'eraser = 3');
eq(estimateSyllables('cat'), 1, 'cat = 1');
eq(estimateSyllables('computer'), 3, 'computer = 3');
eq(estimateSyllables('hello'), 2, 'hello = 2');
eq(estimateSyllables('little'), 2, 'little = 2 (词尾 -le)');
eq(estimateSyllables(''), 1, 'empty = 1');
eq(effectiveSyllables({ word: 'apple', syllables: 3 }), 3, '数据自带音节数优先');
eq(effectiveSyllables({ word: 'apple' }), 2, '无自带音节数则估算');

// ---------- 拍数布局 ----------
console.log('[layout]');
eq(beatLayout(1).beats, 4, '1 音节 = 4 拍');
eq(beatLayout(2).beats, 4, '2 音节 = 4 拍');
eq(beatLayout(3).beats, 8, '3 音节 = 8 拍');
eq(beatLayout(3).bars, 2, '3 音节 = 2 小节');
eq(beatLayout(2).bars, 1, '2 音节 = 1 小节');

// ---------- bpm 映射 ----------
console.log('[bpm]');
for (const bpm of [90, 120, 140]) {
  const tl = scheduleBeats([{ word: 'cat' }], { bpm });
  eq(tl.bpm, bpm, `bpm ${bpm} 保留`);
  ok(Math.abs(tl.beatSec - 60 / bpm) < 1e-9, `bpm ${bpm} → beatSec=60/${bpm}`);
}
eq(scheduleBeats([{ word: 'cat' }], { bpm: 999 }).bpm, 120, '非法 bpm 回落 120');
eq(scheduleBeats([{ word: 'cat' }], { bpm: undefined }).bpm, 120, '缺省 bpm = 120');
eq(scheduleBeats([{ word: 'cat' }], { bpm: 120, loopCount: 7 }).loopCount, 5, 'loopCount 上限 5');
eq(scheduleBeats([{ word: 'cat' }], { bpm: 120, loopCount: 0 }).loopCount, 1, 'loopCount 下限 1');

// ---------- 起始拍 = 前面词拍数之和 ----------
console.log('[start beats]');
{
  const words = [{ word: 'cat' }, { word: 'apple' }, { word: 'hi' }]; // 1,2,1 音节 → 4,4,4 拍
  const tl = scheduleBeats(words, { bpm: 120 });
  eq(tl.entries[0].startBeat, 0, '第 1 词起始拍 0');
  eq(tl.entries[1].startBeat, 4, '第 2 词起始拍 4');
  eq(tl.entries[2].startBeat, 8, '第 3 词起始拍 8');
  eq(tl.totalBeats, 12, '总拍数 12');
}
{
  // 3 音节词占 8 拍
  const words = [{ word: 'cat', syllables: 1 }, { word: 'banana', syllables: 3 }];
  const tl = scheduleBeats(words, { bpm: 90 });
  eq(tl.entries[0].startBeat, 0, '词 1 起始 0');
  eq(tl.entries[0].beats, 4, '词 1 = 4 拍');
  eq(tl.entries[1].startBeat, 4, '3 音节词起始 4');
  eq(tl.entries[1].beats, 8, '3 音节词 = 8 拍');
  eq(tl.entries[1].bars, 2, '3 音节词 = 2 小节');
  eq(tl.totalBeats, 12, '总拍数 12');
}

// ---------- cell 分配合法 ----------
console.log('[cells]');
{
  const words = [{ word: 'banana', syllables: 3 }, { word: 'cat' }, { word: 'apple' }];
  const tl = scheduleBeats(words, { bpm: 120 });
  for (const e of tl.entries) {
    eq(e.cells.length, e.syllables, `「${e.word}」cells 数 = 音节数`);
    for (const c of e.cells) ok(c >= 0 && c <= 3, `「${e.word}」cell ${c} 在 0-3 内`);
  }
}
{
  // timeline 每个事件 cell 合法、role 交替（偶拍 male 奇拍 female）
  const tl = scheduleBeats([{ word: 'hello', syllables: 2 }, { word: 'banana', syllables: 3 }], { bpm: 140 });
  for (const ev of tl.timeline) {
    ok(ev.cell >= 0 && ev.cell <= 3, `timeline cell ${ev.cell} 合法`);
    eq(ev.role, ev.absoluteBeat % 2 === 0 ? 'male' : 'female', `绝对拍 ${ev.absoluteBeat} role 交替`);
  }
  // 领读/跟读覆盖：多词时两种 role 都出现
  const roles = new Set(tl.timeline.map(e => e.role));
  ok(roles.has('male') && roles.has('female'), '领读与跟读均出现');
}

// ---------- 循环 ----------
console.log('[loop]');
{
  const tl = scheduleBeats([{ word: 'cat' }], { bpm: 120, loopCount: 3 });
  eq(tl.entries.length, 3, '循环 3 次 → 3 个 entry');
  eq(tl.entries[1].startBeat, 4, '第 2 遍起始拍 = 4（累计）');
  eq(tl.entries[2].startBeat, 8, '第 3 遍起始拍 = 8');
  eq(tl.timeline[tl.timeline.length - 1].isLast, true, '末事件 isLast');
}

// ---------- 洗牌 ----------
console.log('[shuffle]');
{
  for (let seed = 0; seed < 50; seed++) {
    const cells = shuffleCells(seed);
    eq(new Set(cells).size, 4, `seed ${seed}：洗牌是 0-3 的排列`);
    ok(cells.every(c => c >= 0 && c <= 3), `seed ${seed}：cell 值合法`);
  }
  // 确定性：同 seed 同结果
  eq(JSON.stringify(shuffleCells(42)), JSON.stringify(shuffleCells(42)), '同 seed 结果一致');
}

// ---------- 空词表 ----------
{
  const tl = scheduleBeats([], { bpm: 120 });
  eq(tl.totalBeats, 0, '空词表总拍数 0');
  eq(tl.entries.length, 0, '空词表无 entry');
}

console.log(`\nbeat.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
