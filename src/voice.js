// TTS 声音选择：只枚举浏览器内置 SpeechSynthesis 的 en-US / en-GB 声音。
// 按名字启发式猜男女声分组；选择的名字写入导出，离线文件按名匹配、失败回退默认。

const FEMALE_HINTS = /female|woman|samantha|victoria|karen|moira|zira|aria|jenny|susan|allison|ava|emma|nora|serena|fiona|kate|lucy|mei|tingting|huihui|google uk english female|google us english female/i;
const MALE_HINTS = /male|man|daniel|alex|george|david|rishi|ryan|oliver|thomas|mark|steve|ethan|google uk english male|google us english male/i;

/** 把 voices 归一化为可序列化的条目列表（仅 en-US / en-GB）。 */
export function listEnglishVoices(voices) {
  if (!Array.isArray(voices)) return [];
  return voices
    .filter(v => v && /^en-(US|GB)$/i.test(v.lang || ''))
    // raw 保留浏览器原生 SpeechSynthesisVoice（不可序列化，仅运行时使用；导出只存名字）
    .map(v => ({ name: v.name || '', lang: v.lang || 'en-US', uri: v.voiceURI || v.name || '', raw: v }))
    .filter(v => v.name)
    .sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
}

/** 性别猜测分组：未知声音放到 other，仍可选择。 */
export function groupVoices(voices) {
  const groups = { female: [], male: [], other: [] };
  listEnglishVoices(voices).forEach(v => {
    if (FEMALE_HINTS.test(v.name)) groups.female.push(v);
    else if (MALE_HINTS.test(v.name)) groups.male.push(v);
    else groups.other.push(v);
  });
  return groups;
}

/** 默认：领读男声、跟读女声；对应分组为空时退化为列表首项。 */
export function pickDefaultVoice(voices, role) {
  const groups = groupVoices(voices);
  const all = [...groups.female, ...groups.male, ...groups.other];
  const preferred = role === 'male' ? [...groups.male, ...groups.other, ...groups.female] : [...groups.female, ...groups.other, ...groups.male];
  return preferred[0] || all[0] || null;
}

/**
 * 导出文件按名字匹配本地声音；匹配不到（系统无此声音）回退到该声部默认。
 * @returns {{voice: object|null, name: string, lang: string, matched: boolean}}
 */
export function resolveVoice(voices, storedName, role = 'male') {
  const all = listEnglishVoices(voices);
  const wanted = typeof storedName === 'string' ? storedName.trim() : '';
  const hit = wanted && all.find(v => v.name === wanted);
  if (hit) return { voice: hit.raw, name: hit.name, lang: hit.lang, matched: true };
  const fb = pickDefaultVoice(voices, role);
  return { voice: fb ? fb.raw : null, name: fb ? fb.name : '', lang: fb ? fb.lang : 'en-US', matched: false };
}
