// 导入解析单元测试：node tests/importer.test.js
// 覆盖：编码识别（UTF-8 / GBK）、行格式（英文 / 英文<Tab>中文 / 英文  中文）、
//       CSV（含表头与引号字段）、类型自动识别、错误行、去重、300 条上限、超长句统计。
import {
  decodeImportBuffer, parseTextLine, parseCsvLine, parseImportText, overlongHint,
} from '../src/importer.js';

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('  x FAIL: ' + msg); } }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

// ---------- 编码识别 ----------
console.log('[decode]');
{
  const utf8 = new TextEncoder().encode('apple 苹果\ncat 猫');
  eq(decodeImportBuffer(utf8), 'apple 苹果\ncat 猫', 'UTF-8 字节正确解码');
  // GBK 字节：「苹果  apple」（苹=C6BB 果=B9FB）
  const gbk = new Uint8Array([0xC6, 0xBB, 0xB9, 0xFB, 0x20, 0x20, 0x61, 0x70, 0x70, 0x6C, 0x65, 0x0A, 0xC3, 0xA8, 0x20, 0x63, 0x61, 0x74]);
  const decoded = decodeImportBuffer(gbk);
  ok(decoded.includes('苹果'), 'GBK 字节自动识别并解码（苹果）');
  ok(decoded.includes('cat') || decoded.includes('猫'), 'GBK 解码保留后续内容');
}

// ---------- 行格式 ----------
console.log('[text lines]');
{
  eq(parseTextLine('apple 苹果').text, 'apple 苹果', '单空格不拆分：整行为原文（规格要求 2+ 空格或 Tab）');
  const tab = parseTextLine('apple\t苹果');
  eq(tab.text, 'apple', 'Tab 分隔：英文');
  eq(tab.meaning, '苹果', 'Tab 分隔：中文');
  eq(tab.type, 'word', 'Tab 分隔：类型 word');
  const gap = parseTextLine('apple  苹果');
  eq(gap.text, 'apple', '2+ 空格分隔：英文');
  eq(gap.meaning, '苹果', '2+ 空格分隔：中文');
  const phrase = parseTextLine('good morning  早上好');
  eq(phrase.text, 'good morning', '短语 + 2 空格 + 释义');
  eq(phrase.meaning, '早上好', '短语义释');
  eq(phrase.type, 'phrase', '短语类型');
  const sentence = parseTextLine('I like apples very much.');
  eq(sentence.type, 'sentence', '句子类型');
  const single = parseTextLine('banana');
  eq(single.text, 'banana', '无释义行：整行为英文');
  eq(single.meaning, '', '无释义行：释义为空');
  ok(parseTextLine('').blank, '空行标记 blank');
  ok(parseTextLine('   ').blank, '纯空白行标记 blank');
  const quoted = parseTextLine('  apple  苹果  ');
  eq(quoted.text, 'apple', '首尾空白被清理');
}

// ---------- CSV ----------
console.log('[csv]');
{
  const fields = parseCsvLine('apple,苹果,word');
  eq(fields.join('|'), 'apple|苹果|word', '基础 CSV 行');
  eq(parseCsvLine('"apple, pie",苹果派,phrase').join('|'), 'apple, pie|苹果派|phrase', '引号字段内逗号');
  eq(parseCsvLine('"say ""hi""",打招呼').join('|'), 'say "hi"|打招呼', '转义引号');
  // 带表头
  const csv = 'text,meaning,type\napple,苹果,word\ngood morning,早上好,phrase\nI like apples.,我喜欢苹果。';
  const r = parseImportText(csv);
  eq(r.items.length, 3, 'CSV 表头自动识别，3 条数据');
  eq(r.items[0].type, 'word', 'CSV 显式类型 word');
  eq(r.items[1].type, 'phrase', 'CSV 显式类型 phrase');
  eq(r.items[2].type, 'sentence', 'CSV 缺省列时自动识别 sentence');
  eq(r.items[2].meaning, '我喜欢苹果。', 'CSV 缺 type 列时 meaning 对齐');
  // 无表头
  const csv2 = 'apple,苹果,word\nbanana,香蕉,word';
  eq(parseImportText(csv2).items.length, 2, '无表头 CSV 按列序解析');
  // 非法 type
  const csv3 = 'text,meaning,type\napple,苹果,verb';
  eq(parseImportText(csv3).errors.length, 1, '未知 type 报错误行');
}

// ---------- 全文解析：类型识别 / 错误行 / 去重 ----------
console.log('[parse import text]');
{
  const txt = [
    'apple  苹果',
    'good morning  早上好',
    'I like apples very much.  我非常喜欢苹果。',
    'banana\t香蕉',
    'apple  苹果',
    '',
    '   ',
    '  ',
  ].join('\n');
  const r = parseImportText(txt);
  eq(r.items.length, 4, '重复与空行被去掉，4 条有效');
  eq(r.stats.deduped, 1, '去重 1 条');
  eq(r.stats.typeCounts.word, 2, '类型分布：2 单词');
  eq(r.stats.typeCounts.phrase, 1, '类型分布：1 短语');
  eq(r.stats.typeCounts.sentence, 1, '类型分布：1 句子');
  eq(r.items[0].syllables > 0, true, '导入条目带音节估算');
  eq(r.errors.length, 0, '无错误行');
}
{
  // 大小写去重
  const r = parseImportText('apple  苹果\napple  苹果');
  eq(r.items.length, 1, '重复行去重');
  eq(r.stats.deduped, 1, '去重统计');
  // 大小写变体也去重
  const r2 = parseImportText('Apple  苹果\napple  苹果');
  eq(r2.items.length, 1, '大小写变体去重');
}
{
  // existing 跨来源去重
  const r = parseImportText('apple  苹果\ncat  猫', { existing: ['apple'] });
  eq(r.items.length, 1, '与已有词条去重');
  eq(r.items[0].text, 'cat', '保留的是新词条');
}
{
  // 错误行：CSV 非法 type；空文本行
  const r = parseImportText('text,meaning,type\napple,苹果,word\n,没有英文,word\nbanana,香蕉,nonsense');
  eq(r.items.length, 1, '错误行全部跳过');
  eq(r.errors.length, 2, '2 行错误');
  ok(r.errors.every(e => e.lineNo > 0 && e.reason), '错误行带行号与原因');
}

// ---------- 上限 300 条 ----------
console.log('[import cap]');
{
  const lines = [];
  for (let i = 0; i < 310; i++) lines.push(`word${i} 词语${i}`);
  const r = parseImportText(lines.join('\n'));
  eq(r.items.length, 300, '超过 300 条截断到上限');
  eq(r.stats.truncated, 10, '截断 10 条并计入统计');
}

// ---------- 超长句统计 ----------
console.log('[overlong sentences]');
{
  const longSentence = 'This is a really really long sentence that goes well beyond sixty characters in total length for sure.';
  ok(longSentence.replace(/\s+/g, '').length > 60, '样本句子确实超过 60 字符');
  const r = parseImportText(`${longSentence}\napple 苹果`);
  eq(r.stats.overlong, 1, '超长句计数 1');
  eq(r.items.length, 2, '超长句仍可导入（仅提示）');
  ok(overlongHint(1).includes('60'), '提示文案包含 60 字符阈值');
}

console.log(`\nimporter.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
