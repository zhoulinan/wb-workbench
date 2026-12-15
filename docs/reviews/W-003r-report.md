# W-003r 完成报告（视觉重建：预渲染舞台 + 前景卡片）

## 状态

- **完成**（M1 素材线 / M2 卡片排版 / M3 工作台参数 / M4 验收截图与并排图）
- **2026-12-12 owner 二轮修正完成**：重渲明亮舞台底板（两侧/顶部补光、座椅蓝紫提亮、侧墙左蓝右灰）、确认 Andika Bold、重拍指定定帧与并排图
- 代码提交：`3404d1a` + `78cbd7f`；报告提交 `bde2d92`；二轮修正提交号见 worker_done（分支未 push）
- 合并前置：本分支已按Orchestrator指示本地 `git merge zhoulinan/w003-p1`（`3e93c35`），p1 分支未改动、未 push。

## Worktree

- 路径：`C:\workspace\worktrees\wb-workbench\wb-workbench\w003r-visual`
- 分支：`zhoulinan/w003r-visual`（基于 main，无 upstream、未 push）
- 基线提交：main `38f20b2` + p1 `7746ab3`（本地 merge）
- 代码 HEAD：`78cbd7f`（一轮）+ 二轮修正提交（见 worker_done；含新底板、截图与文档）

## 修改文件

### 视觉核心
- `src/render/renderer.js`：**重写**。预渲染舞台底板 + fx 层；不透明近白波边卡片；四卡固定强调色（蓝/红/近黑/琥珀）；当前卡描边光晕增强、非当前卡满亮度（无整卡压暗）；取消「领读/跟读」标签；中文提示移到舞台上方；顶部 90% 宽深色胶囊词条；左下进度、右下播放/停止/设置；170ms 缩放淡入；倒计时/结束页保留；Andika 自适应字号（32px 下限）+ 长词横向压缩。
- `src/render/geometry.js`：`MEANING_LAYOUT.fontPx = 0.062H`（owner 修正 5–6%）；几何常量/`fitWordFont`/波边点集保持不变；重命名内部 `gridRowsCols`→`cardGridRowsCols`、`clamp`→`clampNum`，避免导出内联时与 `layout.js` / `theme-params.js` 重名。
- `src/themes.js`：明亮舞台/霓虹夜/星空单色改为 `stage` 主题（波边、stage 背景、线宽 6）；`ink-mono` 替换为 `starry-mono`；保留另外 3 套程序化主题。
- `src/stage-assets.js`（新增）：三套主题底板/fx 的 URL 加载与导出用 data URL 转换。
- `src/assets/stage/`：三套主题 ×（底板 + fx）共 6 张 WebP，均 ≤400KB。

### 工作台与导出
- `src/main.js`：舞台图加载与缩略图重绘；背景类型「舞台/星空/网格/渐变」；线宽滑杆 4–16；语音回退提示；导出时按当前主题内联舞台底板/fx；新增 `window.__wbDebug` 截图钩子（仅工具使用，不进导出）。
- `src/theme-params.js`：`BACKGROUND_TYPES` 增加 `stage`；`lineWidth` 收敛为 4–16。
- `src/export/assemble.js` / `src/export/exporter.js`：导出数据支持 `stageAssets` data URI；运行时加载舞台图；内联 `geometry.js`。
- `index.html`：内联 SVG favicon（消除 404 控制台错误）。
- `src/style.css`：语音提示行样式。
- `package.json`：`playwright` / `three` / `vite` devDependencies；`test`、`shoot`、`stage:render`、`stage:sample` 脚本。

### 工具与测试
- `tools/shoot.mjs`（新增）：Vite dev server + Playwright，8 张 1920×1080 定帧 + 主题/参数附加帧 + 并排对照 + 离线导出验证；Console 零 Error。
- `tools/stage-render/scene.mjs`：三套主题打光/调色/道具（奖牌、导演椅、夹板、讲台、摄影机、灯架）、fx 层；修复 EffectComposer 缓存导致三主题同图的问题。
- `tests/geometry.test.js`：中文 5–6%、重命名后的几何函数。
- `tests/renderer.test.js`：无格位标签、四卡同词、中文在卡上方、进度/词条、舞台分层、结束页。
- `tests/theme-params.test.js`：线宽 4–16、`starry-mono`、默认背景 `stage`、内联 geometry/layout 源。
- `docs/reviews/W-003-assets-manifest.md`：12 个 CC0 模型、6 张背景板最终体积/SHA-256、渲染参数。

