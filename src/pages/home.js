// 首页（产品说明页）：hero + 三步说明 + 四特性卡 + 单 CTA「进入工作台」。
// 视觉沿用 W-003r token（明亮舞台色系），不做营销渐变轰炸；文案为原创，不含会员/注册。
import { renderNav } from '../site/nav.js';

const FEATURES = [
  {
    icon: '♪',
    title: '节拍闪读',
    desc: '单词按音节切分成拍，领读亮红卡、跟读亮蓝卡，卡随节拍点亮——眼耳同步，记一个闪一个。',
  },
  {
    icon: '📚',
    title: '教材词库',
    desc: '内置人教版 PEP 小学三年级至五年级词库：6 册 × 6 单元共 36 单元，单元名与教材一致。',
  },
  {
    icon: '🎨',
    title: '6 套模板',
    desc: '明亮舞台 / 霓虹夜 / 星空单色 / 海浪律动 / 霓虹网格 / 点阵实验室，一键切换并实时预览。',
  },
  {
    icon: '📦',
    title: '离线 HTML 导出',
    desc: '课件打包成单文件 HTML，字体与背景全部内联，双击即放，断网可用，不依赖任何后端。',
  },
];

const STEPS = [
  {
    num: '1',
    title: '选词',
    desc: '从 PEP 词库按册次挑单元，或粘贴自定义词表（支持 .txt/.csv 导入）。',
  },
  {
    num: '2',
    title: '预览',
    desc: '四宫格实时预览：调模板、改版式、挑领读/跟读声音，节拍立刻可见可听。',
  },
  {
    num: '3',
    title: '出片',
    desc: '一键导出单文件离线课件，课堂投影、家用电脑都能直接打开播放。',
  },
];

function renderHome() {
  const app = document.getElementById('app');
  const steps = STEPS.map(s => `
  <div class="home-step">
    <span class="home-step-num">${s.num}</span>
    <div>
      <div class="home-step-title">${s.title}</div>
      <div class="home-step-desc muted">${s.desc}</div>
    </div>
  </div>`).join('');

  const cards = FEATURES.map(f => `
  <div class="home-card">
    <div class="home-card-icon" aria-hidden="true">${f.icon}</div>
    <div class="home-card-title">${f.title}</div>
    <div class="home-card-desc muted">${f.desc}</div>
  </div>`).join('');

  app.innerHTML = `
<div class="wb-root page-home">
  <header class="wb-header">
    <div class="wb-logo">WB<span>·</span>Workbench</div>
    <div class="wb-tagline">四宫格单词节拍闪读课件工作台</div>
  </header>
  ${renderNav('home')}
  <main class="home-main">
    <section class="home-hero">
      <h1 class="home-title">让单词跟着节拍闪动</h1>
      <p class="home-subtitle muted">四宫格 · 领读跟读 · 单文件离线课件 —— 在浏览器里把教材单元做成会闪的单词课件</p>
      <a class="btn primary home-cta" href="index.html">进入工作台 →</a>
    </section>

    <section class="home-section">
      <div class="home-section-head">三步出一个课件</div>
      <div class="home-steps">${steps}</div>
    </section>

    <section class="home-section">
      <div class="home-section-head">平台特性</div>
      <div class="home-cards">${cards}</div>
    </section>

    <footer class="home-footer muted">技术支持 · WB-Workbench · 纯前端实现，无需登录注册</footer>
  </main>
</div>`;
}

renderHome();
