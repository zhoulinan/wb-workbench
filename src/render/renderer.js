// 节拍闪读渲染器：1920×1080 逻辑分辨率 canvas。
// 纯渲染函数：renderFrame(ctx, state) 幂等地画一帧；不管理播放循环。
// W-003 P2 视觉层（A 方向，原创实现）：
// - 绚丽舞台场景（bright-stage 主题）：深紫底、拱门、左右灯束、侧塔、记分板、地台、彩纸、粒子、暗角。
// - 纸卡（全部主题统一标准）：暖白纸面 + 细颗粒 + 不规则波浪边 + 点亮格虚线描边 + 蓝色辉光呼吸。
// - 所有格都显示当前条目（活动格高亮），待机显示第一条内容（不空框）。
// - 3-2-1 倒计时、条目出场动画（缩放+淡入）、结束页 Good! + 彩纸、顶部词带胶囊。
// - 英文 Andika / 中文系统黑体；标题渐变+描边+投影；浅卡深字（投影可读性硬门槛）。

import { getTheme } from '../themes.js';
import { normalizeThemeParams } from '../theme-params.js';
import {
  computeGridRects, effectiveLayout, pickFontSize, resolveDisplayEntry, computeLitCells,
  countdownNumber, PAPER, EN_FONT, CN_FONT,
} from './layout.js';

export const W = 1920;
export const H = 1080;

/** 版式内容盒子：顶部词带之下、页脚之上。 */
export const CONTENT_BOX = { x: 140, y: 240, w: W - 280, h: H - 240 - 150 };
/** 最小字号（1920×1080 逻辑分辨率下）。 */
export const MIN_FONT_PX = 32;

const STAR_CACHE = new Map();
const GRAIN_CACHE = new Map();
const CONFETTI_COLORS = ['#ffd24d', '#ff8a3d', '#5b9bd5', '#8f6bff', '#ff5d8f', '#39c26d'];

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

