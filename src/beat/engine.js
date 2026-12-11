// 节拍引擎（纯函数）：输入条目表 + 参数，输出调度序列。
// 不依赖 DOM / Audio，便于单元测试。
//
// W-003 P1 节奏规则：
// - 单词：领读 2 拍（男声）+ 跟读 2 拍（女声）；1–2 音节 4 拍，≥3 音节扩展到 8 拍（两小节）。
// - 短语：拍数 = 词数 × 2 + 音节补偿（每超出 2 音节 +1 拍，设上限）；整条一次领读 + 一次跟读。
// - 句子：拍数 = max(词数×2, 非空字符数×0.6) 取整（下限 4）；读不完自动拉长（≤1.5×）；
//   整句一次领读 + 一次跟读。
// - 跟读总开关：关闭时只保留领读半场，拍数相应减少。
// - 领读/跟读按「场」划分：每条目前半场领读（male）、后半场跟读（female）。

export const ENTRY_TYPES = ['word', 'phrase', 'sentence'];
export const PHRASE_BEAT_CAP = 16;
export const SENTENCE_BEAT_CAP = 32;
export const SENTENCE_STRETCH_MAX = 1.5;
export const IMPORT_MAX_ENTRIES = 300;

/**
 * 估算英文单词音节数：元音组计数 + 常见规则修正。
 * @param {string} word
 * @returns {number} 音节数，至少 1
 */
export function estimateSyllables(word) {
  if (!word) return 1;
  const w = String(word).toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 1;
  // 连续元音字母组算一个音节
  let groups = w.match(/[aeiouy]+/g);
  let count = groups ? groups.length : 0;
  // 修正规则：
  // 词尾不发音 e（如 make、cake）：单独成组的末尾 e 不计
  if (count > 1 && /[^aeiouy]e$/.test(w)) count -= 1;
  // 常见成对元音（双元音组合，多数发一个音）
  const diphthongs = (w.match(/(oo|ee|ea|ou|oi|ai|ay|ow|oa|ie|ue|ui|ei)/g) || []).length;
  count -= diphthongs;
  // 词尾 -le 前的辅音通常算一个音节（little → 2）
  if (/[^aeiouy]le$/.test(w) && count >= 1 && w.length > 3) count += 1;
  // 词尾 -es / -ed 在多数词中不单独成音节（makes、played），已由元音组覆盖
  return Math.max(1, count);
}

/**
 * 取词条的有效音节数：自带音节数优先（1–16），否则估算。
 * @param {{word:string, syllables?:number}} item
 */
export function effectiveSyllables(item) {
  const n = Number(item && item.syllables);
  if (Number.isFinite(n) && n >= 1 && n <= 16) return Math.round(n);
  return estimateSyllables(item && item.word);
}

/** 词数统计：按空白切分。 */
export function countWords(text) {
  const parts = String(text || '').trim().split(/\s+/).filter(Boolean);
  return parts.length;
}

/** 条目类型自动识别：含 .?! 或 >4 词 → sentence；2–4 词 → phrase；1 词 → word。 */
export function detectType(text) {
  const t = String(text || '').trim();
  if (!t) return 'word';
  if (/[.?!]/.test(t) || countWords(t) > 4) return 'sentence';
  if (countWords(t) >= 2) return 'phrase';
  return 'word';
}

/** 条目总音节：单词用元音组规则；短语/句子 = 各词音节之和（自带 syllables 优先）。 */
export function effectiveEntrySyllables(item) {
  const raw = Number(item && item.syllables);
  if (Number.isFinite(raw) && raw >= 1 && raw <= 64) return Math.round(raw);
  const text = String((item && item.text) || (item && item.word) || '').trim();
  if (!text) return 1;
  const type = (item && item.type) || detectType(text);
  if (type === 'word') return estimateSyllables(text);
  const parts = text.split(/\s+/).filter(Boolean);
  return Math.max(1, parts.reduce((sum, w) => sum + estimateSyllables(w), 0));
}

/** 条目的「点亮单元」数：单词按音节；短语/句子按词。 */
export function entryUnits(item) {
  const text = String((item && item.text) || (item && item.word) || '').trim();
  const type = (item && item.type) || detectType(text);
  if (type === 'word') return effectiveEntrySyllables(item);
  return Math.max(1, countWords(text));
}

