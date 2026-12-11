// 播放器单元测试：node tests/player.test.js
// P1.5：音频事件驱动时钟（可注入假 utterance）+ 开关语义（拍数不变）+ 暂停/停止清理。
import { Player } from '../src/play/player.js';
import { COUNTDOWN_BEATS } from '../src/beat/engine.js';

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('  x FAIL: ' + msg); } }
function safe(v) { try { return JSON.stringify(v); } catch (e) { return String(v); } }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${safe(a)}, want ${safe(b)})`); }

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
class FakeUtterance {
  constructor(text) { this.text = text; this.onstart = null; this.onend = null; this.onerror = null; }
}
const speech = {
  spoken: [], cancels: 0,
  getVoices: () => [],
  speak(u) { this.spoken.push(u); },
  cancel() { this.cancels++; },
  pause() {}, resume() {},
};
const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
const hadSpeech = Object.prototype.hasOwnProperty.call(globalThis, 'speechSynthesis');
const hadUtterance = Object.prototype.hasOwnProperty.call(globalThis, 'SpeechSynthesisUtterance');
globalThis.window = { AudioContext: FakeAudioContext, speechSynthesis: speech };
globalThis.speechSynthesis = speech;
globalThis.SpeechSynthesisUtterance = FakeUtterance;

const BEAT_MS = 500; // 120 BPM
let now = 1000;
function advance(ms) { now += ms; }
function step(player) {
  advance(BEAT_MS);
  if (player._beatTimer) { clearTimeout(player._beatTimer); player._beatTimer = null; }
  player._tick();
}
function lastUtterance() { return speech.spoken[speech.spoken.length - 1]; }

const SAMPLE = [
  { word: 'cat', syllables: 1 },        // 4 拍：领读 2 + 跟读 2
  { word: 'banana', syllables: 3 },     // 8 拍：领读 4 + 跟读 4
];
const opts = (extra = {}) => ({
  words: SAMPLE, bpm: 120, loopCount: 1, leadEnabled: true, followEnabled: true,
  bgmId: 'sunny-bounce', bgmVolume: 50, leadVoice: '', followVoice: '',
  utteranceFactory: text => new FakeUtterance(text),
  ...extra,
});

function freshPlayer(extra = {}) {
  const frames = [];
  let ended = 0;
  const player = new Player({
    ...opts(extra),
    onFrame(f) { frames.push(f); },
    onEnd() { ended++; },
  });
  return { player, frames, endedRef: () => ended };
}

// ---------- 倒计时 + 音频驱动时钟 ----------
console.log('[countdown + audio-driven clock]');
{
  speech.spoken = []; speech.cancels = 0;
  const { player, frames } = freshPlayer();
  let now0 = now;
  player._now = () => now;
  player.build();
  player.play();

  // 倒计时 3 拍：画面推进但无朗读 utterance
  ok(player.timeline.entries.length === 2, '时间轴含 2 个条目');
  eq(frames[0].phase, 'countdown', '首帧为倒计时');
  eq(frames[0].countdown, COUNTDOWN_BEATS, '倒计时从 3 开始');
  for (let b = 0; b < COUNTDOWN_BEATS - 1; b++) step(player);
  ok(speech.spoken.length === 0, '倒计时阶段不发起朗读');
  eq(frames.filter(f => f.phase === 'countdown').length, COUNTDOWN_BEATS, '倒计时帧推进');
  step(player); // 第 3 拍 → 倒计时结束，发起领读

  // 领读 utterance 已创建，但画面不得早于 onstart
  ok(speech.spoken.length === 1 && speech.spoken[0].text === 'cat', '倒计时结束发起领读朗读（cat）');
  ok(!frames.some(f => f.phase === 'lead'), '音频开始前画面无领读帧（不早于声音）');

  const uLead = lastUtterance();
  uLead.onstart(); // 第 1 拍与音频 onstart 同步发生
  eq(frames[frames.length - 1].phase, 'lead', 'onstart 后立即出现领读帧');
  eq(frames[frames.length - 1].currentSyllableIndex, 0, '领读第 1 拍点亮第 1 单元');
  eq(frames[frames.length - 1].role, 'male', '领读 role = male');

  // 音频在拍内结束 → 领读不拉伸，拍 2 走完进入跟读
  uLead.onend();
  step(player);
  ok(frames.filter(f => f.phase === 'lead' && f.currentIndex === 0).length === 2, 'cat 领读 2 拍（无拉伸）');

  // 跟读在领读结束后才开始：新 utterance
  ok(speech.spoken.length === 2 && speech.spoken[1].text === 'cat', '跟读在领读结束后开始（cat）');
  const uFollow = lastUtterance();
  ok(frames.filter(f => f.phase === 'follow').length === 0, '跟读音频开始前无跟读帧');
  uFollow.onstart();
  uFollow.onend();
  step(player); // 跟读第 2 拍（音频已结束 → 拍走完进入下一条目领读，无倒计时帧）
  eq(player._entryIdx, 1, '进入第 2 条目');
  eq(player._phase, 'lead', 'banana 直接进入领读（无倒计时）');
  ok(!frames.some(f => f.phase === 'countdown' && f.currentIndex === 1), '词与词之间无倒计时帧');

  // banana：领读 4 拍（音频在拍内结束）→ 跟读 4 拍 → 结束（无倒计时）
  const uLead2 = lastUtterance();
  uLead2.onstart();
  uLead2.onend();
  for (let b = 1; b < 4; b++) step(player); // 领读 2–4 拍（音频已结束）
  ok(speech.spoken.some(u => u.text === 'banana'), 'banana 朗读已发起');
  const uFollow2 = lastUtterance(); // banana 跟读 utterance（领读结束后才创建）
  uFollow2.onstart();
  uFollow2.onend();
  for (let b = 1; b < 4; b++) step(player); // 跟读 2–4 拍 → 自然结束
  eq(player.playing, false, '全部条目播完后自然停止');
  eq(player._beatTimer, null, '自然结束清理节拍定时器');
  eq(player._safetyTimer, null, '自然结束清理兜底定时器');
}

// ---------- 音频超长：自动拉伸 ≤1.5×，不提前进下一词 ----------
console.log('[audio longer than beats: stretch <= 1.5x]');
{
  speech.spoken = [];
  const { player, frames } = freshPlayer();
  player._now = () => now;
  player.build();
  player.play();
  for (let b = 0; b < COUNTDOWN_BEATS; b++) step(player);
  const uLead = lastUtterance();
  uLead.onstart();          // cat 领读拍 1
  step(player);             // 拍 2 = 领读原分配拍数走完，音频未结束 → 拉伸
  ok(frames[frames.length - 1].currentIndex === 0, '拉伸期间画面仍在当前词');
  ok(player._phaseBeats === 3, `cat 领读拉伸 2 → 3 拍（≤1.5×）(got ${player._phaseBeats})`);
  step(player);             // 拉伸拍 3：仍未结束 → 等待模式
  ok(frames[frames.length - 1].currentIndex === 0, '等待 onend 期间画面不进入下一词');
  ok(speech.spoken.length === 1, '等待期间不发起跟读/下一词朗读');
  uLead.onend();            // 音频结束 → 才进入跟读
  ok(speech.spoken.length === 2 && speech.spoken[1].text === 'cat', 'onend 后才开始跟读');
  // 跟读也超长：2 → 3 拍，同样等待
  const uFollow = lastUtterance();
  uFollow.onstart();
  step(player);
  step(player);
  ok(player._phaseBeats === 3, 'cat 跟读同样拉伸 ≤1.5×');
  step(player);
  ok(frames[frames.length - 1].currentIndex === 0, '跟读等待期间画面不进下一词');
  uFollow.onend();
  eq(player._entryIdx, 1, 'onend 后进入 banana');
  player.stop();
}

// ---------- 跟读开关语义：只无声音，拍数/点亮不变 ----------
console.log('[follow toggle semantics]');
{
  const countBeats = frames => frames.filter(f => f.phase === 'lead' || f.phase === 'follow').length;
  // 基准：全开
  speech.spoken = [];
  const a = freshPlayer();
  a.player._now = () => now;
  a.player.build();
  a.player.play();
  // 逐条目驱动（音频都在拍内结束：onend 在倒数第 2 拍）
  // 倒计时只在整段开始一次（首个条目前）
  for (let b = 0; b < COUNTDOWN_BEATS; b++) step(a.player);
  const drive = (player, leadBeats, followBeats) => {
    // 音频在拍内结束（onstart 后立刻 onend）→ 不拉伸；逐拍驱动到本场结束
    const ul = lastUtterance();
    ul.onstart();
    ul.onend();
    for (let b = 1; b < leadBeats; b++) step(player); // 领读 2..n（末拍触发进入跟读/下一词）
    if (player.followEnabled) {
      const uf = lastUtterance();
      uf.onstart();
      uf.onend();
      for (let b = 1; b < followBeats; b++) step(player); // 跟读 2..n
    } else {
      // 跟读关闭：跟读第 1 拍已在领读末拍静默推进，这里补足剩余拍
      for (let b = 1; b < followBeats; b++) step(player);
    }
  };
  drive(a.player, 2, 2);
  drive(a.player, 4, 4);
  eq(a.player.playing, false, '全开：2 条目播完自然结束');
  const beatsOn = countBeats(a.frames);
  const textsOn = a.frames.filter(f => f.phase === 'lead' || f.phase === 'follow').map(f => `${f.currentIndex}:${f.phase}:${f.currentSyllableIndex}`).join('|');

  speech.spoken = []; speech.cancels = 0;
  const b = freshPlayer({ followEnabled: false });
  b.player._now = () => now;
  b.player.build();
  b.player.play();
  for (let i = 0; i < COUNTDOWN_BEATS; i++) step(b.player);
  drive(b.player, 2, 2);
  drive(b.player, 4, 4);
  eq(b.player.playing, false, '跟读关：2 条目播完自然结束（时长结构不变）');
  const beatsOff = countBeats(b.frames);
  const textsOff = b.frames.filter(f => f.phase === 'lead' || f.phase === 'follow').map(f => `${f.currentIndex}:${f.phase}:${f.currentSyllableIndex}`).join('|');
  eq(beatsOff, beatsOn, '跟读关：领读+跟读拍数与全开完全一致（64 拍结构不变）');
  eq(textsOff, textsOn, '跟读关：帧序列（点亮/序号/场）与全开一致');
  // 声音差异：跟读 utterance 不发起（每条目只朗读一次）
  eq(b.frames.filter(f => f.phase === 'follow').length > 0, true, '跟读关：跟读画面场仍推进');
  ok(b.player._followEnabled === false || b.player.followEnabled === false, '跟读关：播放器开关生效');
  // 跟读场没有真实 utterance：voice 阶段直接推进（无 speak 等待）
  eq(speech.spoken.length, 2, '跟读关：只有 2 次领读朗读');
  ok(b.frames.filter(f => f.phase === 'follow' && f.role === 'female').length > 0, '跟读关：跟读帧 role=female（画面语义不变）');
}

// ---------- 领读开关：跟读自动取消（声音层），画面节拍照常 ----------
console.log('[lead toggle semantics]');
{
  speech.spoken = [];
  const { player, frames } = freshPlayer({ leadEnabled: false, followEnabled: false });
  player._now = () => now;
  player.build();
  player.play();
  for (let b = 0; b < COUNTDOWN_BEATS; b++) step(player);
  // 静默场无音频可等：领读拍 1 立即推进，无 utterance
  ok(frames[frames.length - 1].phase === 'lead' && frames[frames.length - 1].role === 'male', '领读关：画面节拍照常推进（role=male）');
  ok(speech.spoken.length === 0, '领读关：不发起任何朗读');
  step(player); // 领读拍 2 → 跟读场静默推进
  ok(frames[frames.length - 1].phase === 'follow' && frames[frames.length - 1].role === 'female', '领读关：跟读场照常推进（无声音）');
  ok(frames.filter(f => f.phase === 'follow').length >= 1, '跟读场帧存在');
  player.stop();
  ok(speech.spoken.length === 0, '领读关：全程无朗读');
}

// ---------- 实时开关切换（播放中） ----------
console.log('[live toggle mid-play]');
{
  speech.spoken = [];
  const { player, frames } = freshPlayer();
  player._now = () => now;
  player.build();
  player.play();
  for (let b = 0; b < COUNTDOWN_BEATS; b++) step(player);
  const uLead = lastUtterance();
  uLead.onstart();
  uLead.onend();
  step(player); // 领读末拍 → 跟读开始
  ok(player._phase === 'follow', '进入跟读场');
  const uFollow = lastUtterance();
  uFollow.onstart();
  // 播放中关闭跟读：当前场不受影响，下一场起无跟读声音（拍数不变）
  player.setFollowEnabled(false);
  step(player);
  uFollow.onend();
  step(player); // 跟读末拍 → 直接进入下一条目领读（无倒计时）
  eq(player._phase, 'lead', '实时关跟读后正常进入下一条目领读');
  ok(speech.spoken.some(u => u.text === 'banana'), '领读不受跟读开关影响（banana 领读朗读已发起）');
  const uLead2 = lastUtterance();
  uLead2.onstart();
  uLead2.onend();
  for (let b = 1; b < 4; b++) step(player); // banana 领读 2..4 → 跟读场（静默推进）
  eq(player._phase, 'follow', 'banana 跟读场照常推进（画面语义不变）');
  const roleFrames = frames.filter(f => f.phase === 'follow');
  ok(roleFrames.length > 0 && roleFrames.every(f => f.role === 'female'), '实时关跟读：跟读帧仍为 female（点亮不变）');
  const nSpoken2 = speech.spoken.length;
  step(player);
  eq(speech.spoken.length, nSpoken2, '实时关跟读：跟读场无新朗读');
  player.stop();
}

// ---------- 暂停/恢复/停止清理 ----------
console.log('[pause/resume/stop cleanup]');
{
  speech.spoken = []; speech.cancels = 0;
  const { player, frames } = freshPlayer();
  player._now = () => now;
  player.build();
  player.play();
  for (let b = 0; b < COUNTDOWN_BEATS; b++) step(player);
  const uLead = lastUtterance();
  uLead.onstart();
  step(player);

  player.pause();
  eq(player.paused, true, 'pause() 进入暂停');
  eq(player._beatTimer, null, '暂停清空节拍定时器');
  eq(speech.cancels, 1, '暂停取消当前朗读');
  const leadFrames0 = frames.filter(f => f.phase === 'lead').length;

  player.resume();
  eq(player.paused, false, 'resume() 恢复播放');
  eq(speech.spoken.length, 2, '恢复重播当前场（新的领读 utterance）');
  const uLead2 = lastUtterance();
  uLead2.onstart();
  ok(frames.filter(f => f.phase === 'lead').length > leadFrames0, '恢复后本场节拍重新推进');

  player.stop();
  eq(player.playing, false, 'stop() 停止播放');
  eq(player._beatTimer, null, '停止清空节拍定时器');
  eq(player._safetyTimer, null, '停止清空兜底定时器');
  eq(player.timeline, null, '停止清空时间轴');
  eq(player.bgm, null, '停止关闭 BGM 引擎');
  eq(player.audioCtx, null, '停止关闭 AudioContext');
  ok(speech.cancels >= 2, '暂停/停止均取消朗读，无残留朗读');
}

// ---------- 循环：结束后重开倒计时 ----------
console.log('[loop: no countdown on restart]');
{
  speech.spoken = [];
  const TWO = [{ word: 'cat', syllables: 1 }, { word: 'banana', syllables: 3 }];
  const { player, frames } = freshPlayer({ words: TWO, loopCount: 2 });
  player._now = () => now;
  player.build();
  player.play();
  eq(player.timeline.totalBeats, 24, '循环 2 遍静态总拍数 = 24（12 拍 × 2）');
  const finishEntry = (leadBeats, followBeats) => {
    const ul = lastUtterance();
    ul.onstart();
    ul.onend();
    for (let b = 1; b < leadBeats; b++) step(player);
    const uf = lastUtterance();
    uf.onstart();
    uf.onend();
    for (let b = 1; b < followBeats; b++) step(player);
  };
  for (let b = 0; b < COUNTDOWN_BEATS; b++) step(player); // 整段开始的唯一倒计时
  const countdownFrames1 = frames.filter(f => f.phase === 'countdown').length;
  ok(countdownFrames1 >= COUNTDOWN_BEATS, '第 1 遍开始有倒计时帧');
  finishEntry(2, 2);
  finishEntry(4, 4);
  // 第 2 遍：直接进入第 1 条目领读，无倒计时
  eq(frames.filter(f => f.phase === 'countdown').length, countdownFrames1, '循环第 2 遍不再倒计时（倒计时帧数不变）');
  ok(player._phase === 'lead' && player._entryIdx === 2 && player._loop === 1, '第 2 遍从第 1 条目领读直接开始（flat entries 续播，无倒计时）');
  ok(speech.spoken.length >= 5, '第 2 遍第 1 条目领读朗读已发起（连续播放）');
  player.stop();
}

// ---------- 倒计时恰好 1 次：N=3 词 1 遍 ----------
console.log('[countdown exactly once]');
{
  speech.spoken = [];
  const THREE = [{ word: 'cat', syllables: 1 }, { word: 'dog', syllables: 1 }, { word: 'sun', syllables: 1 }];
  const { player, frames } = freshPlayer({ words: THREE, loopCount: 1 });
  player._now = () => now;
  player.build();
  player.play();
  const countdownFrames = () => frames.filter(f => f.phase === 'countdown');
  ok(countdownFrames().length > 0, '整段开始有倒计时');
  ok(countdownFrames().every(f => f.currentIndex === 0), '倒计时只属于第 1 个词（整段开始）');
  for (let b = 0; b < COUNTDOWN_BEATS; b++) step(player);
  const cdCount = countdownFrames().length;
  eq(cdCount, COUNTDOWN_BEATS + 1, `倒计时事件恰好 1 次（初始帧 + 3 拍 = 4 帧，got ${cdCount}）`);
  // 第 1 词
  let ul = lastUtterance();
  ul.onstart(); ul.onend();
  for (let b = 1; b < 2; b++) step(player);
  const uf = lastUtterance();
  uf.onstart(); uf.onend();
  step(player);
  // 第 2 词：开始即领读（无倒计时帧），首帧直接是领读
  eq(countdownFrames().length, cdCount, '第 2 词前无倒计时');
  ul = lastUtterance();
  ul.onstart();
  const first2 = frames.find(f => f.currentIndex === 1);
  ok(first2 && first2.phase === 'lead', '第 2 词首帧直接是领读');
  ul.onend();
  for (let b = 1; b < 2; b++) step(player);
  const uf2 = lastUtterance();
  uf2.onstart(); uf2.onend();
  step(player);
  // 第 3 词：开始即领读
  eq(countdownFrames().length, cdCount, '第 3 词前无倒计时');
  ul = lastUtterance();
  ul.onstart();
  const first3 = frames.find(f => f.currentIndex === 2);
  ok(first3 && first3.phase === 'lead', '第 3 词首帧直接是领读');
  ul.onend();
  for (let b = 1; b < 2; b++) step(player);
  const uf3 = lastUtterance();
  uf3.onstart(); uf3.onend();
  step(player);
  eq(player.playing, false, '3 词 1 遍自然结束');
  eq(countdownFrames().length, COUNTDOWN_BEATS + 1, `全程倒计时事件恰好 1 次（got ${countdownFrames().length}）`);
}

// ---------- 暂停/继续不重新倒计时 ----------
console.log('[pause/resume: no re-countdown]');
{
  speech.spoken = [];
  const { player, frames } = freshPlayer();
  player._now = () => now;
  player.build();
  player.play();
  for (let b = 0; b < COUNTDOWN_BEATS; b++) step(player);
  const cdBefore = frames.filter(f => f.phase === 'countdown').length;
  const ul = lastUtterance();
  ul.onstart();
  step(player);
  player.pause();
  player.resume();
  const cdAfter = frames.filter(f => f.phase === 'countdown').length;
  eq(cdAfter, cdBefore, '暂停/继续后无新倒计时（倒计时帧数不变）');
  eq(player._phase, 'lead', '恢复直接回到领读场（不重新倒计时）');
  player.stop();
}


// 还原全局
if (hadWindow) globalThis.window = undefined; else delete globalThis.window;
if (hadSpeech) globalThis.speechSynthesis = undefined; else delete globalThis.speechSynthesis;
if (hadUtterance) globalThis.SpeechSynthesisUtterance = undefined; else delete globalThis.SpeechSynthesisUtterance;

console.log(`\nplayer.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
