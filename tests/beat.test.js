// 节拍引擎单元测试：node tests/beat.test.js
// 断言：音节估算、类型识别、条目节拍方案（单词/短语/句子/跟读开关）、
//       起始拍、role 按场划分（前半场领读 male、后半场跟读 female）、cell 分配合法、bpm 映射。
import {
  scheduleBeats, estimateSyllables, effectiveSyllables, effectiveEntrySyllables,
  beatLayout, entryBeatPlan, detectType, countWords, shuffleCells,
  ENTRY_TYPES, PHRASE_BEAT_CAP,
} from '../src/beat/engine.js';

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

// ---------- 类型识别 ----------
console.log('[detect type]');
eq(ENTRY_TYPES.join(','), 'word,phrase,sentence', '三种条目类型');
eq(detectType('apple'), 'word', '1 词 → word');
eq(detectType('good morning'), 'phrase', '2 词 → phrase');
eq(detectType('a big red apple'), 'phrase', '4 词 → phrase');
eq(detectType('I like red apples very much'), 'sentence', '5 词 → sentence');
eq(detectType('I like apples.'), 'sentence', '含 . → sentence');
eq(detectType('Really?'), 'sentence', '含 ? → sentence');
eq(detectType('Wow!'), 'sentence', '含 ! → sentence');
eq(detectType(''), 'word', '空文本回落 word');
eq(countWords('good  morning , class'), 4, '词数统计按空白切分');

// ---------- 条目音节：短语/句子 = 各词之和 ----------
console.log('[entry syllables]');
eq(effectiveEntrySyllables({ text: 'apple' }), 2, '单词音节 = 2');
eq(effectiveEntrySyllables({ text: 'good morning' }), 3, '短语音节 = good(1)+morning(2) = 3');
eq(effectiveEntrySyllables({ text: 'I like apples.' }), 4, '句子音节 = I(1)+like(1)+apples(2) = 4');
eq(effectiveEntrySyllables({ text: 'apple', syllables: 5 }), 5, '自带音节数优先');
eq(effectiveEntrySyllables({ text: 'hello', type: 'phrase' }), 2, '强制 phrase 按词求和');

// ---------- 拍数布局（单词，沿用旧 API） ----------
console.log('[layout]');
eq(beatLayout(1).beats, 4, '1 音节 = 4 拍');
eq(beatLayout(2).beats, 4, '2 音节 = 4 拍');
eq(beatLayout(3).beats, 8, '3 音节 = 8 拍');
eq(beatLayout(3).bars, 2, '3 音节 = 2 小节');
eq(beatLayout(2).bars, 1, '2 音节 = 1 小节');

// ---------- 条目节拍方案：单词 ----------
console.log('[word plan]');
{
  const p = entryBeatPlan({ text: 'apple' });
  eq(p.type, 'word', 'apple 识别为 word');
  eq(p.beats, 4, '2 音节词 4 拍');
  eq(p.leadBeats, 2, '领读 2 拍');
  eq(p.followBeats, 2, '跟读 2 拍');
  eq(p.bars, 1, '1 小节');
  const p3 = entryBeatPlan({ text: 'banana' });
  eq(p3.beats, 8, '3 音节词 8 拍（两小节）');
  eq(p3.leadBeats, 4, '长词领读 4 拍');
  eq(p3.followBeats, 4, '长词跟读 4 拍');
  eq(p3.bars, 2, '2 小节');
  const pf = entryBeatPlan({ text: 'apple' }, false);
  eq(pf.beats, 2, '跟读关闭：2 音节词只领读 2 拍');
  eq(pf.followBeats, 0, '跟读关闭：无跟读拍');
  const p3f = entryBeatPlan({ text: 'banana' }, false);
  eq(p3f.beats, 4, '跟读关闭：3 音节词只领读 4 拍');
}