## 验证命令

```bash
npm test                # 聚合 11 个测试文件
node tools/check.js
npm run build
node tools/shoot.mjs    # 8 张定帧 + 2 张并排 + 离线导出
```

## 验证结果

- `npm test`：**801 passed, 0 failed**（p1 功能层 749 + 新增/更新 52）。
  - beat 237 / bgm 96 / export 31 / geometry 44 / importer 49 / layout 66 / player 76 / renderer 21 / theme-defaults 19 / theme-params 104 / timeline 58。
- `node tools/check.js`：`check wb-workbench: OK`，退出码 0。
- `npm run build`：成功，退出码 0（仅有 chunk >500KB 的提示）。
- `node tools/shoot.mjs`：8 张必需定帧 + 4 张附加帧（离线导出/霓虹/星空/自定义参数）+ 2 张并排图；**Console / pageerror / 网络错误均为 0**。
- 离线导出：`file://` 打开导出 HTML，舞台背景、卡片、词条、控制按钮正常，无外部请求。
- 导出特效浓度端到端：同一课件分别导出 `effects=0` 与 `effects=100`，`file://` 打开均零 pageerror；两帧像素平均差 0.39、最大差 501（fx 层按浓度叠加，0 时无光束/纸屑）。

### 量值实测（1920×1080，`02-fullscreen-idle.png` / `07-double.png` / `08-single.png` 像素测量）

| 项 | 目标 | 实测 | 结论 |
|---|---|---|---|
| 卡片左边距 | 5%±2 | 5.4% | 达标 |
| 卡片右边距 | 4%±2 | 4.8% | 达标 |
| 卡片上边距 | 19%±2 | 18.5% | 达标 |
| 卡片下边距 | 5%±2 | 5.0% | 达标 |
| 卡片填充 | #FAFAFA–#FFFFFF 不透明 | RGB 253/253/253，alpha 255 | 达标 |
| 非当前卡亮度 | 下降 ≤5% | 同为 253（无压暗） | 达标 |
| 四宫格单词墨迹 | 22–25% | 24.4% | 达标 |
| 双排单词墨迹 | 按宽度自适应 | 23.5% | 达标 |
| 单格单词墨迹 | 30–34% | 31.9% | 达标 |
| 中文提示墨迹 | owner 修正 5–6% | 5.9%（含描边/抗锯齿） | 达标 |
| 顶部词条宽度 | 90% | `PILL_BAND.w = 0.9W` | 达标 |
| 卡内标签 | 禁止 | 无「领读/跟读」 | 达标 |
| 背景板体积 | ≤400KB/张 | 最大 174KB | 达标 |

## owner 二轮修正（2026-12-12）

只改明亮舞台底板与截图证据，不改卡片/节奏/参数逻辑；霓虹夜、星空两套未重渲。

### 改动

- `tools/stage-render/scene.mjs`：明亮舞台主题抬高顶部/底部/中央辉光，座椅改用更亮的蓝紫（`#9b93ff`，seatBright 1.22、自发光 0.22）；新增左右侧墙聚光（左蓝紫、右冷白）与侧席点光，侧墙叠加左蓝右灰的面光 wash（半径 0.46W）；暗角强度降为原来 0.5 倍，保留中央舞台聚光。
- `src/assets/stage/stage-bright.webp` / `stage-bright-fx.webp`：重渲，176,062 B / 178,232 B；`stage-neon*`、`stage-starry*` 哈希未变。
- 单词字重：Andika Bold 文件存在且浏览器内 700 face 为 loaded，`document.fonts.check('700 100px Andika') === true`；`renderer.js` 的单词/词条本就使用 700，本轮未使用合成假粗体。

### 侧墙取样（1920×1080，`02-fullscreen-idle.png` 与底板同坐标）

| 取样点 | 参考 | 本轮实测 | 偏差 | 结论 |
|---|---|---|---|---|
| 左 x=4%, y=50% | `#25458C` | `#264890` | R+1 / G+3 / B+4（≤3%） | 达标（±20%内） |
| 右 x=96%, y=50% | `#848394` | `#7F8195` | R-5 / G-2 / B+1（≤4%） | 达标（±20%内） |
| 中央顶部 | `#1A2744` | 维持中央舞台聚光，未被侧光洗白 | — | 保持接近 |

