// 播放器：调度 beat engine 的输出，驱动 Web Audio 节拍音效 + SpeechSynthesis 朗读。
// 与 renderer 解耦：通过回调上报当前状态。

import { scheduleBeats, BPM_OPTIONS } from '../beat/engine.js';

/**
 * @param {object} opts
 *   words, bpm, loopCount, title, subtitle, themeId, bgImage, credit,
 *   leadEnabled (领读), followEnabled (跟读),
 *   onFrame({currentIndex, currentCell, currentSyllableIndex, ...}),
 *   onEnd()
 */
export class Player {
  constructor(opts) {
    this.opts = opts;
    this.audioCtx = null;
    this.timer = null;
    this.playing = false;
    this.paused = false;
    this.timeline = null;
    this.t0 = 0;
    this.pausedAt = 0;
    this._uiTimer = null;
  }

  ensureAudio() {
    if (!this.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.audioCtx = new AC();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') this.audioCtx.resume();
    return this.audioCtx;
  }

  build() {
    this.timeline = scheduleBeats(this.opts.words, {
      bpm: this.opts.bpm,
      loopCount: this.opts.loopCount,
    });
    return this.timeline;
  }

  play() {
    if (this.playing) return;
    this.ensureAudio();
    if (!this.timeline) this.build();
    const tl = this.timeline;
    const beatMs = tl.beatSec * 1000;
    this.playing = true;
    this.paused = false;
    this.t0 = performance.now() - this.pausedAt;

    // 用 Web Audio 精确调度所有节拍音（click 音：短促方波）
    const ctx = this.audioCtx;
    if (ctx) {
      const startTime = ctx.currentTime + 0.05;
      this._audioNodes = [];
      tl.timeline.forEach(ev => {
        // 声部开关各自独立：关闭的声部不调度任何声音（节拍音 + 朗读）
        const voiceOn = ev.role === 'male' ? this.opts.leadEnabled !== false : this.opts.followEnabled !== false;
        // 偶数拍（领读/male）低音，奇数拍（跟读/female）高音
        const t = startTime + ev.absoluteBeat * tl.beatSec;
        if (voiceOn) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = ev.role === 'male' ? 660 : 880;
          osc.type = 'square';
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.exponentialRampToValueAtTime(ev.role === 'male' ? 0.22 : 0.14, t + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
          osc.connect(gain).connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.14);
          this._audioNodes.push(osc);
        }
      });
      // 每个音节的第一个拍朗读单词（受声部开关独立控制）
      tl.entries.forEach(entry => {
        const first = entry.syllableBeats && entry.syllableBeats[0];
        const role = first ? first.role : 'male';
        const voiceOn = role === 'male' ? this.opts.leadEnabled !== false : this.opts.followEnabled !== false;
        if (!voiceOn) return;
        const t = startTime + entry.startBeat * tl.beatSec;
        const delay = Math.max(0, (t - ctx.currentTime) * 1000);
        setTimeout(() => this.speak(entry.word, role), delay);
      });
    }

    // UI 帧驱动（低精度定时器足够，视觉用）
    const tick = () => {
      if (!this.playing || this.paused) return;
      const elapsed = performance.now() - this.t0;
      const cur = Math.floor(elapsed / beatMs);
      const ev = tl.timeline[Math.min(cur, tl.timeline.length - 1)];
      if (cur >= tl.timeline.length) {
        this.stop();
        this.opts.onEnd && this.opts.onEnd();
        return;
      }
      this.opts.onFrame && this.opts.onFrame({
        currentIndex: ev.entryIndex,
        currentCell: ev.cell,
        currentSyllableIndex: ev.syllableIndex,
        role: ev.role,
        absoluteBeat: ev.absoluteBeat,
        word: ev.word,
      });
      this._uiTimer = setTimeout(tick, beatMs - (elapsed % beatMs));
    };
    tick();
  }

  speak(word, role) {
    const { leadEnabled, followEnabled } = this.opts;
    // 朗读声部跟随节拍声部：该词首拍属于哪个声部，就受哪个开关控制；
    // 关闭的声部不朗读（而不是让另一声部顶替）。
    if (role === 'male' && leadEnabled === false) return;
    if (role === 'female' && followEnabled === false) return;
    if (leadEnabled === false && followEnabled === false) return;
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(word);
    u.lang = 'en-US';
    u.rate = this.opts.bpm >= 140 ? 1.1 : 0.9;
    // 领读：默认音调（偏男声）；跟读：偏高音调（偏女声）
    u.pitch = role === 'female' ? 1.3 : 0.9;
    try { speechSynthesis.speak(u); } catch (e) { /* 忽略合成失败 */ }
  }

  pause() {
    if (!this.playing || this.paused) return;
    this.paused = true;
    this.pausedAt = performance.now() - this.t0;
    if (this._uiTimer) { clearTimeout(this._uiTimer); this._uiTimer = null; }
    try { speechSynthesis.pause(); } catch (e) {}
    if (this.audioCtx) this.audioCtx.suspend();
  }

  resume() {
    if (!this.playing || !this.paused) return;
    this.paused = false;
    this.t0 = performance.now() - this.pausedAt;
    if (this.audioCtx) this.audioCtx.resume();
    try { speechSynthesis.resume(); } catch (e) {}
    const beatMs = this.timeline.beatSec * 1000;
    const tick = () => {
      if (!this.playing || this.paused) return;
      const elapsed = performance.now() - this.t0;
      const cur = Math.floor(elapsed / beatMs);
      if (cur >= this.timeline.timeline.length) {
        this.stop();
        this.opts.onEnd && this.opts.onEnd();
        return;
      }
      const ev = this.timeline.timeline[cur];
      this.opts.onFrame && this.opts.onFrame({
        currentIndex: ev.entryIndex,
        currentCell: ev.cell,
        currentSyllableIndex: ev.syllableIndex,
        role: ev.role,
        absoluteBeat: ev.absoluteBeat,
        word: ev.word,
      });
      this._uiTimer = setTimeout(tick, beatMs - (elapsed % beatMs));
    };
    tick();
  }

  stop() {
    this.playing = false;
    this.paused = false;
    if (this._uiTimer) { clearTimeout(this._uiTimer); this._uiTimer = null; }
    this._audioNodes && this._audioNodes.forEach(n => { try { n.stop(); } catch (e) {} });
    this._audioNodes = null;
    try { speechSynthesis.cancel(); } catch (e) {}
    if (this.audioCtx) { try { this.audioCtx.close(); } catch (e) {} this.audioCtx = null; }
    this.timeline = null;
    this.pausedAt = 0;
  }
}

export { BPM_OPTIONS };
