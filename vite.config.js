import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    // 单文件导出思路：导出时在浏览器端把 JS/CSS 内联进 HTML，
    // 这里保持常规产物即可（导出逻辑不依赖 dist 结构）。
    assetsInlineLimit: 1024 * 1024,
    // W-P3：三页多入口（工作台 index.html 默认入口 + 首页 + 课件下载），产物可独立访问。
    rollupOptions: {
      input: {
        index: 'index.html',
        home: 'home.html',
        download: 'download.html',
      },
    },
  },
  server: {
    port: 5173,
  },
});
