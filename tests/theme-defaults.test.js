// 主题默认 BGM 强度（恢复模板默认的回归）：node tests/theme-defaults.test.js
import { THEMES } from '../src/themes.js';
import { defaultBgmForTheme, defaultBgmVolumeForTheme } from '../src/theme-params.js';

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('  x FAIL: ' + msg); } }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

console.log('[theme bgm volume defaults]');
THEMES.forEach(t => {
  const v = defaultBgmVolumeForTheme(t.id);
  ok(Number.isFinite(v) && v >= 0 && v <= 100 && v % 5 === 0, `${t.name} 默认 BGM 强度为 0-100 且 5% 步进`);
  eq(v, t.bgmVolume, `${t.name} 默认强度取自模板数据表`);
  eq(defaultBgmForTheme(t.id), t.bgmId, `${t.name} 默认曲目仍随模板`);
});
eq(defaultBgmVolumeForTheme('not-exist'), THEMES[0].bgmVolume, '未知模板回退首个模板默认');

console.log(`\ntheme-defaults.test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
