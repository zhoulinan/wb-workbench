// 6 套主题模板：自研配色与网格参数。
// 每套含：背景类型、网格、四宫格配色（male/female 各一组）、默认 BGM 标识。

export const THEMES = [
  {
    id: 'bright-stage',
    name: '明亮舞台',
    dark: false,
    bg: { type: 'radial', stops: ['#fdf6ec', '#f7e8d0', '#eddcb8'] },
    grid: { color: 'rgba(190,160,110,0.35)', gap: 4 },
    cells: {
      male: ['#f5a623', '#e8871e', '#d97706', '#c2610a'],
      female: ['#5b9bd5', '#4a8bc2', '#3f7cb0', '#356d9e'],
    },
    text: { primary: '#4a3a20', secondary: '#8a7040' },
    accent: '#e8952a',
    bgmLabel: '轻快节奏',
  },
  {
    id: 'neon-night',
    name: '霓虹夜',
    dark: true,
    bg: { type: 'radial', stops: ['#141428', '#0f0f22', '#090914'] },
    grid: { color: 'rgba(120,90,255,0.22)', gap: 6 },
    cells: {
      male: ['#ff4d8f', '#e63d7e', '#cc2f6d', '#b0225c'],
      female: ['#38e8ff', '#22d0ea', '#0fb8d4', '#0aa0bb'],
    },
    text: { primary: '#f0f0ff', secondary: '#9a9ac0' },
    accent: '#b44dff',
    bgmLabel: '电子律动',
  },
  {
    id: 'ink-mono',
    name: '水墨单色',
    dark: false,
    bg: { type: 'solid', stops: ['#f7f5f0'] },
    grid: { color: 'rgba(60,60,60,0.18)', gap: 8 },
    cells: {
      male: ['#3a3a3a', '#2f2f2f', '#262626', '#1d1d1d'],
      female: ['#8a8a8a', '#7a7a7a', '#6c6c6c', '#5e5e5e'],
    },
    text: { primary: '#222', secondary: '#666' },
    accent: '#555',
    bgmLabel: '古筝点缀',
  },
  {
    id: 'wave-rhythm',
    name: '海浪律动',
    dark: false,
    bg: { type: 'linear', stops: ['#e6f7ff', '#d0ecf7', '#b8dcec'] },
    grid: { color: 'rgba(60,130,170,0.25)', gap: 5 },
    cells: {
      male: ['#1f8fbf', '#1a7dab', '#156a95', '#105a80'],
      female: ['#33bfa6', '#2aac95', '#239583', '#1c8070'],
    },
    text: { primary: '#1d4858', secondary: '#4a7f95' },
    accent: '#22a5c4',
    bgmLabel: '海浪氛围',
  },
  {
    id: 'neon-grid',
    name: '霓虹网格',
    dark: true,
    bg: { type: 'solid', stops: ['#0d0d1a'] },
    grid: { color: 'rgba(255,70,140,0.28)', gap: 10 },
    cells: {
      male: ['#ff3366', '#e62b5a', '#cc2450', '#a61e42'],
      female: ['#ffcc00', '#e6b800', '#cca300', '#b38e00'],
    },
    text: { primary: '#fff', secondary: '#8888aa' },
    accent: '#ff3366',
    bgmLabel: '合成器节拍',
  },
  {
    id: 'dot-lab',
    name: '点阵实验室',
    dark: true,
    bg: { type: 'solid', stops: ['#101820'] },
    grid: { color: 'rgba(0,255,170,0.15)', gap: 12 },
    cells: {
      male: ['#00e5a0', '#00cf90', '#00b880', '#00a070'],
      female: ['#4d7cff', '#3d6aee', '#2f5adb', '#2448c4'],
    },
    text: { primary: '#e0fff4', secondary: '#5a8a7a' },
    accent: '#00e5a0',
    bgmLabel: '芯片音乐',
  },
];

export function getTheme(id) {
  return THEMES.find(t => t.id === id) || THEMES[0];
}