// ---------- 条目节拍方案：短语 ----------
console.log('[phrase plan]');
{
  // 拍数 = 词数×2 + 音节补偿（每超出 2 音节 +1 拍，上限 16）
  const p1 = entryBeatPlan({ text: 'good morning', type: 'phrase' });
  eq(p1.base, 5, '2 词 3 音节：2×2 + 1 补偿 = 5');
  eq(p1.leadBeats, 3, '领读 3 拍');
  eq(p1.followBeats, 2, '跟读 2 拍');
  eq(p1.beats, 5, '共 5 拍');
  const p2 = entryBeatPlan({ text: 'thank you very much', type: 'phrase' });
  eq(p2.base, 11, '4 词 5 音节：4×2 + (5-2) 补偿 = 11');
  ok(p2.base >= p2.wordCount * 2, '短语拍数 ≥ 词数×2');
  const long = entryBeatPlan({ text: 'a b c d e f g h i j', type: 'phrase' });
  eq(long.base, PHRASE_BEAT_CAP, '短语拍数设上限');
  const pf = entryBeatPlan({ text: 'good morning', type: 'phrase' }, false);
  eq(pf.beats, 3, '跟读关闭：短语只保留领读半场');
}

// ---------- 条目节拍方案：句子 ----------
console.log('[sentence plan]');
{
  // 建议 max(词数×2, 非空字符数×0.6) 取整
  const s1 = entryBeatPlan({ text: 'I like apples.', type: 'sentence' });
  const words = 3, chars = 'Ilikeapples.'.length;
  eq(s1.base, Math.max(Math.round(words * 2), Math.round(chars * 0.6), 4), '句子拍数按建议公式');
  ok(s1.base >= 4, '句子拍数下限 4');
  // 读不完自动拉长（≤1.5×）：拍数 < 音节数时拉伸一次
  const s2 = entryBeatPlan({ text: 'extraordinary internationalization.', type: 'sentence' });
  const syl = effectiveEntrySyllables({ text: 'extraordinary internationalization.', type: 'sentence' });
  const raw = Math.max(Math.round(2 * 2), Math.round('extraordinaryinternationalization.'.length * 0.6), 4);
  if (raw < syl) {
    eq(s2.base, Math.round(raw * 1.5), `拍数不足时拉伸 ≤1.5×（${raw} → ${s2.base}）`);
  } else {
    eq(s2.base, raw, '拍数足够则不拉伸');
  }
  const sf = entryBeatPlan({ text: 'I like apples.', type: 'sentence' }, false);
  eq(sf.beats, Math.ceil(s1.base / 2), '跟读关闭：句子只保留领读半场');
}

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
eq(scheduleBeats([{ word: 'cat' }], { bpm: 120, followEnabled: false }).followEnabled, false, 'followEnabled=false 透传');

// ---------- 起始拍 = 前面条目拍数之和 ----------
console.log('[start beats]');
{
  const items = [{ text: 'cat' }, { text: 'apple' }, { text: 'hi' }]; // 1,2,1 音节 → 4,4,4 拍
  const tl = scheduleBeats(items, { bpm: 120 });
  eq(tl.entries[0].startBeat, 0, '第 1 条起始拍 0');
  eq(tl.entries[1].startBeat, 4, '第 2 条起始拍 4');
  eq(tl.entries[2].startBeat, 8, '第 3 条起始拍 8');
  eq(tl.totalBeats, 12, '总拍数 12');
}
{
  // 3 音节词占 8 拍
  const items = [{ text: 'cat', syllables: 1 }, { text: 'banana', syllables: 3 }];
  const tl = scheduleBeats(items, { bpm: 90 });
  eq(tl.entries[0].startBeat, 0, '条目 1 起始 0');
  eq(tl.entries[0].beats, 4, '条目 1 = 4 拍');
  eq(tl.entries[1].startBeat, 4, '3 音节词起始 4');
  eq(tl.entries[1].beats, 8, '3 音节词 = 8 拍');
  eq(tl.entries[1].bars, 2, '3 音节词 = 2 小节');
  eq(tl.totalBeats, 12, '总拍数 12');
}

