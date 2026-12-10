// BGM 序列器 / 循环点 / 音量门控 / 0% 关闭：node tests/bgm.test.js
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  BGM_TRACKS, getTrack, buildSequence, planCycle, loopSeconds,
  bgmOutputGain, setBgmGain, makeImpulseResponse, BgmEngine,
} from '../src/bgm.js';

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('  x FAIL: ' + msg); } }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

console.log('[tracks]');
eq(BGM_TRACKS.length, 6, '6 首程序化曲目');
eq(new Set(BGM_TRACKS.map(t => t.id)).size, 6, '曲目 id 唯一');
BGM_TRACKS.forEach(t => {
  ok(Number.isFinite(t.loopStart) && Number.isFinite(t.loopEnd) && t.loopEnd > t.loopStart, `${t.name} 循环点合法`);
  ok(t.bpm >= 60 && t.bpm <= 200, `${t.name} BPM 合法`);
  ok(t.melody.length + t.bass.length + t.drums.length > 8, `${t.name} 有足够音符`);
  ok(t.effects && t.effects.filter > 0 && t.effects.delay > 0 && t.effects.reverb > 0, `${t.name} 有效果链参数`);
});
eq(getTrack('not-exist').id, BGM_TRACKS[0].id, '未知 id 回退第一首');

console.log('[sequencer]');
BGM_TRACKS.forEach(t => {
  const seq = buildSequence(t);
  ok(seq.length > 10, `${t.name} 序列展开事件数充足`);
  ok(seq.every(e => e.beat >= t.loopStart && e.beat < t.loopEnd), `${t.name} 事件落在循环区间内`);
  ok(seq.every(e => e.beat + e.dur <= t.loopEnd + 1e-9), `${t.name} 事件不跨过 loopEnd`);
  ok(seq.every(e => Number.isFinite(e.freq) && e.freq > 0 && Number.isFinite(e.gain) && e.gain > 0), `${t.name} 频率/增益有限正数`);
  ok(seq.every((e, i) => i === 0 || seq[i - 1].beat <= e.beat), `${t.name} 事件按拍排序`);
  eq(JSON.stringify(seq), JSON.stringify(buildSequence(t)), `${t.name} 序列确定性`);
  ok(seq.some(e => e.beat === t.loopStart), `${t.name} 循环起点有音符（无缝衔接）`);
});

console.log('[loop points]');
const track = getTrack('sunny-bounce');
const spb = 60 / track.bpm;
const c0 = planCycle(track, 0, spb, 1);
const c1 = planCycle(track, 1, spb, 1);
eq(c0[0].time, 1, '第 0 循环从 startTime 开始');
ok(Math.abs((c1[0].time - c0[0].time) - loopSeconds(track, spb)) < 1e-9, '相邻循环起点间隔 = 循环长度');
ok(c1.every(e => e.time >= c0[c0.length - 1].time - 1e-9), '下一循环不早于上一循环末尾');
ok(Math.abs(loopSeconds(track, spb) - (track.loopEnd - track.loopStart) * spb) < 1e-9, '循环秒数 = 循环拍数 × 每拍秒数');
const c2 = planCycle(track, 2, spb, 1);
ok(Math.abs((c2[0].time - c1[0].time) - (c1[0].time - c0[0].time)) < 1e-9, '多循环周期等长（可无限续接）');

console.log('[volume gate]');
eq(bgmOutputGain(0), 0, '0% 音量门控关闭');
eq(bgmOutputGain(-20), 0, '负音量关闭');
eq(bgmOutputGain(NaN), 0, '非法音量关闭');
eq(bgmOutputGain(100, { base: 0.4 }), 0.4, '100% = 基础电平');
ok(Math.abs(bgmOutputGain(50, { base: 0.4 }) - 0.2) < 1e-9, '50% 线性映射');
eq(bgmOutputGain(80, { enabled: false }), 0, 'enabled=false 关闭');
function fakeParam() {
  return { value: 0, calls: [], setValueAtTime(v, t) { this.value = v; this.calls.push(['set', v, t]); },
    setTargetAtTime(v, t, c) { this.value = v; this.calls.push(['target', v, t, c]); },
    exponentialRampToValueAtTime(v, t) { this.value = v; this.calls.push(['ramp', v, t]); } };
}
{
  const p = fakeParam();
  eq(setBgmGain(p, 50, { base: 0.3, now: 2 }), 0.15, 'setBgmGain 返回目标增益');
  eq(p.calls[0][0], 'target', '非零音量平滑过渡');
  eq(p.calls[0][2], 2, '使用当前 AudioContext 时间');
  const p0 = fakeParam();
  setBgmGain(p0, 0, { base: 0.3, now: 3 });
  eq(p0.value, 0, '0% 立即置零');
  eq(p0.calls[0][0], 'set', '0% 使用 setValueAtTime（无残留尾音）');
}

console.log('[browser engine with fake AudioContext]');
function fakeCtx() {
  const starts = [];
  const param = fakeParam;
  const node = extra => ({ connect() { return this; }, disconnect() {}, ...extra });
  return {
    currentTime: 0, sampleRate: 8000, destination: node({}), starts,
    createGain: () => node({ gain: param() }),
    createOscillator: () => node({ frequency: param(), type: '', start(t) { starts.push(t); }, stop() {} }),
    createBiquadFilter: () => node({ type: '', frequency: param() }),
    createDelay: () => node({ delayTime: param() }),
    createConvolver: () => node({ buffer: null }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
  };
}
{
  const ctx = fakeCtx();
  const engine = new BgmEngine({ ctx, trackId: 'sunny-bounce', volume: 50, bpm: 120 });
  ok(engine.master.gain.value > 0 && engine.master.gain.value < 0.3, '引擎初始音量 = 50% 门控');
  ok(!!engine.convolver.buffer, '混响脉冲响应由程序生成');
  engine.start(0);
  ok(ctx.starts.length > 0, 'start() 排入振荡器事件');
  ok(ctx.starts.every(t => t >= 0), '振荡器起始时间非负');
  engine.setVolume(0);
  eq(engine.master.gain.value, 0, '播放中拖到 0% 立即静音');
  engine.setVolume(100);
  ok(engine.master.gain.value > 0, '播放中拖回非零恢复音量');
  engine.setTrack('cosmic-pulse');
  eq(engine.track.id, 'cosmic-pulse', '播放中换曲生效');
  ok(engine.cycle <= 1, '换曲后从新循环起点重新调度');
  engine.stop();
  eq(engine.playing, false, 'stop() 停止调度');
  eq(engine.master.gain.value, 0, 'stop() 关闭输出');
}

console.log('[no external audio]');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(path.join(root, 'src/bgm.js'), 'utf8');
ok(!/\.(mp3|wav|ogg)\b|https?:\/\//i.test(src), 'BGM 源码不含音频文件或外部 URL');

console.log(`\nbgm.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
