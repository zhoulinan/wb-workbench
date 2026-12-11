// Andika 字体加载（SIL OFL 1.1，见 src/assets/fonts/OFL.txt）。
// 本模块为纯字符串函数：url 由调用方注入（工作台 ?url / 导出 data URI），
// 运行时代码不引用任何外部 URL，离线可用。

export const ANDIKA_FAMILY = 'Andika';

/** Google Fonts 标准 latin / latin-ext unicode-range（覆盖音标 IPA 扩展区）。 */
const RANGES = {
  latin: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  latinExt: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF',
};

function face(url, weight, range) {
  if (!url) return '';
  return `@font-face{font-family:'${ANDIKA_FAMILY}';font-style:normal;font-weight:${weight};font-display:swap;src:url(${url}) format('woff2');unicode-range:${range};}`;
}

/**
 * 生成 Andika @font-face CSS（latin + latin-ext 两组，各 400/700）。
 * @param {{regular?:string, regularExt?:string, bold?:string, boldExt?:string}} urls woff2 地址（相对路径或 data URI）
 * @returns {string} CSS 文本（可注入 <style>）
 */
export function buildFontFaceCss(urls = {}) {
  return [
    face(urls.regular, 400, RANGES.latin),
    face(urls.regularExt, 400, RANGES.latinExt),
    face(urls.bold, 700, RANGES.latin),
    face(urls.boldExt, 700, RANGES.latinExt),
  ].filter(Boolean).join('\n');
}