// ---------- 领读/跟读按场划分 ----------
console.log('[lead/follow phases]');
{
  const tl = scheduleBeats([{ text: 'apple' }, { text: 'banana' }], { bpm: 120 });
  for (const entry of tl.entries) {
    for (let b = 0; b < entry.beats; b++) {
      const ev = tl.beatTimeline[entry.startBeat + b];
      eq(ev.role, b < entry.leadBeats ? 'male' : 'female',
        `「${entry.text}」第 ${b} 拍 role = ${b < entry.leadBeats ? 'male(领读)' : 'female(跟读)'}`);
    }
    eq(entry.speakEvents.length, 2, '每条目一次领读 + 一次跟读');
    eq(entry.speakEvents[0].role, 'male', '领读 male');
    eq(entry.speakEvents[1].role, 'female', '跟读 female');
    eq(entry.speakEvents[1].beat, entry.leadBeats, '跟读起点 = 领读半场结束');
  }
  const roles = new Set(tl.beatTimeline.map(e => e.role));
  ok(roles.has('male') && roles.has('female'), '领读与跟读均出现');
  // 跟读关闭：只有 male 拍
  const tl2 = scheduleBeats([{ text: 'apple' }, { text: 'banana' }], { bpm: 120, followEnabled: false });
  ok(tl2.beatTimeline.every(e => e.role === 'male'), '跟读关闭：全部拍为领读 male');
  ok(tl2.entries.every(e => e.speakEvents.length === 1), '跟读关闭：每条目只排一次朗读');
  ok(tl2.totalBeats < scheduleBeats([{ text: 'apple' }, { text: 'banana' }], { bpm: 120 }).totalBeats,
    '跟读关闭总拍数减少');
}

// ---------- cell 分配合法 ----------
console.log('[cells]');
{
  const items = [{ text: 'banana', syllables: 3 }, { text: 'cat' }, { text: 'apple' }];
  const tl = scheduleBeats(items, { bpm: 120 });
  for (const e of tl.entries) {
    eq(e.cells.length, e.units, `「${e.text}」cells 数 = 单元数`);
    for (const c of e.cells) ok(c >= 0 && c <= 3, `「${e.text}」cell ${c} 在 0-3 内`);
  }
}
{
  // beatTimeline 每个事件 cell 合法，且补白拍停在本条目最后单元
  const tl = scheduleBeats([{ text: 'hello', syllables: 2 }, { text: 'banana', syllables: 3 }], { bpm: 140 });
  for (let b = 0; b < tl.totalBeats; b++) {
    const ev = tl.beatTimeline[b];
    ok(ev.cell >= 0 && ev.cell <= 3, `拍 ${b} cell 合法`);
    ok(ev.entryIndex >= 0 && ev.entryIndex < 2, `拍 ${b} entryIndex 合法`);
  }
}

// ---------- 循环 ----------
console.log('[loop]');
{
  const tl = scheduleBeats([{ text: 'cat' }], { bpm: 120, loopCount: 3 });
  eq(tl.entries.length, 3, '循环 3 次 → 3 个 entry');
  eq(tl.entries[1].startBeat, 4, '第 2 遍起始拍 = 4（累计）');
  eq(tl.entries[2].startBeat, 8, '第 3 遍起始拍 = 8');
  eq(tl.beatTimeline.filter(e => e.isLast).length, 1, 'beatTimeline isLast 唯一（整份条目末拍）');
  ok(tl.beatTimeline[tl.beatTimeline.length - 1].isLast, '末拍标记 isLast');
  eq(tl.timeline.filter(e => e.isLast).length, 1, 'timeline isLast 唯一（最后一次朗读单元）');
  ok(tl.timeline[tl.timeline.length - 1].isLast, 'timeline 末事件 = 最后朗读单元');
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