/** 确定性伪随机星野/粒子。 */
export function makeStarField(seed, count = 120) {
  const key = seed + ':' + count;
  if (STAR_CACHE.has(key)) return STAR_CACHE.get(key);
  const stars = seededList(seed, count, rnd => ({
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

/** 纸面细颗粒（每格独立确定性布局）。 */
function makeGrain(seed, count = 70) {
  const key = seed;
  if (GRAIN_CACHE.has(key)) return GRAIN_CACHE.get(key);
  const dots = seededList(seed, count, rnd => ({ dx: rnd(), dy: rnd(), r: 0.8 + rnd() * 1.4 }));
  GRAIN_CACHE.set(key, dots);
  return dots;
}

/** 彩纸（下落循环）。 */
function makeConfetti(seed, count = 70) {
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

/**
 * 绘制一帧。
 * @param {object} state
 *   themeId, themeParams, title, subtitle, words(条目数组), currentIndex(-1 = 待机预览第一条),
 *   previewIndex, entryCells, currentSyllableIndex, currentCell, currentRole,
 *   phase('idle'|'countdown'|'lead'|'follow'), countdown, entryStartAt,
 *   layout, gridRows, gridCols, bgImage, bgmName, credit,
 *   endPage({at, count, total}), time(ms), beatPhase(0-1), progress({i,total})
 */
export function renderFrame(ctx, state) {
  const theme = getTheme(state.themeId);
  const params = normalizeThemeParams(state.themeId, state.themeParams || state.params || {});
  const time = Number.isFinite(state.time) ? state.time : 0;
  const beatPhase = Math.max(0, Math.min(1, Number(state.beatPhase) || 0));
  const intensity = params.effects / 100;
  const playing = state.phase === 'countdown' || state.phase === 'lead' || state.phase === 'follow';

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // 背景层
  if (theme.stage) drawStageScene(ctx, theme, params, time, intensity, state);
  else {
    drawBackground(ctx, theme, params, time, intensity);
    if (state.bgImage) {
      drawCover(ctx, state.bgImage);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, W, H);
    }
    drawGrid(ctx, theme, params, intensity);
    if (params.background === 'stars' && intensity > 0) drawStars(ctx, theme, params, time, intensity);
  }
  if (theme.stage && state.bgImage) {
    drawCover(ctx, state.bgImage);
    ctx.fillStyle = 'rgba(10,6,28,0.72)';
    ctx.fillRect(0, 0, W, H);
  }

  // 纸卡格（所有主题统一标准）；结束态彻底隐藏词卡层与词条（不画 cells / 不画 word）
  if (!state.endPage) {
    drawCells(ctx, theme, state, params, time, beatPhase, intensity, playing);
  }

  // 标题 + 顶部词带（结束态保留标题、隐藏词带词条）
  drawTitle(ctx, theme, state, params);
  if (state.showPills !== false && !state.endPage) drawWordBand(ctx, theme, state, params);

  // 页脚
  drawFooter(ctx, theme, state);

  // 3-2-1 倒计时
  if (state.phase === 'countdown' && Number.isFinite(state.countdown)) {
    drawCountdown(ctx, theme, state, beatPhase, time);
  }

  // 结束页
  if (state.endPage) drawEndPage(ctx, theme, state, time);

  // 暗角（舞台主题最后压一层，保证四周暗、中央亮）
  if (theme.stage) drawVignette(ctx);

  ctx.restore();
}

// ---------- 舞台场景（原创绘制） ----------

function drawStageScene(ctx, theme, params, time, intensity, state) {
  // 深紫/深蓝底
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#241448');
  bg.addColorStop(0.55, '#170f33');
  bg.addColorStop(1, '#0c0920');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 中央聚光
  const glow = ctx.createRadialGradient(W / 2, H * 0.46, 60, W / 2, H * 0.46, 900);
  glow.addColorStop(0, 'rgba(120,90,255,0.20)');
  glow.addColorStop(1, 'rgba(120,90,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  drawArch(ctx, time, intensity);
  drawBeams(ctx, time, intensity);
  drawSideTowers(ctx, time, intensity);
  drawScoreboard(ctx, time, state);
  drawStageFloor(ctx, time, intensity);
  drawStars(ctx, { id: 'stage-particles', dark: true }, params, time, Math.max(0.35, intensity));
  drawConfetti(ctx, time, intensity, 'stage', 0.55);
}

/** 拱门：纸卡后方的同心圆弧。 */
function drawArch(ctx, time, intensity) {
  const cx = W / 2, cy = H * 0.52;
  ctx.save();
  for (let k = 0; k < 3; k++) {
    const r = 520 + k * 90;
    const a = (0.10 + 0.08 * k) * (0.5 + 0.5 * intensity) * (0.85 + 0.15 * Math.sin(time * 0.0011 + k));
    const g = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
    g.addColorStop(0, 'rgba(90,70,220,' + a + ')');
    g.addColorStop(0.5, 'rgba(255,190,90,' + a + ')');
    g.addColorStop(1, 'rgba(90,70,220,' + a + ')');
    ctx.strokeStyle = g;
    ctx.lineWidth = 26 - k * 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
  }
  ctx.restore();
}

/** 左右灯束：缓慢摆动的半透明光带。 */
function drawBeams(ctx, time, intensity) {
  ctx.save();
  const sway = Math.sin(time * 0.0006) * 60;
  const beams = [
    { x: 90, dir: 1, tilt: 0.34 }, { x: W - 90, dir: -1, tilt: -0.34 },
  ];
  beams.forEach((b, i) => {
    const a = (0.10 + 0.05 * Math.sin(time * 0.0009 + i * 2.1)) * (0.4 + 0.6 * intensity);
    const g = ctx.createLinearGradient(b.x, 0, b.x + b.dir * (W * 0.42) + sway, H * 0.86);
    g.addColorStop(0, 'rgba(255,214,140,' + a + ')');
    g.addColorStop(1, 'rgba(160,110,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(b.x - 60, -40);
    ctx.lineTo(b.x + 130 + b.dir * sway * 0.3, -40);
    ctx.lineTo(b.x + b.dir * (W * 0.46) + sway + 190, H * 0.9);
    ctx.lineTo(b.x + b.dir * (W * 0.46) + sway - 40, H * 0.9);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();
}

/** 侧塔：左右灯柱与闪烁灯点。 */
function drawSideTowers(ctx, time, intensity) {
  ctx.save();
  [70, W - 70].forEach((x, side) => {
    const g = ctx.createLinearGradient(x - 46, 0, x + 46, 0);
    g.addColorStop(0, 'rgba(40,28,90,0.85)');
    g.addColorStop(0.5, 'rgba(70,50,150,0.9)');
    g.addColorStop(1, 'rgba(40,28,90,0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 46, 120, 92, H - 240);
    // 塔顶灯
    ctx.fillStyle = 'rgba(255,200,110,0.9)';
    ctx.beginPath();
    ctx.arc(x, 108, 16, 0, Math.PI * 2);
    ctx.fill();
    // 灯点
    const lights = seededList('tower' + side, 12, rnd => ({ dy: rnd(), r: 3 + rnd() * 4, ph: rnd() * 6.28 }));
    lights.forEach((l, i) => {
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.002 + l.ph + i));
      ctx.fillStyle = 'rgba(140,180,255,' + (0.55 * tw * (0.4 + 0.6 * intensity)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x + (i % 2 ? 24 : -24), 150 + l.dy * (H - 320), l.r, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  ctx.restore();
}

/** 记分板：右上角进度小面板。 */
function drawScoreboard(ctx, time, state) {
  const p = state.progress || { i: 0, total: 0 };
  const x = W - 250, y = 40, w = 190, h = 64;
  ctx.save();
  ctx.fillStyle = 'rgba(14,10,36,0.82)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,150,255,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#e8ecff';
  ctx.font = `700 30px ${EN_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const n = Number(p.total) || 0;
  const i = Math.min(Math.max(0, Number(p.i) || 0), Math.max(0, n - 1));
  ctx.fillText(n > 0 ? `${i + 1} / ${n}` : '-- / --', x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

/** 地台：舞台地板 + 中央光池。 */
function drawStageFloor(ctx, time, intensity) {
  const y0 = H - 150;
  ctx.save();
  const g = ctx.createLinearGradient(0, y0, 0, H);
  g.addColorStop(0, 'rgba(70,48,150,0.55)');
  g.addColorStop(1, 'rgba(20,14,44,0.9)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, y0 + 30);
  ctx.lineTo(W, y0 + 30);
  ctx.lineTo(W - 90, H);
  ctx.lineTo(90, H);
  ctx.closePath();
  ctx.fill();
  // 透视线条
  ctx.strokeStyle = 'rgba(150,130,255,0.16)';
  ctx.lineWidth = 2;
  for (let k = 1; k <= 4; k++) {
    const yy = y0 + 30 + (k * (H - y0 - 30)) / 5;
    ctx.beginPath();
    ctx.moveTo(90 - k * 12, yy);
    ctx.lineTo(W - 90 + k * 12, yy);
    ctx.stroke();
  }
  // 中央光池
  const pool = ctx.createRadialGradient(W / 2, y0 + 40, 30, W / 2, y0 + 40, 480);
  pool.addColorStop(0, 'rgba(255,220,150,' + (0.10 + 0.06 * Math.sin(time * 0.0013)) * (0.4 + 0.6 * intensity) + ')');
  pool.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(W / 2 - 500, y0 - 60, 1000, 200);
  ctx.restore();
}

function drawVignette(ctx) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// ---------- 通用背景层 ----------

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

// ---------- 纸卡格 ----------

/** 版式 + 显示条目 + 点亮集合（纯逻辑，node 可测的逻辑已抽到 layout.js）。 */
function layoutState(state) {
  const display = resolveDisplayEntry(state.words, state.currentIndex, state.previewIndex);
  const layout = effectiveLayout(state.layout, display.item ? display.item.type : 'word');
  const rects = computeGridRects(layout, state.gridRows, state.gridCols, CONTENT_BOX);
  // 引擎格位 0-3 为四宫格序；double/single 版式矩形更少，按矩形数取模映射
  const rawCells = Array.isArray(state.entryCells) && state.entryCells.length
    ? state.entryCells
    : [0, 1, 2, 3].slice(0, Math.max(1, rects.length));
  const entryCells = rawCells.map(c => ((c % rects.length) + rects.length) % rects.length);
  const litSet = computeLitCells(entryCells, state.currentSyllableIndex);
  const activeCell = ((Number(state.currentCell) || 0) % rects.length + rects.length) % rects.length;
  const role = state.currentRole || (state.phase === 'follow' ? 'female' : 'male');
  const isActive = !display.isIdle && Number(state.currentSyllableIndex) >= 0
    && (state.phase === 'lead' || state.phase === 'follow');
  return { display, layout, rects, entryCells, litSet, activeCell, role, isActive };
}

function drawCells(ctx, theme, state, params, time, beatPhase, intensity, playing) {
  const ls = layoutState(state);
  const item = ls.display.item;

  // 出场动画：条目切换后 ~220ms 内缩放 + 淡入
  let enterScale = 1, enterAlpha = 1;
  if (playing && state.entryStartAt) {
    const t = Math.max(0, Math.min(1, (time - state.entryStartAt) / 220));
    enterScale = 0.94 + 0.06 * t;
    enterAlpha = t;
  }

  ls.rects.forEach((rect, i) => {
    const { x, y, w, h } = rect;
    const isMale = i % 2 === 0;
    const lit = ls.litSet.has(i);
    const active = ls.isActive && ls.activeCell === i && lit;
    const paper = isMale ? PAPER.male : PAPER.female;
    const accent = (isMale ? theme.cells.male : theme.cells.female)[0];
    const glowColor = active ? PAPER.glowActive : null;
    // 辉光呼吸
    const breathe = active ? 14 + 8 * Math.sin(beatPhase * Math.PI * 2) + 16 * intensity : 0;

    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(enterScale, enterScale);
    ctx.globalAlpha = enterAlpha;
    ctx.translate(-w / 2, -h / 2);

    // 纸面：暖白渐变 + 细颗粒 + 波浪边（幅度由波浪参数驱动）
    const waveAmp = Math.max(4, Math.min(14, params.wave.amplitude * 0.5));
    const path = paperPath(0, 0, w, h, time, beatPhase, i, waveAmp);
    const fill = ctx.createLinearGradient(0, 0, 0, h);
    fill.addColorStop(0, paper.fillTop);
    fill.addColorStop(1, paper.fillBottom);
    ctx.globalAlpha = enterAlpha * (active ? 1 : lit ? 0.94 : 0.72);
    ctx.fillStyle = fill;
    ctx.fill(path);
    if (active) {
      ctx.fillStyle = paper.tint;
      ctx.fill(path);
    }
    drawGrain(ctx, i, w, h);

    // 描边：点亮格虚线描边；活动格蓝色辉光呼吸
    if (lit && !active) {
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = PAPER.dashLit;
      ctx.lineWidth = 3;
      ctx.stroke(path);
      ctx.setLineDash([]);
    }
    if (active) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = breathe;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.stroke(path);
      ctx.shadowBlur = breathe * 0.5;
      ctx.stroke(path);
    } else {
      ctx.strokeStyle = 'rgba(120,100,60,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke(path);
    }

    // 格位标签（single 铺满格不标领读/跟读）
    if (ls.layout !== 'single') {
      ctx.fillStyle = 'rgba(120,100,60,0.8)';
      ctx.font = `700 24px ${CN_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(isMale ? '领读' : '跟读', 26, 18);
    }

    // 所有格都显示当前条目（活动格最亮）；待机同样有内容
    if (item) {
      drawEntryInCard(ctx, theme, item, w, h, ls, active, lit, params, intensity);
    }

    // 活动格音节点数
    if (active && ls.layout !== 'single' && Number.isFinite(state.currentSyllableIndex) && state.currentSyllableIndex >= 0) {
      ctx.fillStyle = 'rgba(70,90,140,0.85)';
      const count = Math.max(1, state.currentSyllableIndex + 1);
      const dotR = Math.max(7, Math.min(11, w / 60));
      for (let d = 0; d < Math.min(count, 12); d++) {
        ctx.beginPath();
        ctx.arc(36 + d * (dotR * 2 + 8), h - 32, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  });
}

/** 纸卡波浪边：正弦扰动的四边（不规则、缓慢呼吸；幅度 = params.wave.amplitude 驱动）。 */
function paperPath(x, y, w, h, time, beatPhase, index, waveAmp = 6) {
  const path = typeof Path2D === 'function' ? new Path2D() : { moveTo() {}, lineTo() {}, closePath() {} };
  const seg = 16;
  const amp = waveAmp + 2 * Math.sin(beatPhase * Math.PI * 2 + index * 0.9);
  const phase = time * 0.0011 + index * 1.7;
  const wob = (k, side) => amp * Math.sin((k / seg) * Math.PI * 5 + phase + side * 1.3 + index * 0.5);
  path.moveTo(x, y);
  for (let i = 1; i <= seg; i++) path.lineTo(x + (i * w) / seg, y + wob(i, 0));
  for (let i = 1; i <= seg; i++) path.lineTo(x + w + wob(i, 1), y + (i * h) / seg);
  for (let i = seg - 1; i >= 0; i--) path.lineTo(x + (i * w) / seg, y + h + wob(i, 2));
  for (let i = seg - 1; i >= 0; i--) path.lineTo(x + wob(i, 3), y + (i * h) / seg);
  path.closePath();
  return path;
}

function drawGrain(ctx, cellIndex, w, h) {
  const dots = makeGrain('grain' + cellIndex);
  ctx.save();
  ctx.fillStyle = PAPER.grain;
  dots.forEach(d => {
    ctx.beginPath();
    ctx.arc(d.dx * w, d.dy * h, d.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

/** 卡内条目文本：主文本自适应缩字号（不换行），single 加音标与中文；浅卡深字。 */
function drawEntryInCard(ctx, theme, item, w, h, ls, active, lit, params, intensity) {
  const text = String(item.text ?? item.word ?? '');
  if (!text) return;
  const dim = active ? 1 : lit ? 0.8 : 0.42;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = dim;

  const showPhonetic = ls.layout === 'single' && item.phonetic;
  const mainBlockH = showPhonetic ? h * 0.42 : h * 0.56;
  const mainSize = pickFontSize(text, w, Math.min(mainBlockH, h * 0.5), MIN_FONT_PX, 0.5);
  const mainY = showPhonetic ? h * 0.36 : h * 0.44;

  if (active) {
    ctx.shadowColor = 'rgba(70,110,190,0.5)';
    ctx.shadowBlur = 12 + 10 * intensity;
  }
  ctx.fillStyle = PAPER.ink;
  ctx.font = `900 ${mainSize}px ${EN_FONT}`;
  ctx.fillText(text, w / 2, mainY);
  ctx.shadowBlur = 0;

  let nextY = mainY + mainSize * 0.68;
  if (showPhonetic) {
    ctx.fillStyle = PAPER.inkSoft;
    ctx.font = `400 ${Math.min(48, h * 0.09)}px ${EN_FONT}`;
    ctx.fillText(item.phonetic, w / 2, nextY + 6);
    nextY += Math.min(48, h * 0.09) * 1.5;
  }
  if (item.meaning) {
    const cnSize = ls.layout === 'single'
      ? pickFontSize(item.meaning, w, 54, MIN_FONT_PX, 1.0)
      : Math.min(40, h * 0.13);
    ctx.fillStyle = PAPER.inkSoft;
    ctx.font = `700 ${cnSize}px ${CN_FONT}`;
    ctx.fillText(item.meaning, w / 2, nextY + 10);
  }
  ctx.restore();
}

// ---------- 倒计时 / 结束页 ----------

function drawCountdown(ctx, theme, state, beatPhase, time) {
  const n = countdownNumber(state.countdown, 3);
  const scale = 1.25 - 0.25 * beatPhase;
  const alpha = 0.9 - 0.55 * beatPhase;
  ctx.save();
  ctx.fillStyle = 'rgba(8,5,24,0.42)';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H * 0.46);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.max(0.15, alpha);
  const g = ctx.createLinearGradient(-140, -120, 140, 120);
  g.addColorStop(0, '#ffd24d');
  g.addColorStop(0.5, '#ff8a3d');
  g.addColorStop(1, '#8f6bff');
  ctx.font = `900 240px ${EN_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(20,12,44,0.85)';
  ctx.strokeText(String(n), 0, 0);
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(255,190,90,0.8)';
  ctx.shadowBlur = 30;
  ctx.fillText(String(n), 0, 0);
  ctx.restore();
}

function drawEndPage(ctx, theme, state, time) {
  const t = Math.max(0, Math.min(1, (time - (state.endPage.at || 0)) / 400));
  ctx.save();
  ctx.fillStyle = 'rgba(8,5,24,' + 0.68 * t + ')';
  ctx.fillRect(0, 0, W, H);
  drawConfetti(ctx, time, 1, 'end', 1);
  ctx.globalAlpha = t;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const g = ctx.createLinearGradient(W / 2 - 260, H / 2 - 90, W / 2 + 260, H / 2 + 40);
  g.addColorStop(0, '#ffd24d');
  g.addColorStop(0.5, '#ff9d5c');
  g.addColorStop(1, '#8f6bff');
  ctx.font = `900 210px ${EN_FONT}`;
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(20,12,44,0.85)';
  ctx.strokeText('Good!', W / 2, H * 0.44);
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(255,200,110,0.8)';
  ctx.shadowBlur = 36;
  ctx.fillText('Good!', W / 2, H * 0.44);
  ctx.shadowBlur = 0;
  const count = state.endPage.count || 0;
  ctx.font = `700 44px ${CN_FONT}`;
  ctx.fillStyle = '#e8ecff';
  ctx.fillText(`读完 ${count} 条 · 再来一遍？`, W / 2, H * 0.62);
  ctx.restore();
}

function drawConfetti(ctx, time, intensity, seed, alpha) {
  const pieces = makeConfetti(seed, seed === 'end' ? 110 : 70);
  ctx.save();
  ctx.globalAlpha = alpha;
  pieces.forEach((p, i) => {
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

// ---------- 标题 / 词带 / 页脚 ----------

function drawTitle(ctx, theme, state, params) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
  if (state.title) {
    const titleSize = pickFontSize(state.title, 1100, 72, MIN_FONT_PX, 0.9);
    ctx.font = `900 ${titleSize}px ${/[\u4e00-\u9fff]/.test(state.title) ? CN_FONT : EN_FONT}`;
    // 渐变 + 描边 + 投影
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    const g = ctx.createLinearGradient(W / 2 - 440, 30, W / 2 + 440, 110);
    if (theme.stage) {
      g.addColorStop(0, '#ffd24d');
      g.addColorStop(0.5, '#ff9d5c');
      g.addColorStop(1, '#8f6bff');
    } else {
      g.addColorStop(0, theme.accent);
      g.addColorStop(0.5, theme.text.primary);
      g.addColorStop(1, theme.accent);
    }
    ctx.lineWidth = Math.max(4, params.lineWidth / 1.5);
    ctx.strokeStyle = theme.stage ? 'rgba(16,10,40,0.85)' : (theme.dark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.22)');
    ctx.strokeText(state.title, W / 2, 34);
    ctx.fillStyle = g;
    ctx.fillText(state.title, W / 2, 34);
    ctx.restore();
  }
  if (state.subtitle) {
    ctx.font = `400 34px ${/[\u4e00-\u9fff]/.test(state.subtitle) ? CN_FONT : EN_FONT}`;
    ctx.fillStyle = theme.stage ? 'rgba(220,224,255,0.85)' : theme.text.secondary;
    ctx.fillText(state.subtitle, W / 2, 128);
  }
  ctx.restore();
}

/** 顶部词带：胶囊词条横排（自动换行最多 2 行，当前条高亮）。 */
function drawWordBand(ctx, theme, state, params) {
  const words = Array.isArray(state.words) ? state.words : [];
  if (!words.length) return;
  const n = words.length;
  const gap = 12;
  const maxRowW = W - 200;
  let pillW = Math.floor((maxRowW - gap) / Math.min(n, 10)) - gap;
  pillW = Math.max(54, Math.min(132, pillW));
  const pillH = 42;
  const perRow = Math.max(1, Math.floor((maxRowW + gap) / (pillW + gap)));
  const maxRows = n > perRow * 2 ? 2 : 1;
  const shown = Math.min(n, perRow * maxRows);
  const y0 = 178;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 22px ' + EN_FONT;
  const current = state.currentIndex >= 0 ? state.currentIndex : -1;
  for (let idx = 0; idx < shown; idx++) {
    const row = Math.floor(idx / perRow);
    const inRow = Math.min(perRow, shown - row * perRow);
    const rowW = inRow * (pillW + gap) - gap;
    const x = (W - rowW) / 2 + (idx % perRow) * (pillW + gap);
    const y = y0 + row * (pillH + 8);
    const active = idx === current;
    ctx.fillStyle = active ? theme.accent
      : (theme.stage ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.10)');
    roundRect(ctx, x, y, pillW, pillH, pillH / 2);
    ctx.fill();
    if (active) {
      ctx.shadowColor = theme.accent;
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = active ? '#fff' : (theme.stage ? 'rgba(225,228,255,0.8)' : theme.text.secondary);
    const w = words[idx];
    ctx.fillText(String(w.text ?? w.word ?? ''), x + pillW / 2, y + pillH / 2 + 1, pillW - 12);
  }
  if (n > shown) {
    ctx.fillStyle = theme.stage ? 'rgba(225,228,255,0.6)' : theme.text.secondary;
    ctx.font = '700 20px ' + CN_FONT;
    ctx.textAlign = 'right';
    ctx.fillText(`+${n - shown}`, W - 60, y0 + maxRows * (pillH + 8));
  }
  ctx.restore();
}

function drawFooter(ctx, theme, state) {
  ctx.save();
  ctx.textBaseline = 'bottom';
  ctx.font = '400 24px ' + CN_FONT;
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.stage ? 'rgba(200,205,240,0.65)' : theme.text.secondary;
  ctx.fillText('♪ ' + (state.bgmName || theme.bgmLabel || ''), 40, H - 30);
  if (state.credit) {
    ctx.textAlign = 'right';
    ctx.fillText(state.credit, W - 40, H - 30);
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
