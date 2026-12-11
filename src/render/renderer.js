// 节拍闪读渲染器：1920×1080 逻辑分辨率 canvas。
// 纯渲染函数：renderFrame(ctx, state) 幂等地画一帧；不管理播放循环。
// W-003 P1：版式参数化（quad 2×2 / double rows×cols 默认 2×1 / single 1×1 铺满），
// 不换行、不分页，过长自动缩字号；格位点亮沿用引擎的洗牌序。
// 星空粒子 / 网格 / 波浪边框 / 辉光 / 渐变描边标题均由参数包驱动。

import { getTheme } from '../themes.js';
import { normalizeThemeParams } from '../theme-params.js';
import { computeGridRects, effectiveLayout, pickFontSize, EN_FONT, CN_FONT } from './layout.js';

export const W = 1920;
export const H = 1080;

/** 版式内容盒子：避开标题区与词带区。 */
export const CONTENT_BOX = { x: 140, y: 220, w: W - 280, h: H - 220 - 200 };
/** 最小字号（1920×1080 逻辑分辨率下）。 */
export const MIN_FONT_PX = 32;

const STAR_CACHE = new Map();

/** 确定性伪随机星野：同一 seed 得到同一布局，闪烁靠相位/速度驱动。 */
export function makeStarField(seed, count = 120) {
  const key = seed + ':' + count;
  if (STAR_CACHE.has(key)) return STAR_CACHE.get(key);
  let s = hashSeed(seed);
  const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  const stars = Array.from({ length: count }, () => ({
    x: rnd() * W,
    y: rnd() * H,
    r: 1 + rnd() * 2.6,
    phase: rnd() * Math.PI * 2,
    speed: 0.5 + rnd() * 2.2,
    cross: rnd() < 0.16,
  }));
  STAR_CACHE.set(key, stars);
  return stars;
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0 || 1;
}

/**
 * 绘制一帧。
 * @param {object} state
 *   themeId, themeParams, title, subtitle, words(条目数组), currentIndex,
 *   currentCell, currentSyllableIndex(当前点亮单元序), entryCells(当前条目格位表),
 *   currentRole, layout('quad'|'double'|'single'), gridRows, gridCols,
 *   bgImage, bgmName, credit, showPills, time(ms), beatPhase(0-1)
 */
export function renderFrame(ctx, state) {
  const theme = getTheme(state.themeId);
  const params = normalizeThemeParams(state.themeId, state.themeParams || state.params || {});
  const time = Number.isFinite(state.time) ? state.time : 0;
  const beatPhase = Math.max(0, Math.min(1, Number(state.beatPhase) || 0));
  const intensity = params.effects / 100;

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  drawBackground(ctx, theme, params, time, intensity);
  if (state.bgImage) {
    ctx.globalAlpha = 1;
    drawCover(ctx, state.bgImage);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
  }

  drawGrid(ctx, theme, params, intensity);
  if (params.background === 'stars' && intensity > 0) drawStars(ctx, theme, params, time, intensity);
  drawCells(ctx, theme, state, params, time, beatPhase, intensity);
  drawTitle(ctx, theme, state, params);
  if (state.showPills !== false) drawPills(ctx, theme, state);
  drawFooter(ctx, theme, state);

  ctx.restore();
}

function drawBackground(ctx, theme, params, time, intensity) {
  const { bg } = theme;
  if (params.background === 'stars' && theme.dark && bg.stops.length >= 2) {
    const g = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 1300);
    g.addColorStop(0, bg.stops[0]);
    g.addColorStop(1, bg.stops[bg.stops.length - 1]);
    ctx.fillStyle = g;
  } else if (bg.type === 'radial') {
    const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 1200);
    g.addColorStop(0, bg.stops[0]);
    g.addColorStop(0.6, bg.stops[1] || bg.stops[0]);
    g.addColorStop(1, bg.stops[bg.stops.length - 1]);
    ctx.fillStyle = g;
  } else if (bg.type === 'linear') {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, bg.stops[0]);
    g.addColorStop(0.5, bg.stops[1] || bg.stops[0]);
    g.addColorStop(1, bg.stops[bg.stops.length - 1]);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = bg.stops[0];
  }
  ctx.fillRect(0, 0, W, H);
}

