// 节拍闪读渲染器：1920×1080 逻辑分辨率 canvas。
// W-003r 视觉重建：预渲染舞台背景板（底板 + 光效层）+ 前景不透明近白纸卡。
// - 背景：主题 stage 背景图（fx 层透明度随「特效浓度」），或星空/网格/渐变程序化背景。
// - 卡片：波边/圆角/胶囊，不透明近白，每卡固定强调色（蓝/红/近黑/琥珀），
//   当前卡描边光晕略强；非当前卡保持满亮度（不得整卡压暗）。
// - 单词：按卡宽/卡高拟合，短词顶满、长词缩字号不换行；下限 32px。
// - 无「领读/跟读」标签；中文提示单独浮在舞台上方；顶部 90% 宽深色胶囊词条；
//   左下进度、右下圆形控制按钮；出场 170ms 缩放淡入；3-2-1 只在场次开头一次。
// - 英文字体 Andika（OFL），中文回退系统黑体。

import { getTheme } from '../themes.js';
import { normalizeThemeParams } from '../theme-params.js';
import {
  W, H, CARD_BOX, CARD_FILL_TOP, CARD_FILL_BOTTOM, CARD_ACCENTS,
  PILL_BAND, MEANING_LAYOUT, FOOTER_LAYOUT,
  computeCardRects, accentForCell, fitWordFont, wavePolygon, roundedPolygon,
} from './geometry.js';
import {
  effectiveLayout, resolveDisplayEntry, computeLitCells, countdownNumber, EN_FONT, CN_FONT,
} from './layout.js';

export { W, H };
/** 兼容旧调用：卡片内容盒。 */
export const CONTENT_BOX = CARD_BOX;

const STAGE_INK = '#f5f7ff';
const STAR_CACHE = new Map();
const CONFETTI_COLORS = ['#ffd24d', '#ff8a3d', '#5b9bd5', '#8f6bff', '#ff5d8f', '#39c26d'];
const ENTER_MS = 170; // 出场动画 120–200ms

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0 || 1;
}

/** 确定性伪随机序列。 */
function seededList(seed, count, make) {
  let s = hashSeed(String(seed));
  const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  return Array.from({ length: count }, () => make(rnd));
}

/** 确定性伪随机星野（星空背景 / 导出复用）。 */
export function makeStarField(seed, count = 120) {
  const key = seed + ':' + count;
  if (STAR_CACHE.has(key)) return STAR_CACHE.get(key);
  const stars = seededList(seed, count, rnd => ({
    x: rnd() * W,
    y: rnd() * H,
    r: 1 + rnd() * 2.6,
    phase: rnd() * Math.PI * 2,
    speed: 0.5 + rnd() * 2.2,
    cross: rnd() < 0.14,
  }));
  STAR_CACHE.set(key, stars);
  return stars;
}

function makeConfetti(seed, count = 90) {
  return seededList(seed, count, rnd => ({
    x: rnd() * W,
    y0: rnd() * H,
    w: 8 + rnd() * 10,
    h: 5 + rnd() * 8,
    speed: 0.5 + rnd() * 1.2,
    phase: rnd() * Math.PI * 2,
    sway: 20 + rnd() * 50,
    color: CONFETTI_COLORS[Math.floor(rnd() * CONFETTI_COLORS.length)],
    rot: rnd() * Math.PI,
  }));
}

