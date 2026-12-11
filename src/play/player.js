// 播放器：以音频事件驱动的节拍调度（P1.5 修复）。
// - 领读/跟读 utterance 的 onstart 作为该条目该场的第 1 拍起点：画面不早于声音。
// - 音频比分配拍数长时自动拉长该场拍数（≤1.5×，单次）；拉长用尽仍读不完则等待 onend，
//   绝不让画面先于声音进入下一词。
// - 跟读开关只决定「是否有跟读声音」：拍数、画面节拍、格位点亮、总时长结构不变。
// - 3-2-1 倒计时只在整段播放开始时出现一次（首个词之前）；词与词之间、
//   循环进入下一遍、暂停后继续都直接领读，不再倒计时（P2 修复轮 2）。
// - 朗读器可注入（opts.utteranceFactory），供无头测试用假 utterance 事件驱动。
// - 暂停/停止清理所有定时器与朗读队列（沿用 W-001r 修复）。

import { scheduleBeats, BPM_OPTIONS, COUNTDOWN_BEATS } from '../beat/engine.js';
import { BgmEngine } from '../bgm.js';
import { resolveVoice } from '../voice.js';

/** AudioContext 的 resume/suspend/close 均返回 Promise；无音频设备或已关闭时
 *  它们会以 InvalidStateError 拒绝，这里统一吞掉，避免无头/静音环境产生未处理拒绝。 */
function ignoreRejection(p) {
  if (p && typeof p.catch === 'function') p.catch(() => {});
  return p;
}

/**
 * @param {object} opts
 *   words(条目数组), bpm, loopCount, leadEnabled, followEnabled,
 *   bgmId, bgmVolume, leadVoice, followVoice,
 *   utteranceFactory(text)→utterance（测试注入；默认 SpeechSynthesisUtterance）,
 *   onFrame({currentIndex, currentCell, currentSyllableIndex, entryCells, leadBeats,
 *            currentRole, phase, countdown, absoluteBeat, entryStartAt, text, word}),
 *   onEnd()
 */