function drawCover(ctx, img) {
  const iw = img.width || img.naturalWidth;
  const ih = img.height || img.naturalHeight;
  if (!iw || !ih) return;
  const scale = Math.max(W / iw, H / ih);
  const dw = iw * scale, dh = ih * scale;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

function drawStars(ctx, theme, params, time, intensity) {
  const count = Math.min(120, Math.round(18 + intensity * 102));
  const stars = makeStarField(theme.id, 120);
  // 浅色主题下用前景文字色画星点，保证星空层在亮背景上仍可见
  const starPaint = theme.dark ? params.starColor : theme.text.primary;
  ctx.save();
  ctx.fillStyle = starPaint;
  ctx.strokeStyle = starPaint;
  for (let i = 0; i < count; i++) {
    const s = stars[i];
    const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(time * 0.001 * s.speed + s.phase));
    ctx.globalAlpha = Math.min(1, (0.25 + 0.75 * intensity) * twinkle);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    if (s.cross) {
      const len = s.r * 5 * twinkle;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(s.x - len, s.y); ctx.lineTo(s.x + len, s.y);
      ctx.moveTo(s.x, s.y - len); ctx.lineTo(s.x, s.y + len);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawGrid(ctx, theme, params, intensity) {
  const { color, gap } = theme.grid;
  const mode = theme.grid.mode === 'dot' ? 'dot' : 'line';
  const baseAlpha = params.background === 'grid' ? 0.9 : 0.3;
  ctx.save();
  ctx.globalAlpha = baseAlpha * (0.2 + 0.8 * intensity);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1, params.lineWidth / 4);
  setDash(ctx, params);
  const step = gap + 22;
  if (mode === 'dot') {
    for (let x = gap; x < W; x += step) {
      for (let y = gap; y < H; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    ctx.beginPath();
    for (let x = gap; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = gap; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
  }
  ctx.restore();
}

function setDash(ctx, params) {
  const w = Math.max(3, params.lineWidth);
  if (params.lineStyle === 'dashed') ctx.setLineDash([w * 3, w * 2]);
  else if (params.lineStyle === 'dotted') { ctx.setLineDash([w * 0.2, w * 1.6]); ctx.lineCap = 'round'; }
  else ctx.setLineDash([]);
}

/** 当前条目 + 版式状态：格位矩形、点亮集合、激活格。 */
function layoutState(state) {
  const item = state.words && state.words[state.currentIndex];
  const layout = effectiveLayout(state.layout, item ? item.type : 'word');
  const rects = computeGridRects(layout, state.gridRows, state.gridCols, CONTENT_BOX);
  const entryCells = Array.isArray(state.entryCells) && state.entryCells.length
    ? state.entryCells
    : [0];
  // 已点亮格：当前单元（含补白停在最后单元）之前的所有格位
  const unitIdx = Math.max(0, Number.isFinite(state.currentSyllableIndex) ? state.currentSyllableIndex : 0);
  const litSet = new Set();
  for (let u = 0; u <= unitIdx && u < entryCells.length; u++) litSet.add(entryCells[u]);
  const activeCell = Math.max(0, Math.min(rects.length - 1, Number(state.currentCell) || 0));
  return { item, layout, rects, entryCells, litSet, activeCell };
}

function drawCells(ctx, theme, state, params, time, beatPhase, intensity) {
  const ls = layoutState(state);
  const item = ls.item;
  const isSingle = ls.layout === 'single';

  ls.rects.forEach((rect, i) => {
    const { x, y, w, h } = rect;
    const isMale = i % 2 === 0;
    const colors = isMale ? theme.cells.male : theme.cells.female;
    const lit = ls.litSet.has(i);
    const active = state.currentIndex >= 0 && ls.activeCell === i && lit;
    const path = cellPath(x, y, w, h, params, time, beatPhase, i);

    ctx.save();
    ctx.fillStyle = active ? colors[0]
      : lit ? (theme.dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.28)')
      : (theme.dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.06)');
    ctx.fill(path);
    setDash(ctx, params);
    ctx.strokeStyle = active ? colors[1] : theme.grid.color;
    ctx.lineWidth = active ? params.lineWidth + 2 : params.lineWidth;
    if (active) {
      // 分层辉光：外圈大范围 + 内圈锐利描边，浓度参数控制外圈强度
      ctx.shadowColor = params.glow;
      ctx.shadowBlur = 18 + 34 * intensity;
      ctx.stroke(path);
      ctx.shadowBlur = 8;
      ctx.lineWidth = Math.max(2, params.lineWidth);
      ctx.stroke(path);
    } else {
      ctx.stroke(path);
    }
    ctx.restore();

    // 格位标签（single 铺满格不标领读/跟读）
    if (!isSingle) {
      ctx.save();
      ctx.fillStyle = theme.text.secondary;
      ctx.font = `600 26px ${CN_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(isMale ? '领读' : '跟读', x + 28, y + 22);
      ctx.restore();
    }

    // 已点亮格内绘制条目文本（当前格高亮，其余已点亮格降透明度）
    if (item && lit) {
      drawEntryInBox(ctx, theme, item, { x, y, w, h }, params, intensity, isSingle, active);
      if (active && !isSingle && state.currentSyllableIndex != null) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        const count = Math.max(1, state.currentSyllableIndex + 1);
        const dotR = Math.max(7, Math.min(11, w / 60));
        for (let d = 0; d < Math.min(count, 12); d++) {
          ctx.beginPath();
          ctx.arc(x + 40 + d * (dotR * 2 + 8), y + h - 36, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  });
}

/** 在格内绘制条目：主文本自适应缩字号（不换行），single 版式加音标与中文。 */
function drawEntryInBox(ctx, theme, item, rect, params, intensity, isSingle, active) {
  const text = String(item.text ?? item.word ?? '');
  if (!text) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = active ? 1 : 0.62;

  if (isSingle) {
    // 单格铺满：词条 + 音标 + 中文
    const mainSize = pickFontSize(text, rect.w, rect.h * 0.42, MIN_FONT_PX, 0.5);
    ctx.shadowColor = params.glow;
    ctx.shadowBlur = 10 + 22 * intensity;
    ctx.fillStyle = theme.text.primary;
    ctx.font = `900 ${mainSize}px ${EN_FONT}`;
    ctx.fillText(text, rect.x + rect.w / 2, rect.y + rect.h * 0.38);
    ctx.shadowBlur = 0;
    let nextY = rect.y + rect.h * 0.38 + mainSize * 0.72;
    if (item.phonetic) {
      ctx.fillStyle = theme.text.secondary;
      ctx.font = `400 ${Math.min(46, rect.h * 0.09)}px ${EN_FONT}`;
      ctx.fillText(item.phonetic, rect.x + rect.w / 2, nextY);
      nextY += Math.min(46, rect.h * 0.09) * 1.4;
    }
    if (item.meaning) {
      const cnSize = pickFontSize(item.meaning, rect.w, 56, MIN_FONT_PX, 1.0);
      ctx.fillStyle = theme.text.secondary;
      ctx.font = `700 ${cnSize}px ${CN_FONT}`;
      ctx.fillText(item.meaning, rect.x + rect.w / 2, nextY + 10);
    }
  } else {
    const mainSize = pickFontSize(text, rect.w, rect.h * 0.44, MIN_FONT_PX, 0.52);
    ctx.shadowColor = params.glow;
    ctx.shadowBlur = 10 + 22 * intensity;
    ctx.fillStyle = theme.text.primary;
    ctx.font = `900 ${mainSize}px ${EN_FONT}`;
    ctx.fillText(text, rect.x + rect.w / 2, rect.y + rect.h / 2 - 10);
    ctx.shadowBlur = 0;
    if (item.meaning) {
      const cnSize = Math.min(40, rect.h * 0.13);
      ctx.fillStyle = theme.text.secondary;
      ctx.font = `400 ${cnSize}px ${CN_FONT}`;
      ctx.fillText(item.meaning, rect.x + rect.w / 2, rect.y + rect.h / 2 + mainSize * 0.62 + 8);
    }
  }
  ctx.restore();
}

function cellPath(x, y, w, h, params, time, beatPhase, index) {
  const path = typeof Path2D === 'function' ? new Path2D() : {
    moveTo() {}, lineTo() {}, arcTo() {}, closePath() {},
  };
  if (params.borderShape === 'wave') {
    const seg = Math.max(4, Math.min(24, params.wave.segments));
    const amp = params.wave.amplitude * (0.5 + 0.5 * Math.abs(Math.sin(beatPhase * Math.PI * 2 + index * 0.65)));
    const stepX = w / seg, stepY = h / seg;
    const phase = time * 0.002 * params.wave.speed;
    const wobble = (k, side) => amp * Math.sin((k / seg) * Math.PI * 4 + phase + side * 1.1 + index * 0.4);
    path.moveTo(x, y);
    for (let i = 0; i <= seg; i++) path.lineTo(x + i * stepX, y + wobble(i, 0));
    for (let i = 1; i <= seg; i++) path.lineTo(x + w + wobble(i, 1), y + i * stepY);
    for (let i = seg - 1; i >= 0; i--) path.lineTo(x + i * stepX, y + h + wobble(i, 2));
    for (let i = seg - 1; i >= 1; i--) path.lineTo(x + wobble(i, 3), y + i * stepY);
    path.closePath();
  } else {
    const r = params.borderShape === 'capsule' ? Math.min(h / 2, w / 2) : 24;
    path.moveTo(x + r, y);
    path.arcTo(x + w, y, x + w, y + h, r);
    path.arcTo(x + w, y + h, x, y + h, r);
    path.arcTo(x, y + h, x, y, r);
    path.arcTo(x, y, x + w, y, r);
    path.closePath();
  }
  return path;
}

function drawTitle(ctx, theme, state, params) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
  if (state.title) {
    const g = ctx.createLinearGradient(W / 2 - 420, 0, W / 2 + 420, 110);
    g.addColorStop(0, theme.accent);
    g.addColorStop(0.5, theme.text.primary);
    g.addColorStop(1, theme.accent);
    const titleSize = pickFontSize(state.title, 1000, 76, MIN_FONT_PX, 0.9);
    ctx.font = `900 ${titleSize}px ${/[\u4e00-\u9fff]/.test(state.title) ? CN_FONT : EN_FONT}`;
    ctx.lineWidth = Math.max(2, params.lineWidth / 2);
    ctx.strokeStyle = theme.dark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.22)';
    ctx.strokeText(state.title, W / 2, 38);
    ctx.fillStyle = g;
    ctx.shadowColor = params.glow;
    ctx.shadowBlur = 12;
    ctx.fillText(state.title, W / 2, 38);
    ctx.shadowBlur = 0;
  }
  if (state.subtitle) {
    ctx.font = `400 34px ${/[\u4e00-\u9fff]/.test(state.subtitle) ? CN_FONT : EN_FONT}`;
    ctx.fillStyle = theme.text.secondary;
    ctx.fillText(state.subtitle, W / 2, 130);
  }
  ctx.restore();
}

function drawPills(ctx, theme, state) {
  if (!state.words.length) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const gap = 14;
  const rowsMax = 3;
  const count = state.words.length;
  // 自适应胶囊宽度：300 条也能排下（每行多列、最多 3 行，超出折叠）
  const maxRowW = W - 120;
  let pillW = Math.floor((maxRowW - gap) / Math.min(count, 10)) - gap;
  pillW = Math.max(56, Math.min(120, pillW));
  const pillH = 44;
  const perRow = Math.max(1, Math.floor((maxRowW + gap) / (pillW + gap)));
  const rowsNeeded = Math.ceil(count / perRow);
  const shown = Math.min(count, perRow * rowsMax);
  const rowsShown = Math.min(rowsNeeded, rowsMax);
  const startY = H - 130 - (rowsShown - 1) * (pillH + 10);
  ctx.font = '500 24px ' + EN_FONT;
  let idx = 0;
  for (let r = 0; r < rowsShown && idx < shown; r++) {
    const inRow = Math.min(perRow, shown - r * perRow);
    const rowW = inRow * (pillW + gap) - gap;
    let x = (W - rowW) / 2;
    const y = startY + r * (pillH + 10);
    for (let c = 0; c < inRow; c++, idx++) {
      const active = idx === state.currentIndex;
      ctx.fillStyle = active ? theme.accent : 'rgba(255,255,255,0.10)';
      roundRect(ctx, x, y, pillW, pillH, 22);
      ctx.fill();
      ctx.fillStyle = active ? '#fff' : theme.text.secondary;
      const label = String(state.words[idx].text ?? state.words[idx].word ?? '');
      ctx.fillText(label, x + pillW / 2, y + pillH / 2 + 1, pillW - 12);
      x += pillW + gap;
    }
  }
  if (count > shown) {
    ctx.fillStyle = theme.text.secondary;
    ctx.font = '500 22px ' + CN_FONT;
    ctx.textAlign = 'right';
    ctx.fillText(`+${count - shown}`, W - 50, startY + rowsShown * (pillH + 10) + 8);
  }
  ctx.restore();
}

function drawFooter(ctx, theme, state) {
  ctx.save();
  ctx.textBaseline = 'bottom';
  ctx.font = '400 24px ' + CN_FONT;
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text.secondary;
  ctx.fillText('♪ ' + (state.bgmName || theme.bgmLabel || ''), 40, H - 36);
  if (state.credit) {
    ctx.textAlign = 'right';
    ctx.fillText(state.credit, W - 40, H - 36);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