export function hexToRgba(hex, alpha) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return `rgba(255,255,255,${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** 判断已加载图片可用（Node 测试无图片时返回 false）。 */
function imageReady(img) {
  if (!img) return false;
  if (typeof img.naturalWidth === 'number') return img.complete !== false && img.naturalWidth > 0;
  return typeof img.width === 'number' && img.width > 0;
}

function drawCover(ctx, img) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(W / iw, H / ih);
  const dw = iw * scale, dh = ih * scale;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

/** 文本墨迹测量适配器（浏览器用真实 bbox；无浏览器环境保守估算）。 */
function measureInk(ctx, text, fontPx) {
  const t = String(text || '');
  const fallbackW = 0.55 * fontPx * Math.max(1, t.length);
  const fallbackInk = 0.72 * fontPx;
  if (!ctx || typeof ctx.measureText !== 'function') return { width: fallbackW, inkHeight: fallbackInk };
  const m = ctx.measureText(t || 'x');
  const w = Number(m && m.width);
  const asc = Number(m && m.actualBoundingBoxAscent);
  const desc = Number(m && m.actualBoundingBoxDescent);
  const ink = (Number.isFinite(asc) && asc > 0 ? asc : 0) + (Number.isFinite(desc) && desc > 0 ? desc : 0);
  return {
    width: Number.isFinite(w) && w > 0 ? w : fallbackW,
    inkHeight: ink > 0 ? ink : fallbackInk,
  };
}

function pathFromPoints(ctx, pts) {
  ctx.beginPath();
  if (!pts.length) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** 线条样式：实线/虚线/点线（线宽驱动虚线节奏）。 */
function applyLineStyle(ctx, params) {
  const lw = Math.max(1, params.lineWidth);
  if (params.lineStyle === 'dashed') {
    ctx.setLineDash([lw * 2.6, lw * 1.8]);
  } else if (params.lineStyle === 'dotted') {
    ctx.setLineDash([lw * 0.15, lw * 1.7]);
    ctx.lineCap = 'round';
  } else {
    ctx.setLineDash([]);
  }
}

function cardPoints(rect, params, index, time) {
  const shape = params.borderShape;
  if (shape === 'wave') {
    const amp = Math.max(2.5, Math.min(12, params.wave.amplitude * 0.42));
    return wavePolygon(rect, {
      amplitude: amp,
      segments: Math.max(12, Math.min(30, params.wave.segments + 8)),
      phase: time * 0.00035 + index * 1.71,
    });
  }
  const radius = shape === 'capsule'
    ? Math.min(rect.w, rect.h) * 0.22
    : Math.min(38, rect.h * 0.07);
  return roundedPolygon(rect, radius);
}

/**
 * 绘制一帧。state 见 W-003r 工作台/导出调用：
 *   themeId, themeParams, words, currentIndex(-1=待机), previewIndex, entryCells,
 *   currentSyllableIndex, currentCell, currentRole, phase('countdown'|'lead'|'follow'),
 *   countdown, entryStartAt, layout, gridRows, gridCols, endPage({at,count}),
 *   progress({i,total}), stageImages({base,fx}), bgImage, bgmName, credit, time, beatPhase
 */
export function renderFrame(ctx, state) {
  const theme = getTheme(state.themeId);
  const params = normalizeThemeParams(state.themeId, state.themeParams || state.params || {});
  const time = Number.isFinite(state.time) ? state.time : 0;
  const beatPhase = Math.max(0, Math.min(1, Number(state.beatPhase) || 0));
  const intensity = params.effects / 100;

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  drawBackground(ctx, theme, params, state, time, intensity);

  if (!state.endPage) {
    drawCards(ctx, theme, state, params, time, beatPhase, intensity);
    drawPillBand(ctx, theme, state, params);
    drawMeaning(ctx, state);
    drawFooter(ctx, theme, state);
  } else {
    drawEndPage(ctx, theme, state, time);
  }

  if (state.phase === 'countdown' && Number.isFinite(state.countdown)) {
    drawCountdown(ctx, theme, state, beatPhase, time);
  }

  ctx.restore();
}

// ---------- 背景 ----------

function drawBackground(ctx, theme, params, state, time, intensity) {
  const stage = state.stageImages;
  const useStage = theme.stage && params.background === 'stage' && imageReady(stage && stage.base);
  if (useStage) {
    drawCover(ctx, stage.base);
    if (imageReady(stage.fx) && intensity > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, intensity);
      drawCover(ctx, stage.fx);
      ctx.restore();
    }
    // 顶部压暗带，保证深色词条胶囊的对比度
    const scrim = ctx.createLinearGradient(0, 0, 0, H * 0.16);
    scrim.addColorStop(0, 'rgba(6,8,22,0.62)');
    scrim.addColorStop(1, 'rgba(6,8,22,0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H * 0.16);
  } else {
    drawProceduralBackground(ctx, theme, params, time, intensity);
  }

  // 用户自定义背景图（覆盖舞台底，统一压暗保证文字可读）
  if (state.bgImage && imageReady(state.bgImage)) {
    drawCover(ctx, state.bgImage);
    ctx.fillStyle = 'rgba(8,9,22,0.56)';
    ctx.fillRect(0, 0, W, H);
  }
}

function drawProceduralBackground(ctx, theme, params, time, intensity) {
  const stops = (theme.bg && theme.bg.stops) || ['#141428', '#090914'];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, stops[0]);
  g.addColorStop(0.56, stops[1] || stops[0]);
  g.addColorStop(1, stops[stops.length - 1] || stops[0]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (params.background === 'stars') {
    drawStars(ctx, theme, time, intensity);
  } else if (params.background === 'grid') {
    drawGrid(ctx, theme, params, intensity);
  }

  // 中央柔光，避免纯渐变平铺
  const glow = ctx.createRadialGradient(W / 2, H * 0.48, 40, W / 2, H * 0.48, H * 0.9);
  glow.addColorStop(0, hexToRgba(theme.accent || '#6d7cff', 0.16));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const vign = ctx.createRadialGradient(W / 2, H / 2, H * 0.46, W / 2, H / 2, H * 0.95);
  vign.addColorStop(0, 'rgba(0,0,0,0)');
  vign.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vign;
  ctx.fillRect(0, 0, W, H);
}

function drawStars(ctx, theme, time, intensity) {
  const count = Math.min(140, Math.round(30 + intensity * 110));
  const stars = makeStarField(theme.id, 140);
  const paint = theme.dark ? (theme.params.starColor || '#cfd8ff') : 'rgba(255,255,255,0.85)';
  ctx.save();
  ctx.fillStyle = paint;
  ctx.strokeStyle = paint;
  for (let i = 0; i < count; i++) {
    const s = stars[i];
    const tw = 0.25 + 0.75 * Math.abs(Math.sin(time * 0.001 * s.speed + s.phase));
    ctx.globalAlpha = Math.min(1, (0.2 + 0.8 * intensity) * tw);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    if (s.cross) {
      const len = s.r * 5 * tw;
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
  const grid = theme.grid || { color: 'rgba(255,255,255,0.12)', gap: 8, mode: 'line' };
  const color = grid.color;
  const mode = grid.mode === 'dot' ? 'dot' : 'line';
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.6 * intensity;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1, params.lineWidth / 3);
  const step = (grid.gap || 8) + 26;
  if (mode === 'dot') {
    for (let x = step / 2; x < W; x += step) {
      for (let y = step / 2; y < H; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    ctx.beginPath();
    for (let x = step / 2; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = step / 2; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- 卡片 ----------

function layoutState(state) {
  const display = resolveDisplayEntry(state.words, state.currentIndex, state.previewIndex);
  const layout = effectiveLayout(state.layout, display.item ? display.item.type : 'word');
  const rects = computeCardRects(layout, state.gridRows, state.gridCols);
  const rawCells = Array.isArray(state.entryCells) && state.entryCells.length
    ? state.entryCells
    : [0, 1, 2, 3].slice(0, Math.max(1, rects.length));
  const entryCells = rawCells.map(c => ((c % rects.length) + rects.length) % rects.length);
  const litSet = computeLitCells(entryCells, state.currentSyllableIndex);
  const activeCell = ((Number(state.currentCell) || 0) % rects.length + rects.length) % rects.length;
  const playing = state.phase === 'lead' || state.phase === 'follow';
  const isActive = playing && !display.isIdle && Number(state.currentSyllableIndex) >= 0;
  return { display, layout, rects, litSet, activeCell, isActive };
}

function drawCards(ctx, theme, state, params, time, beatPhase, intensity) {
  const ls = layoutState(state);
  const item = ls.display.item;
  const playing = state.phase === 'lead' || state.phase === 'follow';

  ls.rects.forEach((rect, i) => {
    const accent = accentForCell(i, ls.layout);
    const active = ls.isActive && ls.activeCell === i && ls.litSet.has(i);
    const lit = ls.litSet.has(i);

    // 出场：170ms 缩放淡入 + 每卡 8ms 轻微错峰（总时长 ≤ 200ms）
    let enterScale = 1;
    let enterAlpha = 1;
    if (playing && state.entryStartAt) {
      const delay = i * 8;
      const t = Math.max(0, Math.min(1, (time - state.entryStartAt - delay) / ENTER_MS));
      const eased = 1 - Math.pow(1 - t, 3);
      enterScale = 0.9 + 0.1 * eased + (active ? 0.012 * Math.sin(t * Math.PI) : 0);
      enterAlpha = eased;
    }

    ctx.save();
    ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
    ctx.scale(enterScale, enterScale);
    ctx.globalAlpha = enterAlpha;
    ctx.translate(-rect.w / 2, -rect.h / 2);

    const pts = cardPoints({ x: 0, y: 0, w: rect.w, h: rect.h }, params, i, time);
    pathFromPoints(ctx, pts);

    // 不透明近白纸面（无半透明、无米色）
    const fill = ctx.createLinearGradient(0, 0, 0, rect.h);
    fill.addColorStop(0, CARD_FILL_TOP);
    fill.addColorStop(1, CARD_FILL_BOTTOM);
    ctx.fillStyle = fill;
    ctx.fill();

    // 当前卡：强调色光晕略强（owner：减弱霓虹光晕）
    const lw = Math.max(4, Math.min(16, params.lineWidth));
    if (active) {
      const breathe = 10 + 5 * Math.sin(beatPhase * Math.PI * 2) + 5 * intensity;
      ctx.save();
      applyLineStyle(ctx, params);
      ctx.shadowColor = hexToRgba(accent.color, 0.75);
      ctx.shadowBlur = breathe;
      ctx.strokeStyle = accent.color;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      applyLineStyle(ctx, params);
      if (lit) {
        ctx.shadowColor = hexToRgba(accent.color, 0.35);
        ctx.shadowBlur = 8;
      }
      ctx.strokeStyle = hexToRgba(accent.color, lit ? 0.95 : 0.82);
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // 手绘感：轻微错位的第二道细描边
    ctx.save();
    applyLineStyle(ctx, params);
    ctx.translate(0.9, -0.7);
    ctx.strokeStyle = hexToRgba(accent.color, active ? 0.38 : 0.24);
    ctx.lineWidth = Math.max(2.2, lw * 0.42);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    if (item) drawEntryInCard(ctx, item, { x: 0, y: 0, w: rect.w, h: rect.h }, accent.color, active, ls.layout, intensity, state, time);

    ctx.restore();
  });
}

function drawEntryInCard(ctx, item, rect, color, active, layout, intensity, state) {
  const text = String(item.text ?? item.word ?? '');
  if (!text) return;
  const single = layout === 'single';
  const showPhonetic = single && !!item.phonetic;
  const block = showPhonetic
    ? { x: rect.x, y: rect.y, w: rect.w, h: rect.h * 0.72 }
    : rect;

  const weight = active ? 700 : 700; // Andika 仅有 400/700；活动卡靠光晕与字重稳定区分
  const measure = (s, px) => {
    ctx.font = `${weight} ${px}px ${EN_FONT}`;
    return measureInk(ctx, s, px);
  };
  const fit = fitWordFont(text, block, {
    layout,
    measure,
    padX: rect.w * 0.02,
  });

  const centerY = showPhonetic ? rect.y + rect.h * 0.4 : rect.y + rect.h * 0.5;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.translate(rect.x + rect.w / 2, centerY);
  if (fit.condense < 0.999) ctx.scale(fit.condense, 1);
  ctx.font = `${weight} ${fit.fontPx}px ${EN_FONT}`;
  ctx.fillText(text, 0, 0);
  ctx.restore();

  if (showPhonetic) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(60,64,78,0.72)';
    const phSize = Math.max(26, Math.min(44, rect.h * 0.07));
    ctx.font = `400 ${phSize}px ${EN_FONT}`;
    ctx.fillText(String(item.phonetic), rect.x + rect.w / 2, rect.y + rect.h * 0.66);
    ctx.restore();
  }
}

// ---------- 顶部词条 / 中文 / 页脚 ----------

function drawPillBand(ctx, theme, state, params) {
  const words = Array.isArray(state.words) ? state.words : [];
  if (!words.length) return;
  const band = PILL_BAND;
  ctx.save();

  // 深色胶囊带
  ctx.fillStyle = 'rgba(9,11,26,0.74)';
  roundRectPath(ctx, band.x, band.y, band.w, band.h, band.radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = Math.max(1.5, Math.min(3, params.lineWidth / 3));
  ctx.stroke();

  const pad = 10;
  const gap = 7;
  const maxVisible = 12;
  const current = state.currentIndex >= 0 ? state.currentIndex : (Number(state.previewIndex) || 0);
  let start = 0;
  if (words.length > maxVisible) {
    start = Math.max(0, Math.min(words.length - maxVisible, current - Math.floor(maxVisible / 2)));
  }
  const shown = Math.min(words.length - start, maxVisible);
  const pillW = (band.w - pad * 2 - gap * (shown - 1)) / shown;
  const pillH = band.h - pad * 2;
  const fontPx = Math.max(20, Math.min(28, pillH * 0.56));
  ctx.font = `700 ${fontPx}px ${EN_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let k = 0; k < shown; k++) {
    const idx = start + k;
    const x = band.x + pad + k * (pillW + gap);
    const y = band.y + pad;
    const active = idx === current;
    if (active) {
      ctx.fillStyle = hexToRgba('#4F86F7', 0.92);
      roundRectPath(ctx, x, y, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.save();
      ctx.shadowColor = hexToRgba('#4F86F7', 0.5);
      ctx.shadowBlur = 10;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRectPath(ctx, x, y, pillW, pillH, pillH / 2);
      ctx.fill();
    }
    const w = words[idx];
    ctx.fillStyle = active ? '#ffffff' : 'rgba(228,232,248,0.82)';
    ctx.fillText(String(w.text ?? w.word ?? ''), x + pillW / 2, y + pillH / 2 + 1, pillW - 12);
  }

  if (words.length > maxVisible) {
    ctx.fillStyle = 'rgba(220,226,246,0.6)';
    ctx.font = `600 ${Math.max(18, fontPx - 4)}px ${CN_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`+${words.length - maxVisible}`, band.x + band.w + 6, band.y + band.h / 2 + 1);
  }
  ctx.restore();
}

function drawMeaning(ctx, state) {
  const display = resolveDisplayEntry(state.words, state.currentIndex, state.previewIndex);
  const item = display.item;
  const meaning = item && item.meaning ? String(item.meaning) : '';
  if (!meaning) return;
  const fontPx = MEANING_LAYOUT.fontPx;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${fontPx}px ${CN_FONT}`;
  const cx = W / 2;
  const cy = MEANING_LAYOUT.centerY;
  // 深色描边 + 白字：亮舞台/暗舞台都可读；不加底板，保持“浮在舞台上方”
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, fontPx * 0.11);
  ctx.strokeStyle = 'rgba(8,10,24,0.62)';
  ctx.strokeText(meaning, cx, cy, W * 0.8);
  ctx.fillStyle = STAGE_INK;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 10;
  ctx.fillText(meaning, cx, cy, W * 0.8);
  ctx.restore();
}

