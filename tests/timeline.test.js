// 时间轴映射单元测试：node tests/timeline.test.js
// 回归 W-001r 阻断缺陷：播放器曾用「音节事件数组」按拍索引，导致 12 词样本
// 在 24/64 拍提前结束。这里断言 beatTimeline 与总拍数严格一一对应。
import { scheduleBeats } from '../src/beat/engine.js';

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('  x FAIL: ' + msg); } }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

// 与无头验收相同的 12 词样本：8 个 1-2 音节词（4 拍）+ 4 个 3 音节词（8 拍）
const SAMPLE = [
  { word: 'cat', syllables: 1 }, { word: 'dog', syllables: 1 },
  { word: 'sun', syllables: 1 }, { word: 'book', syllables: 1 },
  { word: 'water', syllables: 2 }, { word: 'apple', syllables: 2 },
  { word: 'pencil', syllables: 2 }, { word: 'rabbit', syllables: 2 },
  { word: 'elephant', syllables: 3 }, { word: 'banana', syllables: 3 },
  { word: 'umbrella', syllables: 3 }, { word: 'computer', syllables: 3 },
];

console.log('[total beats]');
{
  const tl = scheduleBeats(SAMPLE, { bpm: 120, loopCount: 1 });
  eq(tl.totalBeats, 64, '12 词样本总拍数 = 64');
  eq(tl.timeline.length, 24, '音节事件数 = 24（不能当作 64 拍用）');
  eq(tl.beatTimeline.length, tl.totalBeats, 'beatTimeline 长度恒等于总拍数');
  ok(tl.timeline.length < tl.totalBeats, '回归前提：音节事件数少于总拍数');
}

console.log('[per-beat mapping]');
{
  const tl = scheduleBeats(SAMPLE, { bpm: 120, loopCount: 1 });
  let mismatch = 0;
  for (let b = 0; b < tl.totalBeats; b++) {
    const ev = tl.beatTimeline[b];
    if (!ev || ev.absoluteBeat !== b) mismatch++;
  }
  eq(mismatch, 0, '第 b 个 beatTimeline 事件绝对拍 = b（逐拍连续无空洞）');
  eq(tl.beatTimeline[0].entryIndex, 0, '第 1 拍属于第 1 词');
  eq(tl.beatTimeline[31].entryIndex, 7, '第 32 拍仍属于第 8 词（rabbit）');
  eq(tl.beatTimeline[32].entryIndex, 8, '第 33 拍进入第 9 词（elephant）');
  eq(tl.beatTimeline[63].entryIndex, 11, '第 64 拍属于最后一个词 computer');
  eq(tl.beatTimeline[63].absoluteBeat, 63, '最后一拍索引 63');
  eq(tl.beatTimeline[tl.beatTimeline.length - 1].entryIndex, SAMPLE.length - 1, '末拍映射最后词');
  eq(tl.beatTimeline.filter(e => e.isSyllable).length, tl.timeline.length, '音节拍数量与 timeline 一致');
}

console.log('[word boundary + padding]');
{
  const tl = scheduleBeats(SAMPLE, { bpm: 120 });
  let errors = 0;
  tl.entries.forEach((entry, ei) => {
    for (let b = 0; b < entry.beats; b++) {
      const ev = tl.beatTimeline[entry.startBeat + b];
      if (!ev || ev.entryIndex !== ei) errors++;
      if (ev && ev.cell !== entry.cells[Math.min(b, entry.syllables - 1)]) errors++;
      if (ev && ev.isSyllable !== (b < entry.syllables)) errors++;
    }
  });
  eq(errors, 0, '每个词的每拍 entryIndex/cell/isSyllable 映射正确（含补白拍）');

  const computer = tl.entries[11];
  eq(computer.beats, 8, 'computer 8 拍');
  eq(computer.syllables, 3, 'computer 3 音节');
  eq(tl.beatTimeline[56 + 1].isSyllable, true, '第 2 拍是音节拍');
  eq(tl.beatTimeline[56 + 3].isSyllable, false, '第 4 拍起为补白拍');
  eq(tl.beatTimeline[56 + 7].syllableIndex, 2, '补白拍停在该词最后一个音节');
  eq(tl.beatTimeline[56 + 7].cell, computer.cells[2], '补白拍沿用最后音节所在宫格');
  eq(tl.beatTimeline[56 + 6].word, 'computer', '补白拍保持当前词');
}

console.log('[loop coverage]');
{
  const tl = scheduleBeats(SAMPLE, { bpm: 120, loopCount: 3 });
  eq(tl.loopCount, 3, '循环 3 遍');
  eq(tl.totalBeats, 192, '总拍数 = 64 × 3');
  eq(tl.beatTimeline.length, 192, 'beatTimeline 覆盖全部循环拍');
  eq(tl.entries.length, 36, '36 个词条目（12 × 3）');
  eq(tl.beatTimeline[0].entryIndex, 0, '第 1 遍从词 1 开始');
  eq(tl.beatTimeline[64].entryIndex, 0, '第 2 遍从词 1 重新开始');
  eq(tl.beatTimeline[128].entryIndex, 0, '第 3 遍从词 1 重新开始');
  eq(tl.beatTimeline[191].entryIndex, 11, '末拍是第 3 遍最后一个词');
  eq(tl.beatTimeline[191].isSyllable, false, '末拍是补白拍');
  eq(tl.beatTimeline[186].isLast, true, '最后一词最后音节拍标记 isLast');
  eq(tl.beatTimeline.filter(e => e.isLast).length, 1, 'isLast 只出现在整份词表末尾');
  // 按拍完整走一遍：词序号序列长度 = 总拍数，且每词占满自己的拍数
  const walked = tl.beatTimeline.map(e => e.entryIndex);
  eq(walked.length, 192, '按拍驱动 192 帧，不提前结束');
  eq(walked.filter((v, i) => i === 0 || v !== walked[i - 1]).length, 36, '词切换次数 = 条目数');
}

console.log('[empty + single]');
{
  const empty = scheduleBeats([], { bpm: 120 });
  eq(empty.totalBeats, 0, '空词表总拍数 0');
  eq(empty.beatTimeline.length, 0, '空词表 beatTimeline 为空');
  const one = scheduleBeats([{ word: 'cat', syllables: 1 }], { bpm: 90 });
  eq(one.beatTimeline.length, 4, '单音节词 4 拍即有 4 个逐拍事件');
  eq(one.beatTimeline[3].syllableIndex, 0, '单音节词补白拍保持音节 0');
}

console.log(`\ntimeline.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
