// 样张门禁：预渲染背景板 + 新卡片参数合成 1 帧播放画面（1920×1080）。
// 仅用于 owner 过目；产品渲染器在 src/render/renderer.js。
import {
  W, H, CARD_BOX, CARD_FILL_TOP, CARD_FILL_BOTTOM, CARD_ACCENTS,
  PILL_BAND, MEANING_LAYOUT, FOOTER_LAYOUT, computeCardRects, accentForCell,
  fitWordFont, wavePolygon,
} from '/src/render/geometry.js';

const DEMO_WORDS = [
  { word: 'cat', meaning: '猫' }, { word: 'dog', meaning: '狗' }, { word: 'pig', meaning: '猪' },
  { word: 'hen', meaning: '母鸡' }, { word: 'fox', meaning: '狐狸' }, { word: 'bee', meaning: '蜜蜂' },
  { word: 'ant', meaning: '蚂蚁' }, { word: 'cow', meaning: '奶牛' }, { word: 'owl', meaning: '猫头鹰' },
  { word: 'bat', meaning: '蝙蝠' }, { word: 'rat', meaning: '老鼠' }, { word: 'yak', meaning: '牦牛' },
];
const CURRENT = 0;
const ACTIVE_CELL = 0;
const LAYOUT = new URLSearchParams(location.search).get('layout') || 'quad';
const THEME = new URLSearchParams(location.search).get('theme') || 'bright';

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function loadFonts() {
  const faces = [
    ['Andika', 'normal', 400, 'Andika-Regular.woff2'],
    ['Andika', 'normal', 700, 'Andika-Bold.woff2'],
  ];
  for (const [family, style, weight, file] of faces) {
    const ff = new FontFace(family, `url(/src/assets/fonts/${file}) format('woff2')`, { style, weight });
    await ff.load();
    document.fonts.add(ff);
  }
  await document.fonts.ready;
}

function roundedPath(x, y, w, h, r) {
  const p = new Path2D();
  p.moveTo(x + r, y);
  p.arcTo(x + w, y, x + w, y + h, r);
  p.arcTo(x + w, y + h, x, y + h, r);
  p.arcTo(x, y + h, x, y, r);
  p.arcTo(x, y, x + w, y, r);
  p.closePath();
  return p;
}

function textMeasure(t, px) {
  ctx.save();
  ctx.font = `700 ${px}px Andika, "Segoe UI", sans-serif`;
  const m = ctx.measureText(t);
  ctx.restore();
  return {
    width: m.width,
    inkHeight: (m.actualBoundingBoxAscent || px * 0.72) + Math.abs(m.actualBoundingBoxDescent || 0),
  };
}

function drawBackground(base, fx, effects = 0.6) {
  ctx.drawImage(base, 0, 0, W, H);
  if (fx) {
    ctx.save();
    ctx.globalAlpha = effects;
    ctx.drawImage(fx, 0, 0, W, H);
    ctx.restore();
  }
  // 顶部文字压暗（不是背景本体，只为词条/中文可读）
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.24);
  g.addColorStop(0, 'rgba(4,5,14,0.42)');
  g.addColorStop(1, 'rgba(4,5,14,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H * 0.24);
}

function drawPills(words, current) {
  const { x, y, w, h, radius } = PILL_BAND;
  ctx.save();
  ctx.fillStyle = 'rgba(9,11,22,0.78)';
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  const p = roundedPath(x, y, w, h, radius);
  ctx.fill(p); ctx.stroke(p);

  const maxShow = 12;
  const n = Math.min(words.length, maxShow);
  const gap = 8;
  const cellW = (w - 32 - gap * (n - 1)) / n;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const cx = x + 16 + i * (cellW + gap);
    const active = i === current;
    if (active) {
      ctx.fillStyle = 'rgba(79,134,247,0.92)';
      const pp = roundedPath(cx, y + 8, cellW, h - 16, (h - 16) / 2);
      ctx.fill(pp);
    }
    ctx.fillStyle = active ? '#ffffff' : 'rgba(214,220,240,0.82)';
    let px = 28;
    do {
      ctx.font = `700 ${px}px Andika, "Segoe UI", sans-serif`;
      if (ctx.measureText(words[i].word).width <= cellW - 16) break;
      px -= 2;
    } while (px > 16);
    ctx.fillText(words[i].word, cx + cellW / 2, y + h / 2 + 1);
  }
  ctx.restore();
}

