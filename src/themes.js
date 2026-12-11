// 6 套主题模板与参数包：原创配色、网格、四宫格双色组、默认 BGM、渲染参数表。
// 风格方向与原站 6 主题大致对应（明亮舞台 / 霓虹夜 / 水墨 / 海浪 / 紫红网格 / 绿色点阵），
// 但所有颜色与参数均为本项目原创近似，不含任何第三方素材或品牌内容。

export const THEMES = [
  {
    id: 'bright-stage',
    name: '明亮舞台',
    dark: false,
    stage: true, // A 方向：绚丽舞台场景（拱门/灯束/侧塔/地台/彩纸/粒子/暗角）
    bg: { type: 'radial', stops: ['#fdf6ec', '#f7e8d0', '#eddcb8'] },
    grid: { color: 'rgba(190,160,110,0.35)', gap: 4, mode: 'line' },
    cells: {
      male: ['#f5a623', '#e8871e', '#d97706', '#c2610a'],
      female: ['#5b9bd5', '#4a8bc2', '#3f7cb0', '#356d9e'],
    },
    text: { primary: '#4a3a20', secondary: '#8a7040' },
    accent: '#e8952a',
    bgmLabel: '阳光跳跃',
    bgmId: 'sunny-bounce',
    bgmVolume: 50,
    params: {
      borderShape: 'rounded', lineStyle: 'solid', lineWidth: 6,
      background: 'gradient', effects: 55,
      starColor: '#ffd98a', glow: '#ffb347',
      wave: { amplitude: 12, speed: 1.4, segments: 10 },
    },
  },
  {
    id: 'neon-night',
    name: '霓虹夜',
    dark: true,
    bg: { type: 'radial', stops: ['#141428', '#0f0f22', '#090914'] },
    grid: { color: 'rgba(120,90,255,0.22)', gap: 6, mode: 'line' },
    cells: {
      male: ['#ff4d8f', '#e63d7e', '#cc2f6d', '#b0225c'],
      female: ['#38e8ff', '#22d0ea', '#0fb8d4', '#0aa0bb'],
    },
    text: { primary: '#f0f0ff', secondary: '#9a9ac0' },
    accent: '#b44dff',
    bgmLabel: '星际律动',
    bgmId: 'cosmic-pulse',
    bgmVolume: 50,
    params: {
      borderShape: 'rounded', lineStyle: 'dashed', lineWidth: 8,
      background: 'stars', effects: 70,
      starColor: '#a8dcff', glow: '#ff5da2',
      wave: { amplitude: 18, speed: 1.8, segments: 12 },
    },
  },
  {
    id: 'ink-mono',
    name: '水墨单色',
    dark: false,
    bg: { type: 'solid', stops: ['#f7f5f0'] },
    grid: { color: 'rgba(60,60,60,0.18)', gap: 8, mode: 'dot' },
    cells: {
      male: ['#3a3a3a', '#2f2f2f', '#262626', '#1d1d1d'],
      female: ['#8a8a8a', '#7a7a7a', '#6c6c6c', '#5e5e5e'],
    },
    text: { primary: '#222', secondary: '#666' },
    accent: '#555',
    bgmLabel: '温柔晨读',
    bgmId: 'gentle-morning',
    bgmVolume: 40,
    params: {
      borderShape: 'rounded', lineStyle: 'dotted', lineWidth: 4,
      background: 'grid', effects: 35,
      starColor: '#777777', glow: '#555555',
      wave: { amplitude: 8, speed: 1.0, segments: 8 },
    },
  },
  {
    id: 'wave-rhythm',
    name: '海浪律动',
    dark: false,
    bg: { type: 'linear', stops: ['#e6f7ff', '#d0ecf7', '#b8dcec'] },
    grid: { color: 'rgba(60,130,170,0.25)', gap: 5, mode: 'line' },
    cells: {
      male: ['#1f8fbf', '#1a7dab', '#156a95', '#105a80'],
      female: ['#33bfa6', '#2aac95', '#239583', '#1c8070'],
    },
    text: { primary: '#1d4858', secondary: '#4a7f95' },
    accent: '#22a5c4',
    bgmLabel: '欢乐节拍',
    bgmId: 'happy-beat',
    bgmVolume: 55,
    params: {
      borderShape: 'wave', lineStyle: 'solid', lineWidth: 10,
      background: 'gradient', effects: 60,
      starColor: '#c9f4ff', glow: '#22a5c4',
      wave: { amplitude: 14, speed: 2.0, segments: 14 },
    },
  },
  {
    id: 'neon-grid',
    name: '霓虹网格',
    dark: true,
    bg: { type: 'solid', stops: ['#0d0d1a'] },
    grid: { color: 'rgba(255,70,140,0.28)', gap: 10, mode: 'line' },
    cells: {
      male: ['#ff3366', '#e62b5a', '#cc2450', '#a61e42'],
      female: ['#ffcc00', '#e6b800', '#cca300', '#b38e00'],
    },
    text: { primary: '#fff', secondary: '#8888aa' },
    accent: '#ff3366',
    bgmLabel: '专注模式',
    bgmId: 'focus-mode',
    bgmVolume: 50,
    params: {
      borderShape: 'rounded', lineStyle: 'solid', lineWidth: 5,
      background: 'grid', effects: 80,
      starColor: '#ff9ac1', glow: '#ff3366',
      wave: { amplitude: 14, speed: 1.6, segments: 10 },
    },
  },
  {
    id: 'dot-lab',
    name: '点阵实验室',
    dark: true,
    bg: { type: 'solid', stops: ['#101820'] },
    grid: { color: 'rgba(0,255,170,0.15)', gap: 12, mode: 'dot' },
    cells: {
      male: ['#00e5a0', '#00cf90', '#00b880', '#00a070'],
      female: ['#4d7cff', '#3d6aee', '#2f5adb', '#2448c4'],
    },
    text: { primary: '#e0fff4', secondary: '#5a8a7a' },
    accent: '#00e5a0',
    bgmLabel: '原始律动',
    bgmId: 'primal-groove',
    bgmVolume: 45,
    params: {
      borderShape: 'rounded', lineStyle: 'dotted', lineWidth: 7,
      background: 'grid', effects: 65,
      starColor: '#7dffd0', glow: '#00e5a0',
      wave: { amplitude: 16, speed: 2.2, segments: 12 },
    },
  },
];

export function getTheme(id) {
  return THEMES.find(t => t.id === id) || THEMES[0];
}