### 本轮验证

- `npm test`：**801 passed, 0 failed**。
- `node tools/check.js`：`check wb-workbench: OK`。
- `npm run build`：成功（仅 chunk >500KB 提示）。
- `node tools/shoot.mjs`：重拍 02/04/05/06/07/08/10/11 与两张并排图；01/03/09 因明亮舞台更新同步刷新；10/11 与上版字节一致（未改霓虹/星空）；Console/pageerror/网络错误均为 0。Chromium 仍回退系统 Chrome 158。

## 证据

- 8 张定帧：`docs/reviews/shots/01-workbench.png` … `08-single.png`
  - 01 工作台 / 02 全屏待机 / 03 倒计时 / 04 领读 / 05 跟读 / 06 结束 / 07 双排 / 08 单格
  - 二轮修正后 02/04/05/06/07/08 已重拍，均使用新明亮舞台底板
- 明亮舞台底板：`src/assets/stage/stage-bright.webp`（+ 光效层 `stage-bright-fx.webp`）
- 附加：`09-export-offline.png`（离线导出）、`10-theme-neon.png`、`11-theme-starry.png`、`12-params-custom.png`（胶囊+点线+14px+网格+特效 100）
- 并排对照（逐区块标注）：
  - `docs/reviews/shots/compare-reference-workbench-vs-current.png`
  - `docs/reviews/shots/compare-reference-demo-vs-current.png`
- 素材清单：`docs/reviews/W-003-assets-manifest.md`
- 样张门禁：`docs/reviews/W-003r-sample-frame.png`（owner 已通过，随后按三点修正）

## 风险与未完成项

1. **规格量与 owner 修正冲突**：`W-003r-visual-rebuild.md` 仍写中文 8–10%、线宽默认 10px；本轮按 owner 最新明确指示执行 **中文 5–6%**、**默认线宽 6px（可调 4–16）**。规格表未改（非本轮授权文档），验证时请以 owner 口头修正为准。
2. **播放画面参考帧缺失**：仓库内 `W-003-P2-verify-reference-demo.png` 是原站空状态（0/0）。并排图改用 `W-003-P2-verify-reference-workbench.png` 的预览区（原站标题页）对照舞台/词条/控件；卡片区对照依据 `W-003-reference-teardown.md` 的实测表，而非同状态参考图。
3. **Playwright Chromium**：`playwright` 已安装；bundled Chromium 两次安装（10 分钟窗口）均超时，已停止后台任务并清理 `ms-playwright/__dirlock`，当前无本地浏览器。`tools/shoot.mjs` 自动回退系统 Chrome 158（`channel:'chrome'`）。如需完全离线 CI，建议后续单独完成 Chromium 安装。
4. **截图状态为确定性合成帧**：无头 Chrome 无 TTS 声音，`03–08` 通过 `window.__wbDebug.snapshot()` 注入与 Player 相同的 frame 字段；播放时序/倒计时/拍数逻辑未改，仍由 p1 的 76 条 player 测试覆盖。
5. **六个主题保留**：3 套舞台主题 + 3 套程序化主题（海浪/霓虹网格/点阵），以兼容既有主题测试与导出；`ink-mono` 已更名为 `starry-mono`（旧导出文件若存旧 id 会回落到首主题）。
6. **导出体积**：当前舞台主题导出约 825KB（含两张背景板 data URI + 字体 + 运行时），单文件离线可用；非舞台背景不再内联舞台图。
7. **构建提示**：主 JS chunk ≈2.0MB（Vite 报告 >500KB 提示），非阻断。

## 下一位 Agent 需要注意

- 本分支 **未 push**、未合并；请Orchestrator/codex 在本 worktree 复核后再决定合并。
- 验证重点：`docs/reviews/shots/` 8 张定帧与 2 张并排图；`npm test` 801 条；`node tools/shoot.mjs` 零 Console 错误；导出 HTML 用 `file://` 打开。
- 若需改回规格表原值（中文 8–10%、线宽默认 10），只需调整 `src/render/geometry.js` 的 `MEANING_LAYOUT.fontPx` 与 `src/themes.js` 的 `params.lineWidth`，并同步 `tests/geometry.test.js`。
- `window.__wbDebug` 仅存在于工作台入口，不进入导出 HTML。
