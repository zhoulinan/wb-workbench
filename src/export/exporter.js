// 导出入口：工作台浏览器端使用。Vite 通过 ?raw 提供模块源码字符串，
// 字体经 ?url（构建时 assetsInlineLimit 已将其内联为 data URI，离线可用）。
// 纯拼装逻辑在 assemble.js（node 可直接测），此处仅做依赖注入。
import { assembleLessonHtml, normalizeLessonData } from './assemble.js';
import engineSrc from '../beat/engine.js?raw';
import rendererSrc from '../render/renderer.js?raw';
import geometrySrc from '../render/geometry.js?raw';
import layoutSrc from '../render/layout.js?raw';
import themesSrc from '../themes.js?raw';
import themeParamsSrc from '../theme-params.js?raw';
import bgmSrc from '../bgm.js?raw';
import voiceSrc from '../voice.js?raw';
import playerSrc from '../play/player.js?raw';
import { buildFontFaceCss } from '../fonts.js';
import andikaRegularUrl from '../assets/fonts/Andika-Regular.woff2?inline';
import andikaRegularExtUrl from '../assets/fonts/Andika-RegularExt.woff2?inline';
import andikaBoldUrl from '../assets/fonts/Andika-Bold.woff2?inline';
import andikaBoldExtUrl from '../assets/fonts/Andika-BoldExt.woff2?inline';

// Andika（SIL OFL 1.1，许可证见 src/assets/fonts/OFL.txt）随导出内联，无外部请求
const fontCssSrc = buildFontFaceCss({
  regular: andikaRegularUrl,
  regularExt: andikaRegularExtUrl,
  bold: andikaBoldUrl,
  boldExt: andikaBoldExtUrl,
});

export { normalizeLessonData };

/**
 * 生成单文件离线课件 HTML。
 * @param {{words, title, subtitle, themeId, bpm, loopCount,
 *          leadEnabled, followEnabled, credit, bgImageDataUrl,
 *          themeParams, bgmId, bgmVolume, leadVoice, followVoice,
 *          layout, gridRows, gridCols}} opts
 */
export function buildStandaloneHtml(opts) {
  return assembleLessonHtml(normalizeLessonData(opts), {
    engineSrc, rendererSrc, geometrySrc, layoutSrc, themesSrc, themeParamsSrc, bgmSrc, voiceSrc, playerSrc,
    fontCssSrc,
  });
}
