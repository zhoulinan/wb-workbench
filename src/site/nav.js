// 三页共享导航条（首页 / 工作台 / 课件下载），沿用 W-003r 视觉 token。
// active 取 'home' | 'workbench' | 'download'。

const PAGES = [
  { id: 'home', label: '首页', href: 'home.html' },
  { id: 'workbench', label: '工作台', href: 'index.html' },
  { id: 'download', label: '课件下载', href: 'download.html' },
];

export function renderNav(active) {
  return `<nav class="site-nav" aria-label="页面导航">
${PAGES.map(p => `  <a class="site-nav-link${p.id === active ? ' active' : ''}" href="${p.href}"${p.id === active ? ' aria-current="page"' : ''}>${p.label}</a>`).join('\n')}
</nav>`;
}