export class Player {
  constructor(opts) {
    this.opts = opts;
    this.audioCtx = null;
    this.playing = false;
    this.paused = false;
    this.timeline = null;
    this._beatTimer = null;      // 节拍推进定时器
    this._safetyTimer = null;    // onstart/onend 兜底定时器
    this._phase = null;          // 'countdown' | 'lead' | 'follow'
    this._entryIdx = 0;
    this._loop = 0;
    this._beatInPhase = 0;       // 1-based：本场第几拍
    this._phaseBeats = 0;        // 本场拍数（拉伸后可增大）
    this._origPhaseBeats = 0;    // 本场原始拍数
    this._absoluteBeat = 0;      // 播放运行总拍数（含倒计时）
    this._audioEnded = false;    // 当前 utterance 是否已 onend
    this._audioStarted = false;
    this._stretched = false;     // 本场是否已拉伸
    this._entryStartAt = 0;      // 条目出场动画起点（ms）
    this._entryCells = [];
    this._utterance = null;
    this._pausedSnapshot = null;
    this._muted = false;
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
    });
    return this.timeline;
  }

  get beatSec() {
    return this.timeline ? this.timeline.beatSec : 60 / (this.opts.bpm || 120);
  }

  get leadEnabled() { return this.opts.leadEnabled !== false; }
  get followEnabled() { return this.opts.leadEnabled !== false && this.opts.followEnabled !== false; }

  play() {
    if (this.playing) return;
    this.ensureAudio();
    if (!this.timeline) this.build();
    this.playing = true;
    this.paused = false;
    this._phase = null;
    this._entryIdx = 0;
    this._loop = 0;
    this._absoluteBeat = 0;
    this._muted = false;

    const ctx = this.audioCtx;
    if (ctx) {
      const startTime = ctx.currentTime;
      this._audioNodes = [];
      this.bgm = new BgmEngine({
        ctx,
        destination: ctx.destination,
        trackId: this.opts.bgmId,
        volume: this.opts.bgmVolume == null ? 50 : this.opts.bgmVolume,
        bpm: this.opts.bpm,
      });
      this.bgm.start(startTime);
    }
    this._startCountdown(0, 0);
  }

  // ---------- 阶段推进 ----------

  _entry() {
    return this.timeline.entries[this._entryIdx] || null;
  }

  /** 3-2-1 倒计时：仅在整段播放开始（play()）时出现一次。 */
  _startCountdown(entryIdx, loop) {
    this._entryIdx = entryIdx;
    this._loop = loop;
    this._phase = 'countdown';
    this._beatInPhase = 0;
    this._phaseBeats = COUNTDOWN_BEATS;
    this._origPhaseBeats = COUNTDOWN_BEATS;
    this._entryStartAt = this._now();
    this._phaseStartAt = this._now();
    const entry = this._entry();
    this._entryCells = entry ? entry.cells : [];
    this._emitFrame({ phase: 'countdown', countdown: COUNTDOWN_BEATS, cell: -1, syllableIndex: -1, role: null });
    this._scheduleTick();
  }

  _startPhase(role) {
    const entry = this._entry();
    this._phase = role;
    this._beatInPhase = 0;
    this._origPhaseBeats = role === 'lead' ? entry.leadBeats : entry.followBeats;
    this._phaseBeats = this._origPhaseBeats;
    this._audioEnded = false;
    this._audioStarted = false;
    this._stretched = false;
    this._phaseStartAt = this._now();
    this._speak(entry.text, role === 'lead' ? 'male' : 'female');
  }

  /** 发起朗读：utterance 的 onstart 触发本场第 1 拍。静音/无 TTS 时用假 utterance 兜底。 */
  /** 发起朗读：utterance 的 onstart 触发本场第 1 拍。
   *  该场静默（跟读关闭/已静音/无 TTS）时不发声，画面节拍照常推进、不等待音频。 */
  _speak(text, role) {
    const roleGate = role === 'male' ? this.leadEnabled : this.followEnabled;
    if (!roleGate || this._muted) {
      this._audioEnded = true; // 无音频可等：拍走完即进入下一场
      this._beginAudioBeats(null);
      return;
    }
    let u = null;
    if (this.opts.utteranceFactory) {
      // 测试注入的假朗读器（不依赖 speechSynthesis）
      try { u = this.opts.utteranceFactory(text); } catch (e) { u = null; }
    } else if ('speechSynthesis' in window) {
      try { u = new SpeechSynthesisUtterance(text); } catch (e) { u = null; }
    }
    if (!u) {
      // 无朗读器可用：本场静默推进
      this._audioEnded = true;
      this._beginAudioBeats(null);
      return;
    }
    this._utterance = u;
    u.text = text;
    u.onstart = () => { if (this._utterance === u) this._onUtteranceStart(); };
    u.onend = () => { if (this._utterance === u) this._onUtteranceEnd(); };
    u.onerror = () => { if (this._utterance === u) this._onUtteranceEnd(); };
    if ('speechSynthesis' in window) {
      try { speechSynthesis.speak(u); } catch (e) { this._audioEnded = true; this._beginAudioBeats(null); return; }
    }
    // 兜底：个别环境 onstart 不触发，2s 后强制开始
    this._clearSafety();
    this._safetyTimer = setTimeout(() => { if (!this._audioStarted) this._onUtteranceStart(); }, 2000);
  }

  /** 音频起点 = 本场第 1 拍。 */
  _onUtteranceStart() {
    if (!this.playing || this.paused) return;
    if (this._audioStarted) return;
    this._clearSafety();
    this._audioStarted = true;
    this._beginAudioBeats(this._utterance);
  }

  _beginAudioBeats(u) {
    this._audioStarted = true;
    this._tick(); // 第 1 拍立即发生（音频 onstart 同步）
    void u;
  }

  _onUtteranceEnd() {
    if (!this.playing || this.paused) return;
    this._audioEnded = true;
    this._clearSafety();
    // 拍已走完（可能在等待模式）→ 立即进入下一场/下一条目
    if (this._beatInPhase >= this._phaseBeats) this._finishPhase();
  }

  _tick() {
    if (!this.playing || this.paused || !this.timeline) return;
    this._phaseStartAt = this._now();
    this._absoluteBeat++;
    this._beatInPhase++;
    const entry = this._entry();
    if (this._phase === 'countdown') {
      const countdown = COUNTDOWN_BEATS - this._beatInPhase + 1;
      this._beep(null);
      this._emitFrame({ phase: 'countdown', countdown, cell: -1, syllableIndex: -1, role: null });
      if (this._beatInPhase >= this._phaseBeats) {
        this._clearBeatTimer();
        this._startPhase('lead'); // 领读画面节拍总是推进；关领读仅静默（声音层控制）
      } else {
        this._scheduleTick();
      }
      return;
    }

    const role = this._phase === 'lead' ? 'male' : 'female';
    const unitIdx = Math.min(this._beatInPhase - 1, Math.max(0, entry.units - 1));
    const isSyllable = this._beatInPhase <= entry.units;
    this._beep(role);
    this._emitFrame({
      phase: this._phase,
      cell: entry.cells[unitIdx] != null ? entry.cells[unitIdx] : 0,
      syllableIndex: unitIdx,
      role,
      isSyllable,
    });

    if (this._beatInPhase >= this._phaseBeats) {
      this._clearBeatTimer();
      if (this._audioEnded) {
        this._finishPhase();
      } else if (!this._stretched) {
        // 音频未读完：拉长本场拍数（≤1.5×，单次）
        this._stretched = true;
        const extra = Math.max(1, Math.ceil(this._origPhaseBeats * 0.5));
        this._phaseBeats = this._origPhaseBeats + extra;
        this._scheduleTick();
      } else {
        // 拉长用尽仍读不完：等待 onend（安全兜底 5s），画面停留在本条目
        this._safetyTimer = setTimeout(() => {
          if (this.playing && !this.paused) { this._audioEnded = true; this._finishPhase(); }
        }, 5000);
      }
    } else {
      this._scheduleTick();
    }
  }

  _finishPhase() {
    this._clearBeatTimer();
    this._clearSafety();
    this._utterance = null;
    if (this._phase === 'lead') {
      // 跟读场在领读结束（含拉伸等待）后才开始；跟读开关只决定是否有声音，
      // 跟读场的节拍/点亮/时长不变（P1.5）
      this._startPhase('follow');
    } else {
      this._advance();
    }
  }

  /** 进入下一条目：词与词之间、循环进入下一遍都直接领读（P2 修复轮 2：
   *  3-2-1 倒计时只在整段播放开始时出现一次）。
   *  scheduleBeats 的 entries 已按循环扁平展开，顺序推进即可；越界即自然结束。 */
  _advance() {
    const nextIdx = this._entryIdx + 1;
    if (nextIdx >= this.timeline.entries.length) {
      this.stop();
      this.opts.onEnd && this.opts.onEnd();
      return;
    }
    const wordsLen = Math.max(1, (this.opts.words || []).length);
    this._beginEntry(nextIdx, Math.floor(nextIdx / wordsLen));
  }

  /** 直接开始某条目的领读（无倒计时）。 */
  _beginEntry(entryIdx, loop) {
    this._entryIdx = entryIdx;
    this._loop = loop;
    this._entryStartAt = this._now();
    const entry = this._entry();
    this._entryCells = entry ? entry.cells : [];
    this._startPhase('lead');
  }

  _scheduleTick() {
    this._clearBeatTimer();
    this._beatTimer = setTimeout(() => this._tick(), Math.max(1, this.beatSec * 1000));
  }

  _clearBeatTimer() { if (this._beatTimer) { clearTimeout(this._beatTimer); this._beatTimer = null; } }
  _clearSafety() { if (this._safetyTimer) { clearTimeout(this._safetyTimer); this._safetyTimer = null; } }
  _clearVoiceTimers() { this._clearBeatTimer(); this._clearSafety(); }

  _emitFrame(extra) {
    const entry = this._entry();
    if (!entry || !this.opts.onFrame) return;
    this.opts.onFrame({
      currentIndex: this._entryIdx,
      currentCell: extra.cell,
      currentSyllableIndex: extra.syllableIndex,
      currentRole: extra.role || null,
      entryCells: this._entryCells,
      leadBeats: entry.leadBeats,
      phase: extra.phase,
      countdown: extra.countdown ?? null,
      absoluteBeat: this._absoluteBeat,
      entryStartAt: this._entryStartAt,
      role: extra.role || null,
      word: entry.text,
      text: entry.text,
    });
  }

  // ---------- 节拍音 ----------

  _beep(role) {
    const ctx = this.audioCtx;
    if (!ctx || this._muted) return;
    if (role && role === 'male' && !this.leadEnabled) return;
    if (role && role === 'female' && !this.followEnabled) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = role === 'female' ? 880 : role === 'male' ? 660 : 440;
      const t = ctx.currentTime;
      const peak = role ? (role === 'male' ? 0.22 : 0.14) : 0.1;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
      this._audioNodes && this._audioNodes.push(osc);
    } catch (e) { /* 忽略 */ }
  }

  // ---------- 实时设置 ----------

  setBgmVolume(volume) {
    this.opts.bgmVolume = volume;
    if (this.bgm && !this._muted) this.bgm.setVolume(volume);
  }

  setBgmTrack(trackId) {
    this.opts.bgmId = trackId;
    if (this.bgm) this.bgm.setTrack(trackId);
  }

  /** 播放中改速度：下一拍起生效。 */
  setBpm(bpm) {
    this.opts.bpm = bpm;
    if (this.timeline) this.timeline.beatSec = 60 / bpm;
  }

  /** 实时跟读开关：只影响声音，不影响拍数/点亮。 */
  setFollowEnabled(v) { this.opts.followEnabled = v !== false; }

  /** 实时领读开关：关闭时跟读一并静默（UI 已联动），拍数/点亮不变。 */
  setLeadEnabled(v) { this.opts.leadEnabled = v !== false; }

  /** 静音：节拍音/朗读/BGM 全静，但画面节拍照常推进。 */
  setMuted(v) {
    this._muted = v !== false;
    if (this.bgm) this.bgm.setVolume(this._muted ? 0 : (this.opts.bgmVolume == null ? 50 : this.opts.bgmVolume));
    if (this._muted && this._utterance && !this._audioEnded && 'speechSynthesis' in window) {
      // 当前朗读立即静默；已开始的拍继续走
      try { speechSynthesis.cancel(); } catch (e) {}
      this._audioEnded = true;
      if (this._beatInPhase >= this._phaseBeats) this._finishPhase();
    }
  }

  // ---------- 朗读（供外部查询/测试） ----------

  speak(text, role) {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.rate = (this.opts.bpm || 120) >= 140 ? 1.1 : 0.9;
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

  // ---------- 暂停 / 恢复 / 停止 ----------

  phase() {
    const now = this._now();
    const beatMs = this.beatSec * 1000;
    let elapsed = 0;
    if (this.paused) elapsed = Math.max(0, this._pausedElapsed || 0);
    else if (this.playing) elapsed = Math.max(0, now - (this._phaseStartAt || now));
    return { time: now, beatPhase: (elapsed % beatMs) / beatMs };
  }

  pause() {
    if (!this.playing || this.paused) return;
    this.paused = true;
    this._pausedElapsed = this._now() - (this._phaseStartAt || this._now());
    this._clearVoiceTimers();
    // 取消当前朗读与挂起兜底；恢复时重播当前场
    this._pausedSnapshot = { entryIdx: this._entryIdx, loop: this._loop, phase: this._phase };
    if (this._utterance) { this._utterance.onstart = null; this._utterance.onend = null; this._utterance.onerror = null; }
    if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) {} }
    this._utterance = null;
    if (this.audioCtx) ignoreRejection(this.audioCtx.suspend());
  }

  resume() {
    if (!this.playing || !this.paused) return;
    this.paused = false;
    this._phaseStartAt = this._now();
    if (this.audioCtx) ignoreRejection(this.audioCtx.resume());
    const snap = this._pausedSnapshot;
    if (snap && snap.phase === 'countdown') this._startCountdown(snap.entryIdx, snap.loop);
    else if (snap && (snap.phase === 'lead' || snap.phase === 'follow')) {
      // 重播当前场：重新朗读并从本场第 1 拍重新点亮
      this._startPhase(snap.phase);
    } else this._startCountdown(this._entryIdx, this._loop);
  }

  stop() {
    this.playing = false;
    this.paused = false;
    this._clearVoiceTimers();
    this._utterance = null;
    this._pausedSnapshot = null;
    if (this.bgm) { this.bgm.stop(); this.bgm = null; }
    this._audioNodes && this._audioNodes.forEach(n => { try { n.stop(); } catch (e) {} });
    this._audioNodes = null;
    if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) {} }
    if (this.audioCtx) { try { ignoreRejection(this.audioCtx.close()); } catch (e) {} this.audioCtx = null; }
    this.timeline = null;
    this._phase = null;
    this._absoluteBeat = 0;
  }
}

export { BPM_OPTIONS };
