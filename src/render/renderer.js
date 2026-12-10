// 四宫格节拍闪读渲染器：1920×1080 逻辑分辨率 canvas。
// 纯渲染函数：render(state) 幂等地画一帧；不管理播放循环。

import { getTheme } from '../themes.js';

export const W = 1920;
export const H = 1080;

/**
 * 绘制一帧。
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} state
 *   themeId, title, subtitle, words: [{word, meaning, syllables}],
 *   currentIndex, currentCell (0-3 | -1), bgImage: Image|null,
 *   bgColor: string, showPills: bool, highlightRole
 */
export function renderFrame(ctx, state) {
  const theme = getTheme(state.themeId);
  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // 1. 主题背景
  drawBackground(ctx, theme);

  // 2. 自定义背景图（压暗）
  if (state.bgImage) {
    ctx.globalAlpha = 1;
    drawCover(ctx, state.bgImage);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
  }

  // 3. 网格
  drawGrid(ctx, theme);

  // 4. 四宫格 cell（当前音节高亮对应 cell）
  drawCells(ctx, theme, state);

  // 5. 顶部标题 + 副标题
  drawTitle(ctx, theme, state);

  // 6. 顶部词条 pills
  if (state.showPills !== false) drawPills(ctx, theme, state);

  // 7. 底部 BGM 标识 / 技术支持
  drawFooter(ctx, theme, state);

  ctx.restore();
}

function drawBackground(ctx, theme) {
  const { bg } = theme;
  if (bg.type === 'radial') {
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

function drawGrid(ctx, theme) {
  const { color, gap } = theme.grid;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = gap; x < W; x += gap + 22) {
    ctx.moveTo(x, 0); ctx.lineTo(x, H);
  }
  for (let y = gap; y < H; y += gap + 22) {
    ctx.moveTo(0, y); ctx.lineTo(W, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawCells(ctx, theme, state) {
  const cx = W / 2, cy = H / 2 + 30;
  const cw = 700, ch = 300;
  const gapX = 40, gapY = 40;
  const positions = [
    [cx - gapX / 2 - cw, cy - gapY / 2 - ch],
    [cx + gapX / 2, cy - gapY / 2 - ch],
    [cx - gapX / 2 - cw, cy + gapY / 2],
    [cx + gapX / 2, cy + gapY / 2],
  ];
  const item = state.words[state.currentIndex];
  const syllables = item ? Math.max(1, item.syllables || 1) : 0;

  positions.forEach(([x, y], i) => {
    const isMale = i % 2 === 0;
    const colors = isMale ? theme.cells.male : theme.cells.female;
    const active = state.currentCell === i;

    // cell 底板
    ctx.fillStyle = active ? colors[0] : 'rgba(255,255,255,0.04)';
    if (theme.dark) ctx.fillStyle = active ? colors[0] : 'rgba(255,255,255,0.05)';
    ctx.strokeStyle = active ? colors[1] : theme.grid.color;
    ctx.lineWidth = active ? 4 : 1.5;
    roundRect(ctx, x, y, cw, ch, 24);
    ctx.fill();
    ctx.stroke();

    // 音节点位：该 cell 内已点亮的音节
    if (active && item && state.currentSyllableIndex != null) {
      const count = state.currentSyllableIndex + 1;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      const dotR = 10;
      for (let d = 0; d < count; d++) {
        ctx.beginPath();
        ctx.arc(x + 40 + d * 26, y + ch - 36, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // role 标签
    ctx.fillStyle = theme.text.secondary;
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(isMale ? '领读' : '跟读', x + 28, y + 22);
  });

  // 中央当前词
  if (item) {
    ctx.fillStyle = theme.text.primary;
    ctx.font = `900 96px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = theme.accent;
    ctx.shadowBlur = 0;
    ctx.fillText(item.word, cx, cy - 8);
    if (item.meaning) {
      ctx.font = '400 44px system-ui, sans-serif';
      ctx.fillStyle = theme.text.secondary;
      ctx.fillText(item.meaning, cx, cy + 78);
    }
  }
}

function drawTitle(ctx, theme, state) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  if (state.title) {
    const g = ctx.createLinearGradient(W / 2 - 300, 0, W / 2 + 300, 60);
    g.addColorStop(0, theme.accent);
    g.addColorStop(1, theme.text.primary);
    ctx.fillStyle = g;
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText(state.title, W / 2, 42);
  }
  if (state.subtitle) {
    ctx.fillStyle = theme.text.secondary;
    ctx.font = '400 32px system-ui, sans-serif';
    ctx.fillText(state.subtitle, W / 2, 122);
  }
}

function drawPills(ctx, theme, state) {
  if (!state.words.length) return;
  const pillW = 120, pillH = 44, gap = 14;
  const total = state.words.length * (pillW + gap) - gap;
  let x = (W - total) / 2;
  const y = H - 130;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 24px system-ui, sans-serif';
  state.words.forEach((w, i) => {
    const active = i === state.currentIndex;
    ctx.fillStyle = active ? theme.accent : 'rgba(255,255,255,0.10)';
    roundRect(ctx, x, y, pillW, pillH, 22);
    ctx.fill();
    ctx.fillStyle = active ? '#fff' : theme.text.secondary;
    ctx.fillText(w.word, x + pillW / 2, y + pillH / 2 + 1, pillW - 12);
    x += pillW + gap;
  });
}

function drawFooter(ctx, theme, state) {
  ctx.textBaseline = 'bottom';
  ctx.font = '400 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text.secondary;
  ctx.fillText('♪ ' + (theme.bgmLabel || ''), 40, H - 36);
  if (state.credit) {
    ctx.textAlign = 'right';
    ctx.fillText(state.credit, W - 40, H - 36);
  }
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
