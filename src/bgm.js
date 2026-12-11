// 程序化背景音乐：振荡器 + 序列器 + 效果链，全部在浏览器内实时合成。
// 不使用任何音频文件、外部 URL 或第三方音频服务；每首曲子定义 loopStart/loopEnd 循环区间。
// 纯函数部分（序列展开、循环排程、音量门控）可在 node 下直接测试。

export const BGM_TRACKS = [
  {
    id: 'sunny-bounce', name: '阳光跳跃', desc: '明亮木琴 · 轻快跳音', bpm: 120,
    loopStart: 0, loopEnd: 8, root: 60, wave: 'triangle',
    scale: [0, 2, 4, 7, 9, 12],
    melody: [[0, 0, 0.5], [0.5, 2, 0.5], [1, 4, 0.5], [1.5, 2, 0.5], [2, 3, 1], [3, 1, 1], [4, 5, 0.5], [4.5, 4, 0.5], [5, 2, 1], [6, 1, 0.5], [6.5, 3, 0.5], [7, 0, 1]],
    bass: [[0, 0, 1], [2, 0, 1], [4, 1, 1], [6, 0, 1]],
    drums: [[0, 'kick'], [1, 'hat'], [2, 'snare'], [3, 'hat'], [4, 'kick'], [5, 'hat'], [6, 'snare'], [7, 'hat']],
    effects: { filter: 5200, delay: 0.16, feedback: 0.18, reverb: 0.12, level: 0.3 },
  },
  {
    id: 'cosmic-pulse', name: '星际律动', desc: '电子合成器 · 太空脉冲', bpm: 132,
    loopStart: 0, loopEnd: 12, root: 62, wave: 'sawtooth',
    scale: [0, 3, 5, 7, 10, 12],
    melody: [[0, 0, 1], [1, 2, 0.5], [1.5, 3, 0.5], [2, 4, 1], [3, 2, 1], [4, 5, 1], [5, 3, 1], [6, 1, 0.5], [6.5, 4, 0.5], [7, 2, 1], [8, 0, 1], [9, 3, 1], [10, 4, 0.5], [10.5, 2, 0.5], [11, 1, 1]],
    bass: [[0, 0, 2], [2, 2, 2], [4, 1, 2], [6, 3, 2], [8, 0, 2], [10, 2, 2]],
    drums: [[0, 'kick'], [1.5, 'hat'], [3, 'snare'], [4.5, 'hat'], [6, 'kick'], [7.5, 'hat'], [9, 'snare'], [10.5, 'hat']],
    effects: { filter: 3600, delay: 0.28, feedback: 0.32, reverb: 0.2, level: 0.26 },
  },
  {
    id: 'gentle-morning', name: '温柔晨读', desc: '柔和铺底 · 晨光氛围', bpm: 96,
    loopStart: 0, loopEnd: 8, root: 60, wave: 'sine',
    scale: [0, 2, 4, 7, 9, 12],
    melody: [[0, 0, 1], [1, 2, 1], [2, 4, 1.5], [3.5, 2, 0.5], [4, 3, 1], [5, 1, 1], [6, 2, 1], [7, 0, 1]],
    bass: [[0, 0, 2], [2, 1, 2], [4, 2, 2], [6, 0, 2]],
    drums: [[0, 'soft'], [2, 'hat'], [4, 'soft'], [6, 'hat']],
    effects: { filter: 2200, delay: 0.32, feedback: 0.24, reverb: 0.34, level: 0.24 },
  },
  {
    id: 'happy-beat', name: '欢乐节拍', desc: '拍手贝斯 · 派对律动', bpm: 138,
    loopStart: 0, loopEnd: 8, root: 64, wave: 'square',
    scale: [0, 2, 4, 5, 7, 9],
    melody: [[0, 0, 0.5], [0.5, 1, 0.5], [1, 3, 0.5], [1.5, 4, 0.5], [2, 2, 1], [3, 5, 1], [4, 4, 0.5], [4.5, 3, 0.5], [5, 1, 0.5], [5.5, 2, 0.5], [6, 0, 1], [7, 3, 1]],
    bass: [[0, 0, 1], [1, 0, 1], [2, 2, 1], [3, 2, 1], [4, 4, 1], [5, 4, 1], [6, 1, 1], [7, 1, 1]],
    drums: [[0, 'kick'], [0.5, 'hat'], [1, 'clap'], [2, 'kick'], [2.5, 'hat'], [3, 'clap'], [4, 'kick'], [4.5, 'hat'], [5, 'clap'], [6, 'kick'], [6.5, 'hat'], [7, 'clap']],
    effects: { filter: 4800, delay: 0.12, feedback: 0.14, reverb: 0.1, level: 0.26 },
  },
  {
    id: 'focus-mode', name: '专注模式', desc: 'Lo-Fi 铺底 · 稳定专注', bpm: 108,
    loopStart: 0, loopEnd: 16, root: 57, wave: 'triangle',
    scale: [0, 3, 5, 7, 10, 12],
    melody: [[0, 0, 2], [2, 2, 2], [4, 3, 2], [6, 2, 2], [8, 4, 2], [10, 3, 2], [12, 1, 2], [14, 0, 2]],
    bass: [[0, 0, 4], [4, 2, 4], [8, 1, 4], [12, 3, 4]],
    drums: [[0, 'soft'], [2, 'hat'], [4, 'kick'], [6, 'hat'], [8, 'soft'], [10, 'hat'], [12, 'kick'], [14, 'hat']],
    effects: { filter: 1800, delay: 0.22, feedback: 0.26, reverb: 0.3, level: 0.3 },
  },
  {
    id: 'primal-groove', name: '原始律动', desc: '芯片音色 · 原始节奏', bpm: 126,
    loopStart: 0, loopEnd: 12, root: 59, wave: 'square',
    scale: [0, 2, 3, 7, 10, 12],
    melody: [[0, 0, 0.5], [0.5, 2, 0.5], [1, 3, 1], [2, 1, 0.5], [2.5, 4, 0.5], [3, 2, 1], [4, 5, 0.5], [4.5, 3, 0.5], [5, 0, 1], [6, 2, 0.5], [6.5, 1, 0.5], [7, 4, 1], [8, 3, 1], [9, 5, 0.5], [9.5, 2, 0.5], [10, 1, 1], [11, 0, 1]],
    bass: [[0, 0, 2], [2, 1, 2], [4, 3, 2], [6, 0, 2], [8, 2, 2], [10, 1, 2]],
    drums: [[0, 'kick'], [1, 'hat'], [2, 'snare'], [3, 'hat'], [4, 'kick'], [5, 'hat'], [6, 'snare'], [7, 'hat'], [8, 'kick'], [9, 'hat'], [10, 'snare'], [11, 'hat']],
    effects: { filter: 3000, delay: 0.14, feedback: 0.2, reverb: 0.14, level: 0.25 },
  },
];

