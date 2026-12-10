// 导出入口：工作台浏览器端使用。Vite 通过 ?raw 提供模块源码字符串。
// 纯拼装逻辑在 assemble.js（node 可直接测），此处仅做依赖注入。
import { assembleLessonHtml, normalizeLessonData } from './assemble.js';
import engineSrc from '../beat/engine.js?raw';
import rendererSrc from '../render/renderer.js?raw';
import themesSrc from '../themes.js?raw';
import themeParamsSrc from '../theme-params.js?raw';
import bgmSrc from '../bgm.js?raw';
import voiceSrc from '../voice.js?raw';
import playerSrc from '../play/player.js?raw';

export { normalizeLessonData };

/**
 * 生成单文件离线课件 HTML。
 * @param {{words, title, subtitle, themeId, bpm, loopCount,
 *          leadEnabled, followEnabled, credit, bgImageDataUrl,
 *          themeParams, bgmId, bgmVolume, leadVoice, followVoice}} opts
 */
export function buildStandaloneHtml(opts) {
  return assembleLessonHtml(normalizeLessonData(opts), {
    engineSrc, rendererSrc, themesSrc, themeParamsSrc, bgmSrc, voiceSrc, playerSrc,
  });
}