/**
 * 词条的节拍结构（>=3 音节 → 2 小节 8 拍；否则 1 小节 4 拍）。保留旧 API。
 * @param {number} syllables
 * @returns {{bars:number, beats:number}}
 */
export function beatLayout(syllables) {
  return syllables >= 3 ? { bars: 2, beats: 8 } : { bars: 1, beats: 4 };
}

/**
 * 条目节拍方案（P1 规则核心，纯函数）。
 * @param {{text?:string, word?:string, type?:string, syllables?:number}} item
 * @param {boolean} followEnabled 跟读总开关（false → 只领读，拍数减半场）
 * @returns {{type, syllables, units, wordCount, chars, base, leadBeats, followBeats, beats, bars}}
 *   base 为跟读开启时的全场拍数；beats = leadBeats + followBeats（跟读关闭时 followBeats=0）。
 */
export function entryBeatPlan(item, followEnabled = true) {
  const text = String((item && item.text) || (item && item.word) || '').trim();
  const type = item && ENTRY_TYPES.includes(item.type) ? item.type : detectType(text);
  const wordCount = Math.max(1, countWords(text));
  const syllables = effectiveEntrySyllables({ text, type, syllables: item && item.syllables });
  const chars = text.replace(/\s+/g, '').length;
  const units = type === 'word' ? syllables : wordCount;

  let base;
  if (type === 'word') {
    base = syllables >= 3 ? 8 : 4;
  } else if (type === 'phrase') {
    // 拍数 = 词数 × 2 + 音节补偿（每超出 2 音节 +1 拍，设上限）
    base = Math.min(PHRASE_BEAT_CAP, wordCount * 2 + Math.max(0, syllables - 2));
  } else {
    // 句子：max(词数×2, 非空字符数×0.6) 取整，下限 4，上限 SENTENCE_BEAT_CAP
    base = Math.max(Math.round(wordCount * 2), Math.round(chars * 0.6), 4);
    base = Math.min(SENTENCE_BEAT_CAP, base);
    // 读不完自动拉长（≤1.5×，单次拉伸）
    if (base < syllables) base = Math.round(base * SENTENCE_STRETCH_MAX);
  }
  base = Math.max(2, base);

  const leadBeats = Math.ceil(base / 2);
  const followBeats = followEnabled ? base - leadBeats : 0;
  const beats = leadBeats + followBeats;
  const bars = Math.max(1, Math.round(beats / 4));
  return { type, syllables, units, wordCount, chars, base, leadBeats, followBeats, beats, bars };
}

/**
 * 节拍调度（纯函数核心）。
 * @param {Array<{text?:string, word?:string, meaning?:string, type?:string, syllables?:number}>} items
 *   条目序列（顺序即播放顺序；兼容旧 word 字段）
 * @param {{bpm:number, loopCount?:number, followEnabled?:boolean}} opts
 *   bpm ∈ {90,120,140}；loopCount ≥1；followEnabled 跟读总开关（默认开）
 * @returns {{
 *   bpm, beatSec, totalBeats, loopCount, followEnabled,
 *   entries: Array<{
 *     index, text, word, type, meaning, phonetic,
 *     syllables, units, wordCount, bars, beats, leadBeats, followBeats,
 *     startBeat, cells:number[],              // 每个点亮单元对应的格位
 *     syllableBeats:[{beat, absoluteBeat, role:'male'|'female'}],
 *     speakEvents:[{beat, absoluteBeat?, role:'male'|'female', text}],
 *     loop
 *   }>,
 *   timeline: Array<{absoluteBeat, entryIndex, syllableIndex, cell,
 *                    role:'male'|'female', word, text, isLast}>,
 *     // 每个被朗读的单元一个事件（领读一轮 + 跟读一轮）；TTS/格位点亮用它。
 *   beatTimeline: Array<{absoluteBeat, entryIndex, syllableIndex, cell,
 *                        role:'male'|'female', word, text, isSyllable, isLast}>
 *     // 长度恒等于 totalBeats：播放器按绝对拍索引逐拍驱动。
 *     // 音节/词单元拍 isSyllable=true；补白拍 isSyllable=false 且停在该条目最后一个单元上。
 * }}
 * 起始拍 = 前面所有条目拍数之和；格位 = 每条目独立洗牌后按单元序取模（长条目两轮点亮）。
 * 领读/跟读按场划分：前半场 male（领读），后半场 female（跟读）。
 */
