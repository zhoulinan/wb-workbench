# W-001 执行报告（MVP：四宫格单词节拍闪读课件工作台）

- 执行 Agent：executor（worktree `mermaid`，分支 `zhoulinan/mermaid`）
- 日期：2026-12-11
- 规格：docs/specs/W-001-mvp.md

## 交付概览

纯前端单页应用（Vite + 原生 JS，无框架），三栏布局：左栏单词录入（按词库/自定义双 Tab）、中栏 16:9 canvas 预览 + 6 套主题 + 播放控制、右栏参数与导出。核心交付为单文件离线 HTML 导出（内联 JS/词表/参数/背景图，双击可播）。

## 修改文件清单

新增：
- `index.html`、`package.json`、`package-lock.json`、`vite.config.js`
- `src/main.js` — 工作台 UI（三栏布局、事件、状态）
- `src/style.css` — 工作台样式（原创）
- `src/beat/engine.js` — 节拍引擎（纯函数：音节估算、拍数布局、调度、cell 洗牌）
- `src/render/renderer.js` — canvas 渲染器（1920×1080 逻辑分辨率，幂等画帧）
- `src/play/player.js` — 播放器（Web Audio 节拍音效 + SpeechSynthesis 朗读 + 暂停/停止）
- `src/export/exporter.js` — 单文件离线 HTML 导出（`?raw` 内联模块源码）
- `src/themes.js` — 6 套主题（自研配色/网格/四宫格双色组/BGM 标识）
- `public/data/vocab_banks/人教版PEP（小学）/pep.json` — 三层词库（三年级/四年级/五年级 × 上/下册；Unit1 共 3 个单元已填真实词表，其余留结构）
- `tests/beat.test.js` — 节拍引擎单测（161 断言）
- `tools/verify.cjs`、`tools/debug-export.cjs` — CDP 验收/调试脚本（本地用，非交付依赖）
- `docs/reviews/W-001-report.md`、截图 3 张

修改：
- `tools/check.js` — 由 CommonJS 改为 ESM（package.json `"type": "module"` 后原 `require` 写法无法运行；仅改模块加载方式，检查逻辑未动）

## 节拍引擎设计（纯函数）

- `scheduleBeats(words, {bpm, loopCount})` → `{bpm, beatSec, totalBeats, entries, timeline}`
- bpm ∈ {90,120,140}（非法回落 120），beatSec = 60/bpm
- 音节 ≥3 → 2 小节 8 拍；否则 1 小节 4 拍；起始拍 = 前面词拍数之和
- 四宫格 cell：每词按确定性 seed（xorshift32）洗牌 [0,1,2,3]，音节序号取模取 cell；同 seed 可复现（可单测）
- 领读/跟读交替：偶数绝对拍 male、奇数拍 female
- 音节数：词库数据自带 `syllables` 优先，否则元音组计数 + 双元音/词尾 e/-le 修正

## 验收命令输出（全部实跑）

1. `node tools/check.js` → `check wb-workbench: OK`（exit 0）
2. `node tests/beat.test.js` → `beat.test: 161 passed, 0 failed`（exit 0）
   覆盖：音节估算、拍数布局、bpm 映射与非法值回落、起始拍累计、cell 0-3 合法且为排列、role 交替、循环累计起始拍、空词表
3. `npm run build` → `✓ built in 297ms`（dist/index.html + assets，exit 0）
4. 静态服务 + 无头 Chrome（CDP 驱动）实测：
   - 三栏布局正常渲染，词库下拉可选、加入词表后 12 词、播放中 canvas 有内容
   - 导出 HTML（21755 B）以 `file://` 双击场景打开 → 标题正常、点击即播、四宫格+词条 pills 正常绘制（见截图 3）

## 截图（存 docs/reviews/）

- `W-001-shot-layout.png` — 三栏布局全景（空闲态）
- `W-001-shot-playing.png` — 播放中一帧（eraser 词、cell 高亮、音节点、pills）
- `W-001-shot-exported-playing.png` — 导出文件离线播放中一帧（霓虹夜主题）

副本另存于 `.local/shots/`。

## 已知限制

1. 词库仅 3 个单元填了真实词表（三年级上 Unit1/2/3、四年级上 Unit1/2、五年级上 Unit1/2 中的 3 个），其余按规格留空结构。
2. 音节估算为规则近似（元音组 + 修正），非常用词可能偏差；词库词已人工标注 `syllables` 的以标注为准。
3. "pencil box" 等双词短语按整体估算音节（当前估 3 音节 → 8 拍），未做分词处理。
4. TTS 具体男女声依赖浏览器内置语音列表，未做强制声源选择（用 pitch 区分领读/跟读）。
5. 背景图以 DataURL 内联进导出文件，超大图片会增大导出体积（未做压缩）。
6. MP4 导出为置灰按钮 + tooltip「规划中」，未实现（按规格）。

## 未完成项

- 无（规格内功能均实现；上述已知限制均为规格允许范围或数据补充类事项）

## 红线自查

- 未调用 wordbeat.cn 任何 API/代码/素材/品牌；代码全部原创
- 无会员/登录/注册/激活码/额度入口（全文检索仅「循环次数」匹配，属循环遍数）
- 未合并 main；未担任验证者
