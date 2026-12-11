// 6 套主题模板与参数包：原创配色、网格、四宫格双色组、默认 BGM、渲染参数表。
// 风格方向与原站 6 主题大致对应（明亮舞台 / 霓虹夜 / 水墨 / 海浪 / 紫红网格 / 绿色点阵），
// 但所有颜色与参数均为本项目原创近似，不含任何第三方素材或品牌内容。

export const THEMES = [
  {
    id: 'bright-stage',
    name: '明亮舞台',
    dark: false,
    stage: true, // A1b：预渲染舞台背景板（明亮蓝紫剧场）
    stageAssets: { base: 'bright', fx: 'bright' },
    bg: { type: 'linear', stops: ['#2b2a6e', '#171441', '#0b0b22'] },
    grid: { color: 'rgba(180,190,255,0.16)', gap: 4, mode: 'line' },
    cells: {
      male: ['#4F86F7', '#4F86F7', '#4F86F7', '#4F86F7'],
      female: ['#4F86F7', '#4F86F7', '#4F86F7', '#4F86F7'],
    },
    text: { primary: '#f2f4ff', secondary: '#b9c0e6' },
    accent: '#4F86F7',
    bgmLabel: '阳光跳跃',
    bgmId: 'sunny-bounce',
    bgmVolume: 50,
    params: {
      borderShape: 'wave', lineStyle: 'solid', lineWidth: 6,
      background: 'stage', effects: 55,
      starColor: '#cfd8ff', glow: '#4F86F7',
      wave: { amplitude: 11, speed: 1.4, segments: 10 },
    },
  },
  {
    id: 'neon-night',
    name: '霓虹夜',
    dark: true,
    stage: true,
    stageAssets: { base: 'neon', fx: 'neon' },
    bg: { type: 'linear', stops: ['#1c0f45', '#12082e', '#07040f'] },
    grid: { color: 'rgba(120,90,255,0.22)', gap: 6, mode: 'line' },
    cells: {
      male: ['#ff4d8f', '#ff4d8f', '#ff4d8f', '#ff4d8f'],
      female: ['#38e8ff', '#38e8ff', '#38e8ff', '#38e8ff'],
    },
    text: { primary: '#f0f0ff', secondary: '#9a9ac0' },
    accent: '#b44dff',
    bgmLabel: '星际律动',
    bgmId: 'cosmic-pulse',
    bgmVolume: 50,
    params: {
      borderShape: 'wave', lineStyle: 'solid', lineWidth: 6,
      background: 'stage', effects: 70,
      starColor: '#a8dcff', glow: '#ff5da2',
      wave: { amplitude: 11, speed: 1.8, segments: 12 },
    },
  },
  {
    id: 'starry-mono',
    name: '星空单色',
    dark: true,
    stage: true,
    stageAssets: { base: 'starry', fx: 'starry' },
    bg: { type: 'linear', stops: ['#111834', '#0a0f24', '#05060f'] },
    grid: { color: 'rgba(160,175,220,0.16)', gap: 8, mode: 'dot' },
    cells: {
      male: ['#9fb2f0', '#9fb2f0', '#9fb2f0', '#9fb2f0'],
      female: ['#9fb2f0', '#9fb2f0', '#9fb2f0', '#9fb2f0'],
    },
    text: { primary: '#e9edff', secondary: '#9aa4c8' },
    accent: '#9fb2f0',
    bgmLabel: '温柔晨读',
    bgmId: 'gentle-morning',
    bgmVolume: 40,
    params: {
      borderShape: 'wave', lineStyle: 'solid', lineWidth: 6,
      background: 'stage', effects: 35,
      starColor: '#dbe4ff', glow: '#9fb2f0',
      wave: { amplitude: 10, speed: 1.0, segments: 8 },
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