function drawMeaning(text) {
  if (!text) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${MEANING_LAYOUT.fontPx}px "Microsoft YaHei", "PingFang SC", sans-serif`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(8,9,18,0.88)';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 24;
  ctx.strokeText(text, W / 2, MEANING_LAYOUT.centerY);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, W / 2, MEANING_LAYOUT.centerY);
  ctx.restore();
}

function drawCard(rect, index, word, active) {
  const accent = accentForCell(index, LAYOUT);
  const phase = index * 0.9 + 0.4;
  const pts = wavePolygon(rect, { amplitude: 5.5, segments: 22, phase });
  const path = new Path2D();
  pts.forEach((p, i) => i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y));
  path.closePath();

  const g = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
  g.addColorStop(0, CARD_FILL_TOP);
  g.addColorStop(1, CARD_FILL_BOTTOM);
  ctx.save();
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.fill(path);
  ctx.restore();

  // 当前卡：外圈大范围光晕 + 锐利描边；非当前卡：细光晕，保持满亮度
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = accent.color;
  ctx.shadowColor = accent.color;
  if (active) {
    ctx.shadowBlur = 46;
    ctx.lineWidth = 16;
    ctx.globalAlpha = 0.55;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 18;
    ctx.lineWidth = 10;
    ctx.stroke(path);
  } else {
    ctx.shadowBlur = 12;
    ctx.lineWidth = 10;
    ctx.globalAlpha = 0.94;
    ctx.stroke(path);
  }
  ctx.restore();

  // 单词：四卡同词同显，各自强调色
  const fit = fitWordFont(word, rect, { layout: LAYOUT, measure: textMeasure });
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(fit.condense, 1);
  ctx.font = `700 ${fit.fontPx}px Andika, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(word);
  const ascent = m.actualBoundingBoxAscent || fit.fontPx * 0.72;
  const descent = Math.abs(m.actualBoundingBoxDescent || 0);
  ctx.fillStyle = accent.color;
  ctx.fillText(word, 0, (ascent - descent) / 2);
  ctx.restore();

}

function drawFooter(current, total) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 34px Andika, "Segoe UI", sans-serif';
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(8,9,18,0.8)';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 16;
  const label = `${current + 1} / ${total}`;
  ctx.strokeText(label, FOOTER_LAYOUT.progressX, FOOTER_LAYOUT.baselineY);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, FOOTER_LAYOUT.progressX, FOOTER_LAYOUT.baselineY);

  const r = FOOTER_LAYOUT.buttonR;
  const cy = FOOTER_LAYOUT.baselineY - r - 2;
  for (let i = 0; i < 3; i++) {
    const cx = FOOTER_LAYOUT.controlsRight - (2 - i) * (r * 2 + 22) - r;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(9,11,22,0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    if (i === 0) {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.28, cy - r * 0.42);
      ctx.lineTo(cx + r * 0.46, cy);
      ctx.lineTo(cx - r * 0.28, cy + r * 0.42);
      ctx.closePath();
      ctx.fill();
    } else if (i === 1) {
      ctx.fillRect(cx - r * 0.34, cy - r * 0.34, r * 0.68, r * 0.68);
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.36, 0, Math.PI * 2);
      ctx.lineWidth = r * 0.2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5);
        ctx.lineTo(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

async function render() {
  await loadFonts();
  const base = await loadImage(`/src/assets/stage/stage-${THEME}.webp`);
  let fx = null;
  try { fx = await loadImage(`/src/assets/stage/stage-${THEME}-fx.webp`); } catch (e) { /* 无光效层 */ }
  ctx.clearRect(0, 0, W, H);
  drawBackground(base, fx, 0.6);
  const rects = computeCardRects(LAYOUT);
  const word = DEMO_WORDS[CURRENT].word;
  rects.forEach((rect, i) => drawCard(rect, i, word, i === (ACTIVE_CELL % rects.length)));
  // 中央词实际上每张卡都画；四卡同词
  drawPills(DEMO_WORDS, CURRENT);
  drawMeaning(DEMO_WORDS[CURRENT].meaning);
  drawFooter(CURRENT, DEMO_WORDS.length);
  window.__sampleReady = true;
}

render().catch(err => {
  console.error(err);
  window.__sampleError = String(err && err.stack || err);
});
