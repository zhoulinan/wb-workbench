// 文件导入解析（纯函数，node 可测）。
// 支持 .txt / .csv；UTF-8 优先，GBK 自动回落（gb18030 是 GBK 的超集）。
// 行格式：`英文` 或 `英文<Tab>中文` 或 `英文  中文`（2+ 空格）；
// CSV 可选列 text,meaning,type（type ∈ word/phrase/sentence）。
// 导入前预览数据：条数、类型分布、错误行、去重、超长句；上限 300 条。

import { detectType, effectiveEntrySyllables, ENTRY_TYPES, IMPORT_MAX_ENTRIES } from './beat/engine.js';
import { isOverlongSentence, SENTENCE_LENGTH_LIMIT } from './render/layout.js';

/**
 * 解码导入文件字节：UTF-8 严格解码；含非 UTF-8 字节时回落 GBK（gb18030）。
 * @param {ArrayBuffer|Uint8Array} buffer
 * @returns {string}
 */
export function decodeImportBuffer(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (e) {
    try {
      return new TextDecoder('gb18030').decode(bytes);
    } catch (e2) {
      // 极端环境无 GBK 解码器：按 UTF-8 宽松解码兜底
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

/** 去掉 BOM 与零宽字符。 */
function cleanLine(line) {
  return line.replace(/^\uFEFF/, '').replace(/[\u200B\u200E\u200F]/g, '');
}

/** 解析单行 TXT：Tab 或 2+ 空格分隔释义；无分隔符时整行为原文。 */
export function parseTextLine(rawLine) {
  const line = cleanLine(String(rawLine)).trim();
  if (!line) return { blank: true };
  let text, meaning;
  const tabIndex = line.indexOf('\t');
  const gapMatch = line.match(/^(.+?)\s{2,}(.+)$/);
  if (tabIndex >= 0) {
    text = line.slice(0, tabIndex);
    meaning = line.slice(tabIndex + 1);
  } else if (gapMatch) {
    text = gapMatch[1];
    meaning = gapMatch[2];
  } else {
    text = line;
    meaning = '';
  }
  text = text.trim();
  meaning = meaning.trim();
  if (!text) return { blank: true };
  return { text, meaning, type: detectType(text) };
}

/** 解析单行 CSV 字段（支持引号包裹与转义引号）。 */
export function parseCsvLine(line) {
  const fields = [];
  let cur = '';
  let inQuotes = false;
  const s = cleanLine(String(line));
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur); cur = '';
    } else cur += ch;
  }
  fields.push(cur);
  return fields;
}

function looksLikeCsvHeader(fields) {
  return fields.map(f => f.trim().toLowerCase()).filter(Boolean).slice(0, 2)
    .some(f => f === 'text' || f === 'meaning' || f === 'type' || f === 'word' || f === '词' || f === '释义');
}

/**
 * 解析导入文本（自动识别 CSV 表头；也可显式传 format）。
 * @param {string} text 文件全文
 * @param {{format?:'txt'|'csv', existing?:string[]}} opts
 *   existing：已存在的条目文本（用于跨来源去重，可省）
 * @returns {{
 *   items: Array<{text, meaning, type, syllables}>,
 *   errors: Array<{lineNo, line, reason}>,
 *   stats: {totalLines, blankLines, parsed, deduped, overlong, truncated, typeCounts:{word,phrase,sentence}}
 * }}
 */
export function parseImportText(text, opts = {}) {
  const format = opts.format || (autoDetectCsv(text) ? 'csv' : 'txt');
  const seen = new Set((opts.existing || []).map(k => String(k || '').trim().toLowerCase()));
  const items = [];
  const errors = [];
  const typeCounts = { word: 0, phrase: 0, sentence: 0 };
  let totalLines = 0, blankLines = 0, parsed = 0, deduped = 0, overlong = 0, truncated = 0;

  const lines = String(text || '').split(/\r?\n/);
  let csvHeader = null;
  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const line = cleanLine(rawLine).trim();
    if (!line) { blankLines++; return; }
    totalLines++;

    let text_, meaning, type;
    if (format === 'csv') {
      const fields = parseCsvLine(line);
      if (!csvHeader && looksLikeCsvHeader(fields)) { csvHeader = fields.map(f => f.trim().toLowerCase()); return; }
      if (csvHeader) {
        const get = name => { const i = csvHeader.indexOf(name); return i >= 0 ? (fields[i] || '').trim() : ''; };
        text_ = get('text') || get('word');
        meaning = get('meaning');
        type = (get('type') || '').trim().toLowerCase();
      } else {
        text_ = (fields[0] || '').trim();
        meaning = (fields[1] || '').trim();
        type = (fields[2] || '').trim().toLowerCase();
      }
    } else {
      const r = parseTextLine(line);
      if (r.blank) { blankLines++; return; }
      text_ = r.text;
      meaning = r.meaning;
      type = '';
    }

    if (!text_) { errors.push({ lineNo, line, reason: '缺少英文内容' }); return; }
    if (type && !ENTRY_TYPES.includes(type)) {
      errors.push({ lineNo, line, reason: `未知类型「${type}」（仅支持 word/phrase/sentence）` });
      return;
    }
    const key = text_.toLowerCase();
    if (seen.has(key)) { deduped++; return; }
    if (items.length >= IMPORT_MAX_ENTRIES) { truncated++; errors.push({ lineNo, line, reason: `超出 ${IMPORT_MAX_ENTRIES} 条上限，已跳过` }); return; }
    seen.add(key);
    const finalType = type || detectType(text_);
    if (finalType === 'sentence' && isOverlongSentence(text_)) overlong++;
    items.push({ text: text_, meaning, type: finalType, syllables: effectiveEntrySyllables({ text: text_, type: finalType }) });
    typeCounts[finalType]++;
    parsed++;
  });

  return {
    items,
    errors,
    stats: { totalLines, blankLines, parsed, deduped, overlong, truncated, typeCounts },
  };
}

function autoDetectCsv(text) {
  const first = String(text || '').split(/\r?\n/).find(l => l.trim());
  if (!first) return false;
  return looksLikeCsvHeader(parseCsvLine(first));
}

/** 超长句提示文案（工作台 / 导出共用）。 */
export function overlongHint(count) {
  return `有 ${count} 条句子超过 ${SENTENCE_LENGTH_LIMIT} 字符，播放时将自动缩小字号；建议确认或拆分。`;
}
