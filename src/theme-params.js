// 主题参数包：纯数据 + 归一化/重置逻辑（node 可测，浏览器与导出共用）。
// 所有参数仅影响当前会话；导出时随 DATA.params 一起内联。

import { getTheme } from './themes.js';

export const BORDER_SHAPES = ['rounded', 'capsule', 'wave'];
export const LINE_STYLES = ['solid', 'dashed', 'dotted'];
export const BACKGROUND_TYPES = ['stage', 'stars', 'grid', 'gradient'];
export const PARAM_LIMITS = {
  lineWidth: { min: 4, max: 16 },
  effects: { min: 0, max: 100, step: 5 },
  wave: { amplitude: { min: 4, max: 40 }, speed: { min: 0.2, max: 4 }, segments: { min: 4, max: 24 } },
};

function clamp(v, min, max, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
function snapEffects(v, fallback) {
  const n = clamp(v, PARAM_LIMITS.effects.min, PARAM_LIMITS.effects.max, fallback);
  return Math.round(n / PARAM_LIMITS.effects.step) * PARAM_LIMITS.effects.step;
}
function isColor(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v); }

/** 取某模板的完整默认参数包（深拷贝，调用方修改不会污染数据表）。 */
export function defaultThemeParams(themeId) {
  const t = getTheme(themeId);
  const p = t.params;
  return {
    borderShape: p.borderShape,
    lineStyle: p.lineStyle,
    lineWidth: p.lineWidth,
    background: p.background,
    effects: p.effects,
    starColor: p.starColor,
    glow: p.glow,
    wave: { ...p.wave },
  };
}

/** 当前模板的默认 BGM（可被用户手动覆盖）。 */
export function defaultBgmForTheme(themeId) { return getTheme(themeId).bgmId; }

/** 当前模板的默认 BGM 强度（0-100）；恢复模板默认时与曲目一起回归。 */
export function defaultBgmVolumeForTheme(themeId) {
  const v = Number(getTheme(themeId).bgmVolume);
  return Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : 50;
}

/**
 * 把用户覆盖值合并到模板默认值，并逐项做合法性收敛。
 * 非法值一律回落到模板默认，不做抛错（导出文件可能来自旧版本）。
 */
export function normalizeThemeParams(themeId, overrides = {}) {
  const d = defaultThemeParams(themeId);
  const o = overrides && typeof overrides === 'object' ? overrides : {};
  const wave = o.wave && typeof o.wave === 'object' ? o.wave : {};
  return {
    borderShape: BORDER_SHAPES.includes(o.borderShape) ? o.borderShape : d.borderShape,
    lineStyle: LINE_STYLES.includes(o.lineStyle) ? o.lineStyle : d.lineStyle,
    lineWidth: clamp(o.lineWidth, PARAM_LIMITS.lineWidth.min, PARAM_LIMITS.lineWidth.max, d.lineWidth),
    background: BACKGROUND_TYPES.includes(o.background) ? o.background : d.background,
    effects: snapEffects(o.effects, d.effects),
    starColor: isColor(o.starColor) ? o.starColor : d.starColor,
    glow: isColor(o.glow) ? o.glow : d.glow,
    wave: {
      amplitude: clamp(wave.amplitude, PARAM_LIMITS.wave.amplitude.min, PARAM_LIMITS.wave.amplitude.max, d.wave.amplitude),
      speed: clamp(wave.speed, PARAM_LIMITS.wave.speed.min, PARAM_LIMITS.wave.speed.max, d.wave.speed),
      segments: Math.round(clamp(wave.segments, PARAM_LIMITS.wave.segments.min, PARAM_LIMITS.wave.segments.max, d.wave.segments)),
    },
  };
}

/** 恢复该模板默认：等价于以空覆盖重新归一化。 */
export function resetThemeParams(themeId) { return defaultThemeParams(themeId); }

/** 校验参数包是否全部合法（测试与导出自检用）。 */
export function isValidThemeParams(themeId, p) {
  if (!p || typeof p !== 'object') return false;
  const w = p.wave || {};
  return BORDER_SHAPES.includes(p.borderShape)
    && LINE_STYLES.includes(p.lineStyle)
    && BACKGROUND_TYPES.includes(p.background)
    && Number.isFinite(p.lineWidth) && p.lineWidth >= PARAM_LIMITS.lineWidth.min && p.lineWidth <= PARAM_LIMITS.lineWidth.max
    && Number.isFinite(p.effects) && p.effects >= 0 && p.effects <= 100 && p.effects % PARAM_LIMITS.effects.step === 0
    && isColor(p.starColor) && isColor(p.glow)
    && Number.isFinite(w.amplitude) && w.amplitude >= PARAM_LIMITS.wave.amplitude.min && w.amplitude <= PARAM_LIMITS.wave.amplitude.max
    && Number.isFinite(w.speed) && w.speed >= PARAM_LIMITS.wave.speed.min && w.speed <= PARAM_LIMITS.wave.speed.max
    && Number.isFinite(w.segments) && w.segments >= PARAM_LIMITS.wave.segments.min && w.segments <= PARAM_LIMITS.wave.segments.max;
}