export function getTrack(id) {
  return BGM_TRACKS.find(t => t.id === id) || BGM_TRACKS[0];
}

/** MIDI 音高转频率（纯函数）。 */
export function midiToFreq(note) { return 440 * Math.pow(2, (note - 69) / 12); }

/**
 * 把曲谱展开为按拍排序的事件列表。beat 位于 [loopStart, loopEnd) 区间内。
 * 事件不跨过 loopEnd，保证循环点处没有重叠或空拍。
 */
export function buildSequence(track) {
  const t = track || BGM_TRACKS[0];
  const span = t.loopEnd - t.loopStart;
  const scale = t.scale || [0, 2, 4, 7, 9, 12];
  const out = [];
  const pushNote = (beat, degree, dur, group, factor, gain) => {
    const b = Math.max(0, Math.min(span - 0.01, beat));
    const d = Math.max(0.05, Math.min(span - b, dur));
    const note = (group === 'bass' ? t.root - 12 : t.root) + scale[((degree % scale.length) + scale.length) % scale.length];
    out.push({ beat: b, dur: d, freq: midiToFreq(note) * factor, gain, wave: t.wave, group });
  };
  (t.melody || []).forEach(([beat, degree, dur]) => pushNote(beat, degree, dur, 'melody', 1, 0.16));
  (t.bass || []).forEach(([beat, degree, dur]) => pushNote(beat, degree, dur, 'bass', 1, 0.2));
  (t.drums || []).forEach(([beat, type]) => {
    const b = Math.max(0, Math.min(span - 0.01, beat));
    const specs = {
      kick: { freq: 110, dur: 0.16, gain: 0.36, wave: 'sine' },
      snare: { freq: 190, dur: 0.12, gain: 0.16, wave: 'triangle' },
      hat: { freq: 4200, dur: 0.05, gain: 0.1, wave: 'square' },
      clap: { freq: 280, dur: 0.1, gain: 0.2, wave: 'triangle' },
      soft: { freq: 330, dur: 0.4, gain: 0.08, wave: 'sine' },
    };
    const s = specs[type] || specs.soft;
    out.push({ beat: b, dur: s.dur, freq: s.freq, gain: s.gain, wave: s.wave, group: 'drum' });
  });
  return out.sort((a, b) => a.beat - b.beat || a.group.localeCompare(b.group));
}

/** 计算第 cycle 个循环的所有事件绝对时间（毫秒无关，单位：秒）。 */
export function planCycle(track, cycle, secPerBeat, startTime) {
  const t = track || BGM_TRACKS[0];
  const loopBeats = t.loopEnd - t.loopStart;
  const cycleStart = startTime + cycle * loopBeats * secPerBeat;
  return buildSequence(t).map(ev => ({
    ...ev,
    time: cycleStart + (ev.beat - t.loopStart) * secPerBeat,
  }));
}

/** 循环周期长度（秒）——用于无缝衔接与测试。 */
export function loopSeconds(track, secPerBeat) {
  const t = track || BGM_TRACKS[0];
  return (t.loopEnd - t.loopStart) * secPerBeat;
}

