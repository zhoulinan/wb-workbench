// 播放器单元测试：node tests/player.test.js
// 覆盖：(1) 按播放时钟逐拍驱动整份词表直到 totalBeats 才自然结束；
//       (2) pause/stop 清理所有朗读与节拍定时器，恢复不重复触发；
//       (3) 朗读队列 = 领读 + 跟读（每条目 2 次）；跟读关闭只排领读。
import { Player } from '../src/play/player.js';

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('  x FAIL: ' + msg); } }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

// ---------- 浏览器 API 桩 ----------
function fakeParam(value = 0) {
  return {
    value,
    setValueAtTime(v) { this.value = v; },
    setTargetAtTime(v) { this.value = v; },
    exponentialRampToValueAtTime(v) { this.value = v; },
  };
}
function fakeNode(extra = {}) {
  return { connect() { return this; }, disconnect() {}, ...extra };
}
class FakeAudioContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.sampleRate = 8000;
    this.destination = fakeNode();
  }
  createGain() { return fakeNode({ gain: fakeParam() }); }
  createOscillator() { return fakeNode({ frequency: fakeParam(), type: '', start() {}, stop() {} }); }
  createBiquadFilter() { return fakeNode({ type: '', frequency: fakeParam() }); }
  createDelay() { return fakeNode({ delayTime: fakeParam() }); }
  createConvolver() { return fakeNode({ buffer: null }); }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  suspend() { this.state = 'suspended'; }
  resume() { this.state = 'running'; }
  close() { this.state = 'closed'; }
}
function FakeUtterance(text) { this.text = text; }
const speech = {
  spoken: [], cancels: 0, pauses: 0, resumes: 0,
  getVoices: () => [],
  speak(u) { this.spoken.push(u.text); },
  pause() { this.pauses++; },
  resume() { this.resumes++; },
  cancel() { this.cancels++; },
};
const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
const hadSpeech = Object.prototype.hasOwnProperty.call(globalThis, 'speechSynthesis');
const hadUtterance = Object.prototype.hasOwnProperty.call(globalThis, 'SpeechSynthesisUtterance');
globalThis.window = { AudioContext: FakeAudioContext, speechSynthesis: speech };
globalThis.speechSynthesis = speech;
globalThis.SpeechSynthesisUtterance = FakeUtterance;

const SAMPLE = [
  { word: 'cat', syllables: 1 }, { word: 'dog', syllables: 1 },
  { word: 'sun', syllables: 1 }, { word: 'book', syllables: 1 },
  { word: 'water', syllables: 2 }, { word: 'apple', syllables: 2 },
  { word: 'pencil', syllables: 2 }, { word: 'rabbit', syllables: 2 },
  { word: 'elephant', syllables: 3 }, { word: 'banana', syllables: 3 },
  { word: 'umbrella', syllables: 3 }, { word: 'computer', syllables: 3 },
];
const opts = () => ({
  words: SAMPLE, bpm: 120, loopCount: 1, leadEnabled: true, followEnabled: true,
  bgmId: 'sunny-bounce', bgmVolume: 50, leadVoice: '', followVoice: '',
});

// ---------- 逐拍驱动：整份词表完整播完 ----------
console.log('[beat-driven playback]');
{
  const frames = [];
  let ended = 0;
  const player = new Player({
    ...opts(),
    onFrame(f) { frames.push(f); },
    onEnd() { ended++; },
  });
  let now = 1000;
  player._now = () => now;
  player.build();
  player.play();
  ok(player.playing, 'play() 进入播放态');
  eq(player.timeline.totalBeats, 64, '12 词样本理论总拍数 64');
  eq(player.timeline.beatTimeline.length, 64, '播放器可用的逐拍映射长度 64');
  eq(player._voiceQueue.length, 24, '12 条条目各排 2 次朗读（领读 + 跟读）');
  eq(player._voiceTimers.size, 24, '24 个朗读定时器已挂起');
  ok(!!player._uiTimer, '节拍定时器已挂起');

  clearTimeout(player._uiTimer);
  const t0 = player.t0;
  for (let b = 0; b < player.timeline.totalBeats; b++) {
    now = t0 + b * 500 + 10;
    clearTimeout(player._uiTimer);
    player._tick();
  }
  eq(frames.length, 64, '按拍驱动产生 64 帧（不为 24 个音节事件提前停止）');
  eq(frames[0].currentIndex, 0, '第 1 拍第 1 词');
  eq(frames[31].currentIndex, 7, '第 32 拍仍是第 8 词');
  eq(frames[32].currentIndex, 8, '第 33 拍进入第 9 词');
  eq(frames[63].currentIndex, 11, '第 64 拍是最后一个词');
  eq(frames[63].isSyllable, false, '末拍是补白拍但仍属播放时长');
  eq(frames[63].currentSyllableIndex, 2, '补白拍沿用最后音节');
  eq(ended, 0, '第 64 拍尚未触发结束');

  now = t0 + 64 * 500 + 1;
  player._tick();
  eq(ended, 1, '第 65 拍时刻触发 onEnd（时长 = 64 拍 × 0.5s）');
  eq(player.playing, false, '自然结束后停止播放');
  eq(player._voiceTimers.size, 0, '自然结束清理朗读定时器');
}

