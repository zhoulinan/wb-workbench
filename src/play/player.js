// 播放器：调度 beat engine 的输出，驱动 Web Audio 节拍音效 + 程序化 BGM + SpeechSynthesis 朗读。
// 与 renderer 解耦：通过回调上报当前状态；phase() 供外部 rAF 做平滑动画。

import { scheduleBeats, BPM_OPTIONS } from '../beat/engine.js';
import { BgmEngine } from '../bgm.js';
import { resolveVoice } from '../voice.js';

/** 音频提前排程量：播放时钟 0 点 = 音频时间轴起点，二者用同一 lead 对齐。 */
const AUDIO_LEAD_MS = 50;

/** AudioContext 的 resume/suspend/close 均返回 Promise；无音频设备或已关闭时
 *  它们会以 InvalidStateError 拒绝，这里统一吞掉，避免无头/静音环境产生未处理拒绝。 */
function ignoreRejection(p) {
  if (p && typeof p.catch === 'function') p.catch(() => {});
  return p;
}

/**
 * @param {object} opts
 *   words(条目数组，兼容 text/word 字段), bpm, loopCount, leadEnabled, followEnabled,
 *   bgmId, bgmVolume, leadVoice, followVoice,
 *   onFrame({currentIndex, currentCell, currentSyllableIndex, currentRole,
 *            entryCells, leadBeats, text, word, ...}), onEnd()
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
    this._voiceTimers = new Set();
    this._voiceQueue = [];
    this.bgm = null;
    this._audioNodes = null;
  }

  /** 播放时钟（可被测试替换，保证节拍驱动可复现）。 */
  _now() { return performance.now(); }

  ensureAudio() {
    if (!this.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.audioCtx = new AC();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') ignoreRejection(this.audioCtx.resume());
    return this.audioCtx;
  }

  build() {
    this.timeline = scheduleBeats(this.opts.words, {
      bpm: this.opts.bpm,
      loopCount: this.opts.loopCount,
      followEnabled: this.opts.followEnabled !== false,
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
    this.pausedAt = 0;
    // 画面/节拍时钟的 0 点 = 音频排程起点；两者共用 AUDIO_LEAD_MS，避免画面领先音频。
    this.t0 = this._now() + AUDIO_LEAD_MS;
    this._clearVoiceTimers();
    this._voiceQueue = [];

    const ctx = this.audioCtx;
    if (ctx) {
      const startTime = ctx.currentTime + AUDIO_LEAD_MS / 1000;
      this._audioNodes = [];
      // 逐拍节拍音：每一拍都出声，音高区分领读/跟读
      tl.beatTimeline.forEach(ev => {
        // 声部开关各自独立：关闭的声部不调度任何声音（节拍音 + 朗读）
        const voiceOn = ev.role === 'male' ? this.opts.leadEnabled !== false : this.opts.followEnabled !== false;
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
      // 朗读队列：每条目领读一次 + 跟读一次（跟读关闭时不排）
      tl.entries.forEach(entry => {
        (entry.speakEvents || []).forEach(se => {
          const voiceOn = se.role === 'male' ? this.opts.leadEnabled !== false : this.opts.followEnabled !== false;
          if (!voiceOn) return;
          this._voiceQueue.push({
            text: se.text,
            role: se.role,
            atMs: se.absoluteBeat * beatMs + AUDIO_LEAD_MS,
            done: false,
          });
        });
      });
      this._voiceQueue.forEach(item => this._scheduleVoice(item));

      // 程序化 BGM：loopStart/loopEnd 无缝循环，音量 0% 时门控关闭
      this.bgm = new BgmEngine({
        ctx,
        destination: ctx.destination,
        trackId: this.opts.bgmId,
        volume: this.opts.bgmVolume == null ? 50 : this.opts.bgmVolume,
        bpm: this.opts.bpm,
      });
      this.bgm.start(startTime);
    }

    this._uiTimer = setTimeout(() => this._tick(), AUDIO_LEAD_MS);
  }

  /** 按播放时钟推进：绝对拍 → beatTimeline 索引，补白拍同样属于播放时长。 */
  _tick() {
    if (!this.playing || this.paused || !this.timeline) return;
    const tl = this.timeline;
    const beatMs = tl.beatSec * 1000;
    const elapsed = Math.max(0, this._now() - this.t0);
    const cur = Math.floor(elapsed / beatMs);
    if (cur >= tl.totalBeats) {
      this.stop();
      this.opts.onEnd && this.opts.onEnd();
      return;
    }
    const ev = (tl.beatTimeline && tl.beatTimeline[cur]) || tl.timeline[cur];
    if (ev) {
      const entry = tl.entries[ev.entryIndex] || {};
      this.opts.onFrame && this.opts.onFrame({
        currentIndex: ev.entryIndex,
        currentCell: ev.cell,
        currentSyllableIndex: ev.syllableIndex,
        currentRole: ev.role,
        entryCells: entry.cells || [],
        leadBeats: entry.leadBeats || 0,
        absoluteBeat: ev.absoluteBeat,
        role: ev.role,
        word: ev.word,
        text: ev.text,
        isSyllable: ev.isSyllable !== false,
      });
    }
    const next = beatMs - (elapsed % beatMs);
    this._uiTimer = setTimeout(() => this._tick(), Math.max(1, next));
  }

  _scheduleVoice(item) {
    if (item.done) return;
    const delay = Math.max(0, item.atMs - (this._now() - this.t0));
    const id = setTimeout(() => {
      this._voiceTimers.delete(id);
      if (!this.playing || this.paused) return;
      item.done = true;
      this.speak(item.text, item.role);
    }, delay);
    this._voiceTimers.add(id);
  }

  _clearVoiceTimers() {
    this._voiceTimers.forEach(id => clearTimeout(id));
    this._voiceTimers.clear();
  }

  /** 当前视觉相位（rAF 动画用）。 */
  phase() {
    const now = this._now();
    const beatMs = this.timeline ? this.timeline.beatSec * 1000 : 500;
    let elapsed = 0;
    if (this.paused) elapsed = Math.max(0, this.pausedAt);
    else if (this.playing) elapsed = Math.max(0, now - this.t0);
    return { time: now, beatPhase: (elapsed % beatMs) / beatMs };
  }

  /** 播放中拖动音量滑杆即时生效。 */
  setBgmVolume(volume) {
    this.opts.bgmVolume = volume;
    if (this.bgm) this.bgm.setVolume(volume);
  }

  setBgmTrack(trackId) {
    this.opts.bgmId = trackId;
    if (this.bgm) this.bgm.setTrack(trackId);
  }

  speak(text, role) {
    const { leadEnabled, followEnabled } = this.opts;
    if (role === 'male' && leadEnabled === false) return;
    if (role === 'female' && followEnabled === false) return;
    if (leadEnabled === false && followEnabled === false) return;
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.rate = this.opts.bpm >= 140 ? 1.1 : 0.9;
    const stored = role === 'male' ? this.opts.leadVoice : this.opts.followVoice;
    const picked = resolveVoice(speechSynthesis.getVoices(), stored, role);
    if (picked.voice) {
      u.voice = picked.voice;
      u.lang = picked.lang;
      u.pitch = 1;
    } else {
      u.lang = 'en-US';
      u.pitch = role === 'female' ? 1.3 : 0.9;
    }
    try { speechSynthesis.speak(u); } catch (e) { /* 忽略合成失败 */ }
  }

  pause() {
    if (!this.playing || this.paused) return;
    this.paused = true;
    this.pausedAt = Math.max(0, this._now() - this.t0);
    if (this._uiTimer) { clearTimeout(this._uiTimer); this._uiTimer = null; }
    // 挂起的朗读定时器必须清掉；当前朗读也取消，恢复时只补排暂停点之后的条目。
    this._clearVoiceTimers();
    try { speechSynthesis.cancel(); } catch (e) {}
    if (this.audioCtx) ignoreRejection(this.audioCtx.suspend());
  }

  resume() {
    if (!this.playing || !this.paused) return;
    this.paused = false;
    this.t0 = this._now() - this.pausedAt;
    if (this.audioCtx) ignoreRejection(this.audioCtx.resume());
    // 只补排暂停点之后、尚未朗读的条目：不重复触发已读过的词。
    this._voiceQueue
      .filter(item => !item.done && item.atMs > this.pausedAt)
      .forEach(item => this._scheduleVoice(item));
    this._tick();
  }

  stop() {
    this.playing = false;
    this.paused = false;
    if (this._uiTimer) { clearTimeout(this._uiTimer); this._uiTimer = null; }
    this._clearVoiceTimers();
    this._voiceQueue = [];
    if (this.bgm) { this.bgm.stop(); this.bgm = null; }
    this._audioNodes && this._audioNodes.forEach(n => { try { n.stop(); } catch (e) {} });
    this._audioNodes = null;
    try { speechSynthesis.cancel(); } catch (e) {}
    if (this.audioCtx) { try { ignoreRejection(this.audioCtx.close()); } catch (e) {} this.audioCtx = null; }
    this.timeline = null;
    this.pausedAt = 0;
  }
}

export { BPM_OPTIONS };