/** 音量门控：0% 一定为 0；其它值线性映射到输出电平。 */
export function bgmOutputGain(volume, opts = {}) {
  const v = Number(volume);
  if (!Number.isFinite(v) || v <= 0 || opts.enabled === false) return 0;
  const base = Number.isFinite(opts.base) ? opts.base : 0.3;
  return Math.min(100, Math.max(0, v)) / 100 * base;
}

/** 把音量写入 AudioParam 风格对象（真实 AudioParam 与测试假对象均可）。 */
export function setBgmGain(param, volume, opts = {}) {
  const value = bgmOutputGain(volume, opts);
  if (!param) return value;
  const now = Number.isFinite(opts.now) ? opts.now : 0;
  if (typeof param.setValueAtTime === 'function' && (Number(volume) <= 0 || opts.immediate)) {
    param.setValueAtTime(value, now);
  } else if (typeof param.setTargetAtTime === 'function') {
    param.setTargetAtTime(value, now, 0.025);
  } else if ('value' in param) {
    param.value = value;
  }
  return value;
}

/** 用噪声衰减生成混响脉冲响应（纯程序生成，无音频文件）。 */
export function makeImpulseResponse(ctx, duration = 1.1, decay = 3.2) {
  if (!ctx || typeof ctx.createBuffer !== 'function') return null;
  const rate = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(rate * duration));
  const buf = ctx.createBuffer(2, len, rate);
  let seed = 0x9e3779b9;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) / 4294967296) * 2 - 1; };
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) data[i] = rnd() * Math.pow(1 - i / len, decay);
  }
  return buf;
}

/**
 * 浏览器端 BGM 引擎。由 Player 持有同一个 AudioContext；暂停通过 ctx.suspend 冻结时间轴。
 * 调度采用循环点前瞻：每个循环整段事件提前排入 Web Audio 时间轴，边界无空拍。
 */
export class BgmEngine {
  constructor({ ctx, destination, trackId, volume = 50, bpm = 120 }) {
    this.ctx = ctx;
    this.track = getTrack(trackId);
    this.volume = volume;
    this.bpm = bpm;
    this.playing = false;
    this.startTime = 0;
    this.cycle = 0;
    this.nodes = [];
    this.timer = null;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.voiceBus = ctx.createGain();
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = this.track.effects.filter;
    this.delay = ctx.createDelay(1);
    this.delay.delayTime.value = this.track.effects.delay;
    this.feedback = ctx.createGain();
    this.feedback.gain.value = this.track.effects.feedback;
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = makeImpulseResponse(ctx);
    this.wet = ctx.createGain();
    this.wet.gain.value = this.track.effects.reverb;

    this.voiceBus.connect(this.filter);
    this.filter.connect(this.master);
    this.filter.connect(this.delay);
    this.delay.connect(this.feedback);
    this.feedback.connect(this.delay);
    this.delay.connect(this.convolver);
    this.convolver.connect(this.wet);
    this.wet.connect(this.master);
    this.master.connect(destination || ctx.destination);
    this.setVolume(volume, true);
  }

  setVolume(volume, immediate = false) {
    this.volume = volume;
    setBgmGain(this.master.gain, volume, {
      base: this.track.effects.level, now: this.ctx.currentTime, immediate,
    });
  }

  setTrack(trackId) {
    const next = getTrack(trackId);
    if (next.id === this.track.id) return;
    this._clearNodes();
    this.track = next;
    this.filter.frequency.value = next.effects.filter;
    this.delay.delayTime.value = next.effects.delay;
    this.feedback.gain.value = next.effects.feedback;
    this.wet.gain.value = next.effects.reverb;
    this.setVolume(this.volume, true);
    if (this.playing) {
      this.cycle = 0;
      this.startTime = this.ctx.currentTime + 0.06;
      this._tick();
    }
  }

  start(startTime) {
    if (this.playing) return;
    this.playing = true;
    this.startTime = Number.isFinite(startTime) ? startTime : this.ctx.currentTime + 0.06;
    this.cycle = 0;
    this.timer = setInterval(() => this._tick(), 80);
    this._tick();
  }

  _tick() {
    if (!this.playing) return;
    const now = this.ctx.currentTime;
    const horizon = now + 0.35;
    const spb = 60 / this.bpm;
    let guard = 0;
    while (this.playing && guard++ < 6) {
      const cycleStart = this.startTime + this.cycle * loopSeconds(this.track, spb);
      if (cycleStart > horizon) break;
      planCycle(this.track, this.cycle, spb, this.startTime).forEach(ev => this._voice(ev, spb));
      this.cycle++;
    }
  }

  _voice(ev, spb) {
    const t = Math.max(this.ctx.currentTime, ev.time);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = ev.wave;
    osc.frequency.setValueAtTime(ev.freq, t);
    const dur = Math.max(0.04, ev.dur * spb);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, ev.gain), t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.voiceBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    this.nodes.push(osc);
  }

  _clearNodes() {
    this.nodes.forEach(n => { try { n.stop(); } catch (e) {} });
    this.nodes = [];
  }

  stop() {
    this.playing = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this._clearNodes();
    setBgmGain(this.master.gain, 0, { now: this.ctx.currentTime, immediate: true });
  }
}
