// 主题参数覆盖 / 恢复默认 / 导出完整性 / 波浪与星空参数合法性：node tests/theme-params.test.js
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  defaultThemeParams, normalizeThemeParams, resetThemeParams, isValidThemeParams,
  BORDER_SHAPES, LINE_STYLES, BACKGROUND_TYPES, PARAM_LIMITS,
} from '../src/theme-params.js';
import { THEMES } from '../src/themes.js';
import { makeStarField } from '../src/render/renderer.js';
import { normalizeLessonData, assembleLessonHtml } from '../src/export/assemble.js';
import { BGM_TRACKS } from '../src/bgm.js';

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('  x FAIL: ' + msg); } }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(path.join(root, rel), 'utf8');

console.log('[theme defaults]');
eq(THEMES.length, 6, '6 套主题参数包');
THEMES.forEach(t => {
  const p = defaultThemeParams(t.id);
  ok(isValidThemeParams(t.id, p), `${t.name} 默认参数全部合法`);
  ok(BORDER_SHAPES.includes(p.borderShape) && LINE_STYLES.includes(p.lineStyle) && BACKGROUND_TYPES.includes(p.background), `${t.name} 枚举值合法`);
  ok(p.lineWidth >= 4 && p.lineWidth <= 16, `${t.name} 线条粗细在 4-16`);
  ok(p.effects >= 0 && p.effects <= 100 && p.effects % 5 === 0, `${t.name} 特效浓度为 5% 步进`);
  ok(/^#[0-9a-f]{6}$/i.test(p.starColor) && /^#[0-9a-f]{6}$/i.test(p.glow), `${t.name} 星点色/辉光色为原创色值`);
  ok(p.wave.amplitude >= 4 && p.wave.amplitude <= 40 && p.wave.speed >= 0.2 && p.wave.speed <= 4 && p.wave.segments >= 4 && p.wave.segments <= 24, `${t.name} 波浪参数在合法区间`);
  ok(BGM_TRACKS.some(b => b.id === t.bgmId), `${t.name} 默认 BGM 指向曲库`);
  ok(!!t.bgmId && !!t.params && !!t.grid.mode, `${t.name} 数据表字段齐全`);
});
eq(new Set(THEMES.map(t => t.bgmId)).size, 6, '6 主题默认曲互不重复');

console.log('[override + clamp]');
{
  const p = normalizeThemeParams('bright-stage', {
    borderShape: 'wave', lineStyle: 'dotted', lineWidth: 99, background: 'stars', effects: 13,
    wave: { amplitude: 99, speed: -3, segments: 1 },
  });
  eq(p.borderShape, 'wave', '边框形状覆盖为波浪');
  eq(p.lineStyle, 'dotted', '线条样式覆盖为点线');
  eq(p.lineWidth, 16, '线条粗细上界收敛到 16');
  eq(p.background, 'stars', '背景类型覆盖为星空');
  eq(p.effects, 15, '特效浓度吸附到 5% 步进');
  eq(p.wave.amplitude, 40, '波浪幅度上界收敛');
  eq(p.wave.speed, 0.2, '波浪速度下界收敛');
  eq(p.wave.segments, 4, '波浪分段下界收敛');
  ok(isValidThemeParams('bright-stage', p), '收敛后的覆盖参数仍全部合法');

  const q = normalizeThemeParams('neon-night', {
    borderShape: 'bad', lineStyle: null, background: 'x', lineWidth: -5, effects: 999,
    starColor: 'red', glow: 'none', wave: { amplitude: NaN, speed: NaN, segments: NaN },
  });
  const d = defaultThemeParams('neon-night');
  eq(q.borderShape, d.borderShape, '非法边框形状回落默认');
  eq(q.lineStyle, d.lineStyle, '非法线条样式回落默认');
  eq(q.background, d.background, '非法背景类型回落默认');
  eq(q.lineWidth, PARAM_LIMITS.lineWidth.min, '越界线宽收敛到下界');
  eq(q.effects, PARAM_LIMITS.effects.max, '越界浓度收敛到上界');
  eq(q.starColor, d.starColor, '非法星点色回落默认');
  eq(q.glow, d.glow, '非法辉光色回落默认');
  eq(JSON.stringify(q.wave), JSON.stringify(d.wave), '非法波浪参数回落默认');

  const r = normalizeThemeParams('starry-mono', { lineWidth: 3, effects: 0, background: 'gradient' });
  eq(r.lineWidth, PARAM_LIMITS.lineWidth.min, '线宽下界 4 可用');
  eq(r.effects, 0, '特效 0% 可用（关闭粒子/网格增强）');
  eq(r.background, 'gradient', '渐变背景可用');
}
{
  const custom = normalizeThemeParams('wave-rhythm', { borderShape: 'capsule', effects: 100 });
  const reset = resetThemeParams('wave-rhythm');
  eq(JSON.stringify(reset), JSON.stringify(defaultThemeParams('wave-rhythm')), '恢复默认 = 模板默认深拷贝');
  ok(reset.borderShape !== custom.borderShape && reset.effects !== custom.effects, '恢复默认清掉覆盖值');
  reset.wave.amplitude = -1;
  ok(defaultThemeParams('wave-rhythm').wave.amplitude > 0, '默认包不被外部修改污染');
}

console.log('[stars + wave legality]');
{
  const stars = makeStarField('neon-night', 120);
  eq(stars.length, 120, '星野生成 120 颗候选星');
  ok(stars.every(s => s.x >= 0 && s.x <= 1920 && s.y >= 0 && s.y <= 1080), '星点坐标在画布内');
  ok(stars.every(s => s.phase >= 0 && s.phase <= Math.PI * 2 && s.speed >= 0.5 && s.speed <= 2.7), '随机相位/速度在合法区间');
  ok(stars.some(s => s.cross), '含十字星');
  eq(stars, makeStarField('neon-night', 120), '同 seed 星野可复现（缓存）');
  const rendererSrc = read('src/render/renderer.js');
  ok(rendererSrc.includes('Math.sin') && rendererSrc.includes('params.wave.amplitude'), '波浪边框由正弦与参数幅度驱动');
  ok(rendererSrc.includes('shadowBlur') && rendererSrc.includes('ctx.strokeText'), '辉光分层与渐变描边标题已实现');
}

console.log('[export completeness]');
const sources = {
  engineSrc: read('src/beat/engine.js'),
  rendererSrc: read('src/render/renderer.js'),
  geometrySrc: read('src/render/geometry.js'),
  layoutSrc: read('src/render/layout.js'),
  themesSrc: read('src/themes.js'),
  themeParamsSrc: read('src/theme-params.js'),
  bgmSrc: read('src/bgm.js'),
  voiceSrc: read('src/voice.js'),
  playerSrc: read('src/play/player.js'),
};
{
  const params = normalizeThemeParams('wave-rhythm', { borderShape: 'wave', background: 'stars', effects: 100, lineWidth: 16 });
  const data = normalizeLessonData({
    words: [{ word: 'apple', meaning: '苹果', syllables: 2 }],
    themeId: 'wave-rhythm', themeParams: params,
    bgmId: 'focus-mode', bgmVolume: 0, leadVoice: 'Daniel', followVoice: 'Samantha',
  });
  eq(data.themeParams.borderShape, 'wave', '导出数据含波浪边框参数');
  eq(data.themeParams.background, 'stars', '导出数据含星空背景参数');
  eq(data.themeParams.effects, 100, '导出数据含特效浓度');
  eq(data.themeParams.lineWidth, 16, '导出数据含线条粗细');
  eq(data.bgmId, 'focus-mode', '导出数据含 BGM 选择');
  eq(data.bgmVolume, 0, '导出数据含 0% 音量（关闭）');
  eq(data.leadVoice, 'Daniel', '导出数据含领读声音');
  eq(data.followVoice, 'Samantha', '导出数据含跟读声音');

  const html = assembleLessonHtml(data, sources);
  const m = html.match(/window\.__EXPORT_DATA__ = (.*);\n/);
  ok(!!m, '能提取导出数据行');
  const parsed = JSON.parse(m[1].replace(/\\u003c/g, '<'));
  eq(JSON.stringify(parsed.themeParams), JSON.stringify(params), '参数包经序列化反解一致');
  ok(!/[<]/.test(m[1]), '新增参数同样受全量 < 转义保护');
  ['DATA.themeParams', 'DATA.bgmId', 'DATA.bgmVolume', 'DATA.leadVoice', 'DATA.followVoice'].forEach(token =>
    ok(html.includes(token), `导出运行时使用 ${token}`));
  ok(html.includes('class BgmEngine') && html.includes('loopStart') && html.includes('resolveVoice'), 'BGM 与声音回退逻辑内联进导出');
  ok(html.includes('requestAnimationFrame(loop)') && html.includes('startOrToggle'), '离线动画与点击播放/暂停一致');
  ok(html.includes("document.title = DATA.title"), '标题单一来源未被破坏');
}
{
  const defaultData = normalizeLessonData({ themeId: 'neon-night' });
  eq(defaultData.bgmId, 'neon-night' === '' ? '' : THEMES.find(t => t.id === 'neon-night').bgmId, '缺省 BGM 随模板');
  eq(defaultData.bgmVolume, 50, '缺省 BGM 强度 50%');
  eq(defaultData.leadVoice, '', '缺省声音名为空（运行时回退默认）');
  eq(defaultData.themeParams.background, 'stage', '缺省参数取模板默认（舞台）');
  const minimal = assembleLessonHtml(defaultData, { engineSrc: '', rendererSrc: '', themesSrc: '', playerSrc: '' });
  ok(minimal.includes('__EXPORT_DATA__'), '旧 sources 形状仍可拼装（回归兼容）');
}

console.log(`\ntheme-params.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