// ---------- pause / resume / stop 清理 ----------
console.log('[pause/resume/stop cleanup]');
{
  speech.cancels = 0;
  const player = new Player(opts());
  player.build();
  player.play();
  eq(player._voiceTimers.size, 24, '播放中 24 个朗读定时器');

  player.pause();
  eq(player.paused, true, 'pause() 进入暂停');
  eq(player._voiceTimers.size, 0, '暂停清空全部朗读定时器');
  eq(player._uiTimer, null, '暂停清空节拍定时器');
  eq(speech.cancels, 1, '暂停取消当前朗读');

  player.resume();
  eq(player.paused, false, 'resume() 恢复播放');
  eq(player._voiceTimers.size, 24, '恢复补齐暂停点之后的朗读条目');
  ok(!!player._uiTimer, '恢复重新挂起节拍定时器');
  ok(player._voiceQueue.every(item => !item.done), '恢复本身不会把条目标记为已读');

  // 模拟已朗读过 1 条：恢复不得重复补排
  player.pause();
  player._voiceQueue[0].done = true;
  player.resume();
  eq(player._voiceTimers.size, 23, '已朗读条目不重复触发（23 条待读）');

  player.stop();
  eq(player.playing, false, 'stop() 停止播放');
  eq(player.paused, false, 'stop() 复位暂停态');
  eq(player._voiceTimers.size, 0, '停止清空全部朗读定时器');
  eq(player._uiTimer, null, '停止清空节拍定时器');
  eq(player._voiceQueue.length, 0, '停止清空朗读队列');
  eq(player.timeline, null, '停止清空时间轴');
  eq(player.bgm, null, '停止关闭 BGM 引擎');
  eq(player.audioCtx, null, '停止关闭 AudioContext');
  ok(speech.cancels >= 3, '暂停/停止均取消朗读，无残留朗读');
}

// ---------- 循环次数影响完整时长 ----------
console.log('[loop duration]');
{
  const frames = [];
  let ended = 0;
  const player = new Player({ ...opts(), loopCount: 2, onFrame(f) { frames.push(f); }, onEnd() { ended++; } });
  let now = 0;
  player._now = () => now;
  player.build();
  player.play();
  clearTimeout(player._uiTimer);
  const t0 = player.t0;
  for (let b = 0; b < player.timeline.totalBeats; b++) {
    now = t0 + b * 500 + 10;
    clearTimeout(player._uiTimer);
    player._tick();
  }
  eq(player.timeline.totalBeats, 128, '循环 2 遍总拍数 128');
  eq(frames.length, 128, '循环 2 遍完整驱动 128 帧');
  eq(frames[0].currentIndex, 0, '第 1 遍第 1 词');
  eq(frames[64].currentIndex, 0, '第 2 遍重新从第 1 词开始');
  eq(frames[127].currentIndex, 11, '末拍为第 2 遍最后一个词');
  now = t0 + 128 * 500 + 1;
  player._tick();
  eq(ended, 1, '循环 2 遍在 128 拍后自然结束');
}

// ---------- 跟读开关：队列只排领读，时长缩短 ----------
console.log('[follow toggle]');
{
  const frames = [];
  let ended = 0;
  const player = new Player({ ...opts(), followEnabled: false, onFrame(f) { frames.push(f); }, onEnd() { ended++; } });
  let now = 0;
  player._now = () => now;
  player.build();
  player.play();
  eq(player.timeline.totalBeats, 32, '跟读关闭：12 词样本总拍数 = 32');
  eq(player._voiceQueue.length, 12, '跟读关闭：12 条各排 1 次领读朗读');
  ok(player._voiceQueue.every(i => i.role === 'male'), '跟读关闭：朗读队列全部为领读');
  clearTimeout(player._uiTimer);
  const t0 = player.t0;
  for (let b = 0; b < player.timeline.totalBeats; b++) {
    now = t0 + b * 500 + 10;
    clearTimeout(player._uiTimer);
    player._tick();
  }
  eq(frames.length, 32, '跟读关闭：完整驱动 32 帧');
  eq(frames.every(f => f.role === 'male'), true, '跟读关闭：所有帧 role = male');
  ok(frames.every(f => Array.isArray(f.entryCells) && f.entryCells.length > 0), 'onFrame 携带条目格位表');
  now = t0 + 32 * 500 + 1;
  player._tick();
  eq(ended, 1, '跟读关闭：32 拍后自然结束');
}

// 还原全局
if (hadWindow) globalThis.window = undefined; else delete globalThis.window;
if (hadSpeech) globalThis.speechSynthesis = undefined; else delete globalThis.speechSynthesis;
if (hadUtterance) globalThis.SpeechSynthesisUtterance = undefined; else delete globalThis.SpeechSynthesisUtterance;

console.log(`\nplayer.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
