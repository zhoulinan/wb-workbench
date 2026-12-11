// 节拍引擎（纯函数）：输入词表 + 参数，输出调度序列。
// 不依赖 DOM / Audio，便于单元测试。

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
 * 取词的有效音节数：词表数据自带音节数优先，否则估算。
 * @param {{word:string, syllables?:number}} item
 */
export function effectiveSyllables(item) {
  const n = Number(item && item.syllables);
  if (Number.isFinite(n) && n >= 1 && n <= 16) return Math.round(n);
  return estimateSyllables(item && item.word);
}

/**
 * 词的节拍结构：>=3 音节 → 2 小节 8 拍；否则 1 小节 4 拍。
 * @param {number} syllables
 * @returns {{bars:number, beats:number}}
 */
export function beatLayout(syllables) {
  return syllables >= 3 ? { bars: 2, beats: 8 } : { bars: 1, beats: 4 };
}

/**
 * 节拍调度（纯函数核心）。
 * @param {Array<{word:string, syllables?:number}>} words 词序列（顺序即播放顺序）
 * @param {{bpm:number, loopCount?:number}} opts
 *   bpm ∈ {90,120,140}；loopCount ≥1
 * @returns {{
 *   bpm, beatSec,
 *   totalBeats, loopCount,
 *   entries: Array<{
 *     index, word, syllables, bars, beats,   // beats = 拍数
 *     startBeat, syllableBeats:[{beat, absoluteBeat, role:'male'|'female'}],
 *     cells:number[],   // 每音节对应的 cell（四宫格 0-3）
 *     loop:number
 *   }>,
 *   timeline: Array<{absoluteBeat:number, entryIndex:number, syllableIndex:number,
 *                    cell:number, role:'male'|'female', word:string, isLast:boolean}>,
 *   beatTimeline: Array<{absoluteBeat:number, entryIndex:number, syllableIndex:number,
 *                        cell:number, role:'male'|'female', word:string,
 *                        isSyllable:boolean, isLast:boolean}>
 *     // 长度恒等于 totalBeats：播放器按绝对拍索引，不再用音节事件数当拍数。
 *     // 音节拍 isSyllable=true；词的补白拍 isSyllable=false 且停在该词最后一个音节上。
 * }}
 * 起始拍 = 前面所有词拍数之和；四宫格 cell = 每词独立洗牌 0-3 后按音节序取模。
 * 领读/跟读交替：偶数绝对拍 male（领读），奇数绝对拍 female（跟读）。
 */
export function scheduleBeats(words, opts) {
  const bpmSet = [90, 120, 140];
  let bpm = Number(opts && opts.bpm);
  if (!bpmSet.includes(bpm)) bpm = 120;
  const beatSec = 60 / bpm;
  const loopCount = Math.max(1, Math.min(5, Math.floor(Number(opts && opts.loopCount) || 1)));

  const entries = [];
  const timeline = [];
  const beatTimeline = [];
  let cursor = 0; // 当前绝对拍

  for (let loop = 0; loop < loopCount; loop++) {
    for (let i = 0; i < words.length; i++) {
      const item = words[i] || { word: '' };
      const syllables = effectiveSyllables(item);
      const { bars, beats } = beatLayout(syllables);
      const startBeat = cursor;
      // 每词独立洗牌 0-3，音节序号取模映射到四宫格 cell
      const shuffled = shuffleCells(i * 2654435761 + loop * 40503 + syllables * 97);
      const cells = [];
      const entryBeats = [];
      for (let s = 0; s < syllables; s++) {
        const absoluteBeat = startBeat + s;
        const role = absoluteBeat % 2 === 0 ? 'male' : 'female';
        const cell = shuffled[s % 4];
        cells.push(cell);
        entryBeats.push({ beat: s, absoluteBeat, role });
        timeline.push({
          absoluteBeat,
          entryIndex: i,
          syllableIndex: s,
          cell,
          role,
          word: item.word,
          isLast: loop === loopCount - 1 && i === words.length - 1 && s === syllables - 1,
        });
      }
      // 逐拍映射：长度 = 该词拍数（4 或 8）。音节拍对应各自音节事件，
      // 补白拍沿用最后一个音节（画面保持在该词，直到下一词开始）。
      for (let b = 0; b < beats; b++) {
        const absoluteBeat = startBeat + b;
        const syllableIndex = Math.min(b, syllables - 1);
        const isSyllable = b < syllables;
        beatTimeline.push({
          absoluteBeat,
          entryIndex: i,
          syllableIndex,
          cell: cells[syllableIndex],
          role: absoluteBeat % 2 === 0 ? 'male' : 'female',
          word: item.word,
          isSyllable,
          isLast: isSyllable && loop === loopCount - 1 && i === words.length - 1 && syllableIndex === syllables - 1,
        });
      }
      entries.push({
        index: i,
        word: item.word,
        meaning: item.meaning || '',
        syllables,
        bars,
        beats,          // 拍数（4 或 8）
        startBeat,
        syllableBeats: entryBeats,  // 每音节拍明细
        cells,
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
    entries,
    timeline,
    beatTimeline,
  };
}

/**
 * 四宫格 cell 洗牌：确定性伪随机（seed 可复现，供测试与播放一致）。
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
