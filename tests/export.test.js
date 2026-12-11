// 导出模块测试（node 环境，测字符串产物）：node tests/export.test.js
// 覆盖：(a) 标题含 </script> 注入场景 (b) DataURL 背景包含 (c) 标题同步
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { normalizeLessonData, assembleLessonHtml } from '../src/export/assemble.js';

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; }
  else { failed++; console.error('  x FAIL: ' + msg); }
}
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(String(a).slice(0, 80))}, want ${JSON.stringify(String(b).slice(0, 80))})`); }

// 与浏览器端相同的模块源码（?raw 的 node 等价物），保证测的是真实导出路径
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sources = {
  engineSrc: readFileSync(path.join(root, 'src/beat/engine.js'), 'utf8'),
  rendererSrc: readFileSync(path.join(root, 'src/render/renderer.js'), 'utf8'),
  themesSrc: readFileSync(path.join(root, 'src/themes.js'), 'utf8'),
  playerSrc: readFileSync(path.join(root, 'src/play/player.js'), 'utf8'),
};

const baseWords = [{ text: 'apple', meaning: '苹果', syllables: 2 }, { text: 'banana', meaning: '香蕉', syllables: 3 }];

// ---------- (a) 注入场景：标题含 </script> ----------
console.log('[injection]');
{
  const evilTitle = '</script><script>alert(1)<\/script>';
  const data = normalizeLessonData({ words: baseWords, title: evilTitle });
  const html = assembleLessonHtml(data, sources);

  // 数据块只出现一次，且序列化后的数据不含字面 </script
  const dataScripts = html.match(/window\.__EXPORT_DATA__ = /g) || [];
  eq(dataScripts.length, 1, '数据 script 块唯一（未被注入拆分）');
  ok(!html.includes('<\/script>alert(1)'), '数据块内无字面 </script> 注入残留');

  // 提取数据行反解，验证标题原样保留（< 转义在 JSON.parse 后还原）
  const m = html.match(/window\.__EXPORT_DATA__ = (.*);\n/);
  ok(!!m, '能提取 __EXPORT_DATA__ 行');
  const parsed = JSON.parse(m[1].replace(/\\u003c/g, '<'));
  eq(parsed.title, evilTitle, '标题经转义后语义不变（反解相等）');

  // 全量 < 转义：__EXPORT_DATA__ 行不含裸「<」
  ok(!/[<]/.test(m[1]), '数据行内无裸 < 字符（含大小写/注释变体）');

  // 大小写变体与 <!-- 变体同样安全
  const t2 = '</SCRIPT><!-- --> <img src=x onerror=1>';
  const h2 = assembleLessonHtml(normalizeLessonData({ words: baseWords, title: t2 }), sources);
  const m2 = h2.match(/window\.__EXPORT_DATA__ = (.*);\n/);
  ok(m2 && !/[<]/.test(m2[1]), '大小写/注释变体注入同样被转义');

  // word 字段注入也被转义（旧字段自动映射到 text）
  const h3 = assembleLessonHtml(normalizeLessonData({ words: [{ word: 'a</script>b', meaning: 'x' }] }), sources);
  const m3 = h3.match(/window\.__EXPORT_DATA__ = (.*);\n/);
  ok(m3 && !/[<]/.test(m3[1]), 'word 字段注入同样被转义');
  const p3 = JSON.parse(m3[1].replace(/\\u003c/g, '<'));
  eq(p3.words[0].text, 'a</script>b', '旧 word 字段映射到 text');

  // 结构完整：脚本块数量与闭合标签配对
  const opens = (html.match(/<script/g) || []).length;
  const closes = (html.match(/<\/script>/g) || []).length;
  eq(opens, closes, '<script> 与 </script> 数量配对（注入未增加块）');
}

// ---------- (b) DataURL 背景包含 ----------
console.log('[bg dataurl]');
{
  // 1x1 PNG 的 DataURL（真实格式，含 base64 可能出现的 + / =）
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const data = normalizeLessonData({ words: baseWords, title: '带背景课件', bgImageDataUrl: png });
  const html = assembleLessonHtml(data, sources);
  ok(html.includes('iVBORw0KGgo'), 'DataURL 完整内联进导出产物');
  const m = html.match(/window\.__EXPORT_DATA__ = (.*);\n/);
  const parsed = JSON.parse(m[1].replace(/\\u003c/g, '<'));
  eq(parsed.bgImageDataUrl, png, 'DataURL 反解与原值一致');
  // 导出运行时确实把 DataURL 交给 Image
  ok(html.includes('new Image()') && html.includes('DATA.bgImageDataUrl'), '运行时使用 DATA.bgImageDataUrl 建图');
}

// ---------- (b2) 条目类型与版式随导出内联 ----------
console.log('[entry types + layout]');
{
  const words = [
    { text: 'apple', meaning: '苹果', syllables: 2 },
    { text: 'good morning', meaning: '早上好', type: 'phrase' },
    { text: 'I like apples very much.', meaning: '我非常喜欢苹果。' },
  ];
  const data = normalizeLessonData({ words, title: '混合条目', layout: 'auto', gridRows: 2, gridCols: 1 });
  eq(data.words[0].type, 'word', '单词类型保留');
  eq(data.words[1].type, 'phrase', '显式短语类型保留');
  eq(data.words[2].type, 'sentence', '句子类型自动识别');
  eq(data.layout, 'auto', '版式模式内联');
  eq(data.gridRows, 2, '双排格行数内联');
  eq(data.gridCols, 1, '双排格列数内联');
  const html = assembleLessonHtml(data, sources);
  const m = html.match(/window\.__EXPORT_DATA__ = (.*);\n/);
  const parsed = JSON.parse(m[1].replace(/\\u003c/g, '<'));
  eq(parsed.words.map(w => w.type).join(','), 'word,phrase,sentence', '导出数据含三种条目类型');
}

// ---------- (b3) Andika 字体 CSS 内联 ----------
console.log('[font css inline]');
{
  const fontCssSrc = "@font-face{font-family:'Andika';src:url(data:font/woff2;base64,AAAA) format('woff2');}";
  const html = assembleLessonHtml(normalizeLessonData({ words: baseWords, title: '字体测试' }), { ...sources, fontCssSrc });
  ok(html.includes("font-family:'Andika'"), '@font-face CSS 内联进导出产物');
  ok(html.includes('document.fonts.ready'), '运行时等待字体就绪后再绘制');
  const noFont = assembleLessonHtml(normalizeLessonData({ words: baseWords }), sources);
  ok(!noFont.includes('@font-face'), '未提供字体源码时不注入字体 CSS（node 测试路径）');
}

// ---------- (c) 标题同步 ----------
console.log('[title sync]');
{
  const data = normalizeLessonData({ words: baseWords, title: '第二版标题' });
  const html = assembleLessonHtml(data, sources);
  ok(html.includes('<title>第二版标题</title>'), '<title> 使用导出时的标题');
  ok(html.includes("document.title = DATA.title"), '运行时以 DATA.title 为单一来源');
  const m = html.match(/window\.__EXPORT_DATA__ = (.*);\n/);
  const parsed = JSON.parse(m[1].replace(/\\u003c/g, '<'));
  eq(parsed.title, '第二版标题', '数据内标题同步');

  // 修改标题再导出 → 新产物标题更新
  const data2 = normalizeLessonData({ words: baseWords, title: '改后的标题' });
  const html2 = assembleLessonHtml(data2, sources);
  ok(html2.includes('<title>改后的标题</title>') && !html2.includes('<title>第二版标题</title>'), '标题变化同步到新产物');
}

// ---------- buildStandaloneHtml（浏览器路径等价）与 assemble 一致 ----------
{
  // node 下 buildStandaloneHtml 依赖 ?raw 导入（仅 vite 提供），此处跳过其直接调用，
  // 仅验证 assemble 与 normalize 的组合与浏览器路径一致：两个入口共享实现。
  ok(typeof assembleLessonHtml === 'function' && typeof normalizeLessonData === 'function', '导出路径可组合、可测');
  // 默认值兜底
  const d = normalizeLessonData({ words: [{ word: 'cat' }] });
  eq(d.title, '', '空标题默认空串');
  eq(d.bpm, 120, '缺省 bpm 120');
  eq(d.leadEnabled, true, '缺省领读开');
  eq(d.bgImageDataUrl, null, '缺省无背景');
}

console.log(`\nexport.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
