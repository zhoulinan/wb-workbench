// 舞台背景板资源：三套主题的底板 + 光效层（WebP，均由 tools/stage-render 用 CC0 模型离屏渲染）。
// 工作台预览用 URL 加载；导出时按当前主题抓取字节并转 data URL，保证单文件离线可用。

import brightBase from './assets/stage/stage-bright.webp?url';
import brightFx from './assets/stage/stage-bright-fx.webp?url';
import neonBase from './assets/stage/stage-neon.webp?url';
import neonFx from './assets/stage/stage-neon-fx.webp?url';
import starryBase from './assets/stage/stage-starry.webp?url';
import starryFx from './assets/stage/stage-starry-fx.webp?url';

export const STAGE_ASSET_URLS = Object.freeze({
  'bright-stage': { base: brightBase, fx: brightFx },
  'neon-night': { base: neonBase, fx: neonFx },
  'starry-mono': { base: starryBase, fx: starryFx },
});

const imageCache = new Map();

function loadImage(url) {
  if (!url) return Promise.resolve(null);
  if (imageCache.has(url)) return imageCache.get(url);
  const p = new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  imageCache.set(url, p);
  return p;
}

/** 加载全部舞台主题的底板/光效层，返回 { [themeId]: { base, fx } }。 */
export async function loadStageImages() {
  const out = {};
  await Promise.all(Object.entries(STAGE_ASSET_URLS).map(async ([id, urls]) => {
    const [base, fx] = await Promise.all([loadImage(urls.base), loadImage(urls.fx)]);
    out[id] = { base, fx };
  }));
  return out;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function urlToDataUrl(url) {
  if (!url) return null;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`stage asset ${res.status}`);
  return blobToDataUrl(await res.blob());
}

/**
 * 取某主题背景板的数据 URI（供导出 HTML 内联）。
 * 失败时返回 null，导出仍可回落到程序化背景。
 */
export async function stageAssetsDataUrls(themeId) {
  const urls = STAGE_ASSET_URLS[themeId];
  if (!urls) return null;
  try {
    const [base, fx] = await Promise.all([urlToDataUrl(urls.base), urlToDataUrl(urls.fx)]);
    return { [themeId]: { base, fx } };
  } catch (e) {
    return null;
  }
}