export function scheduleBeats(items, opts = {}) {
  const bpmSet = [90, 120, 140];
  let bpm = Number(opts.bpm);
  if (!bpmSet.includes(bpm)) bpm = 120;
  const beatSec = 60 / bpm;
  const loopCount = Math.max(1, Math.min(5, Math.floor(Number(opts.loopCount) || 1)));
  const followEnabled = opts.followEnabled !== false;

  const entries = [];
  const timeline = [];
  const beatTimeline = [];
  let cursor = 0; // 当前绝对拍

  for (let loop = 0; loop < loopCount; loop++) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i] || {};
      const text = String(item.text ?? item.word ?? '');
      const plan = entryBeatPlan({ text, type: item.type, syllables: item.syllables }, followEnabled);
      const { type, syllables, units, leadBeats, beats } = plan;
      const startBeat = cursor;
      // 每条目独立洗牌 0-3，单元序号取模映射到格位（长条目两轮点亮）
      const shuffled = shuffleCells(i * 2654435761 + loop * 40503 + units * 97);
      const cells = Array.from({ length: units }, (_, u) => shuffled[u % 4]);

      const syllableBeats = [];
      const speakEvents = [{ beat: startBeat, absoluteBeat: startBeat, role: 'male', text }];
      if (followEnabled) {
        speakEvents.push({ beat: leadBeats, absoluteBeat: startBeat + leadBeats, role: 'female', text });
      }

      for (let b = 0; b < beats; b++) {
        const absoluteBeat = startBeat + b;
        const inFollow = b >= leadBeats;
        const role = inFollow ? 'female' : 'male';
        const phaseStart = inFollow ? leadBeats : 0;
        const rawUnit = b - phaseStart;
        const unitIdx = Math.min(Math.max(0, rawUnit), units - 1);
        const isSyllable = rawUnit >= 0 && rawUnit < units;
        const isFinalEntry = loop === loopCount - 1 && i === items.length - 1;
        const cell = cells[unitIdx];

        syllableBeats.push({ beat: b, absoluteBeat, role });

        beatTimeline.push({
          absoluteBeat,
          entryIndex: i,
          syllableIndex: unitIdx,
          cell,
          role,
          word: text,
          text,
          isSyllable,
          // 最后一拍 = 播放终点（beatTimeline 的 isLast 唯一）
          isLast: isFinalEntry && b === beats - 1,
        });

        // 朗读事件：只有单元拍进入 timeline（领读一轮 + 跟读一轮）
        if (isSyllable) {
          timeline.push({
            absoluteBeat,
            entryIndex: i,
            syllableIndex: unitIdx,
            cell,
            role,
            word: text,
            text,
            // timeline 的 isLast 落在最后一个被朗读的单元上
            isLast: isFinalEntry
              && unitIdx === units - 1
              && (followEnabled ? inFollow : !inFollow),
          });
        }
      }

      entries.push({
        index: i,
        text,
        word: text, // 兼容旧字段
        type,
        meaning: item.meaning || '',
        phonetic: item.phonetic || '',
        syllables,
        units,
        wordCount: plan.wordCount,
        bars: plan.bars,
        beats,
        leadBeats,
        followBeats: plan.followBeats,
        startBeat,
        cells,
        syllableBeats,
        speakEvents,
        loop,
      });
      cursor += beats;
    }
  }

  return {
    bpm,
    beatSec,
    totalBeats: cursor,
    loopCount,
    followEnabled,
    entries,
    timeline,
    beatTimeline,
  };
}

/**
 * 格位洗牌：确定性伪随机（seed 可复现，供测试与播放一致）。
 * 返回 [0,1,2,3] 的一个排列。
 */
export function shuffleCells(seed) {
  let s = (seed >>> 0) || 1;
  const rand = () => {
    // xorshift32，确定性
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  const cells = [0, 1, 2, 3];
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return cells;
}

/** bpm 档位映射 */
export const BPM_OPTIONS = [90, 120, 140];
export const SPEED_LABELS = { 90: '慢', 120: '常', 140: '快' };