function drawFooter(ctx, theme, state) {
  const p = state.progress || { i: 0, total: 0 };
  const total = Math.max(0, Number(p.total) || (state.words || []).length);
  const i = Math.min(Math.max(0, Number(p.i) || 0), Math.max(0, total - 1));
  const label = total > 0 ? `${i + 1} / ${total}` : '0 / 0';

  ctx.save();
  ctx.textBaseline = 'middle';

  // 左下进度：深色胶囊
  const fontPx = Math.max(24, Math.min(32, H * 0.028));
  ctx.font = `700 ${fontPx}px ${EN_FONT}`;
  const tw = ctx.measureText(label).width;
  const bw = Math.max(96, tw + 44);
  const bh = fontPx * 1.8;
  const bx = FOOTER_LAYOUT.progressX;
  const by = FOOTER_LAYOUT.baselineY - bh / 2;
  ctx.fillStyle = 'rgba(9,11,26,0.6)';
  roundRectPath(ctx, bx, by, bw, bh, bh / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(240,243,255,0.92)';
  ctx.textAlign = 'center';
  ctx.fillText(label, bx + bw / 2, by + bh / 2 + 1);

  // 右下控制：播放/暂停 · 停止 · 设置（圆形半透明深底，浮在卡面之上）
  const r = FOOTER_LAYOUT.buttonR;
  const cy = FOOTER_LAYOUT.baselineY - r * 0.72;
  const gap = r * 2 + 18;
  const right = FOOTER_LAYOUT.controlsRight - r;
  const centers = [right - gap * 2, right - gap, right];
  centers.forEach((cx, k) => {
    ctx.fillStyle = 'rgba(9,11,26,0.6)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244,247,255,0.94)';
    ctx.fillStyle = 'rgba(244,247,255,0.94)';
    ctx.lineWidth = Math.max(2.5, r * 0.11);
    ctx.lineCap = 'round';
    if (k === 0) {
      // 播放 / 暂停
      if (state.phase === 'lead' || state.phase === 'follow') {
        ctx.fillRect(cx - r * 0.34, cy - r * 0.4, r * 0.24, r * 0.8);
        ctx.fillRect(cx + r * 0.1, cy - r * 0.4, r * 0.24, r * 0.8);
      } else {
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.28, cy - r * 0.4);
        ctx.lineTo(cx + r * 0.42, cy);
        ctx.lineTo(cx - r * 0.28, cy + r * 0.4);
        ctx.closePath();
        ctx.fill();
      }
    } else if (k === 1) {
      // 停止：圆角方块
      const s = r * 0.5;
      roundRectPath(ctx, cx - s / 2, cy - s / 2, s, s, s * 0.16);
      ctx.fill();
    } else {
      // 设置：外圈 + 八齿 + 内圈
      const inner = r * 0.26;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2);
      ctx.stroke();
      for (let t = 0; t < 8; t++) {
        const a = (t / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.52, cy + Math.sin(a) * r * 0.52);
        ctx.lineTo(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, inner, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  ctx.restore();
}

// ---------- 倒计时 / 结束页 ----------

function drawCountdown(ctx, theme, state, beatPhase, time) {
  const n = countdownNumber(state.countdown, 3);
  const scale = 1.22 - 0.22 * beatPhase;
  const alpha = 0.92 - 0.5 * beatPhase;
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,24,0.34)';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H * 0.47);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.max(0.2, alpha);
  const g = ctx.createLinearGradient(-140, -120, 140, 120);
  g.addColorStop(0, '#ffd24d');
  g.addColorStop(0.52, '#ff9d5c');
  g.addColorStop(1, '#8f6bff');
  ctx.font = `700 240px ${EN_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(12,14,30,0.85)';
  ctx.strokeText(String(n), 0, 0);
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(255,190,90,0.7)';
  ctx.shadowBlur = 26;
  ctx.fillText(String(n), 0, 0);
  ctx.restore();
}

function drawEndPage(ctx, theme, state, time) {
  const t = Math.max(0, Math.min(1, (time - (state.endPage.at || 0)) / 400));
  ctx.save();
  ctx.fillStyle = 'rgba(7,9,22,' + 0.72 * t + ')';
  ctx.fillRect(0, 0, W, H);
  drawConfetti(ctx, time, 1, 'end');
  ctx.globalAlpha = t;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const title = String(state.title || '');
  if (title) {
    ctx.font = `700 44px ${/[一-鿿]/.test(title) ? CN_FONT : EN_FONT}`;
    ctx.fillStyle = 'rgba(230,235,255,0.82)';
    ctx.fillText(title, W / 2, H * 0.3);
  }

  const g = ctx.createLinearGradient(W / 2 - 260, H / 2 - 90, W / 2 + 260, H / 2 + 40);
  g.addColorStop(0, '#ffd24d');
  g.addColorStop(0.5, '#ff9d5c');
  g.addColorStop(1, '#8f6bff');
  ctx.font = `700 210px ${EN_FONT}`;
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(16,12,36,0.85)';
  ctx.strokeText('Good!', W / 2, H * 0.46);
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(255,200,110,0.75)';
  ctx.shadowBlur = 32;
  ctx.fillText('Good!', W / 2, H * 0.46);
  ctx.shadowBlur = 0;

  const count = state.endPage.count || 0;
  ctx.font = `700 46px ${CN_FONT}`;
  ctx.fillStyle = '#e8ecff';
  ctx.fillText(`读完 ${count} 条 · 再来一遍？`, W / 2, H * 0.63);

  if (state.credit) {
    ctx.font = `400 26px ${CN_FONT}`;
    ctx.fillStyle = 'rgba(220,226,246,0.55)';
    ctx.textAlign = 'right';
    ctx.fillText(state.credit, W - 46, H - 40);
  }
  ctx.restore();
}

function drawConfetti(ctx, time, intensity, seed) {
  const pieces = makeConfetti(seed, 110);
  ctx.save();
  ctx.globalAlpha = Math.min(1, 0.5 + 0.5 * intensity);
  pieces.forEach(p => {
    const fall = ((time * 0.00025 * p.speed + p.y0 / H) % 1) * (H + 80) - 40;
    const x = p.x + Math.sin(time * 0.0008 + p.phase) * p.sway;
    ctx.save();
    ctx.translate(x, fall);
    ctx.rotate(p.rot + time * 0.001 * p.speed);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  });
  ctx.restore();
}
