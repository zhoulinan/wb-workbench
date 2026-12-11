# W-003 P1.5+P2 独立验证报告

- 验证对象：分支 `zhoulinan/w003-p1`，HEAD `6131ab8`，基线 `08b2bd3`
- 验证者：codex（executor = pi）
- 范围：P1.5 owner 反馈修复 + P2 视觉；首页/下载页与内置音频属于 P3/P2.5，不作为本轮阻断项

## 1. 提交范围

**规格**：`08b2bd3..HEAD` 仅一个 P1.5+P2 提交；不得改保护文件、`pep.json`、`package.json`、锁文件或配置；不得合并 main。
**结论**：通过。
**证据**：

```text
git rev-list --count 08b2bd3..HEAD  → 1
git log --oneline 08b2bd3..HEAD
6131ab8 W-003 P1.5+P2: 音频驱动时钟/开关语义/两行条目/全屏设置 + 舞台场景/纸卡/倒计时/结束页/词带/外壳
git branch --show-current → zhoulinan/w003-p1
```

`git diff --name-status 08b2bd3..HEAD` 为 31 个文件：代码/测试/报告/截图；无 merge commit。`docs/specs/W-003-visual-parity.md`、`AGENTS.md`、`CLAUDE.md`、`orca.yaml`、`public/data/vocab_banks/人教版PEP（小学）/pep.json`、`package.json`、`package-lock.json`、`vite.config.js` 的 diff 均为空。

## 2. 七项 owner 反馈修复

### 2.1 两行式条目与长文本

**规格**：左侧列表两行；单词/短语/句子全文可见。
**结论**：通过。
**证据**：`src/main.js:365`–`src/main.js:386` 使用 `.w-text` 第一行和 `.w-meta` 第二行；`src/style.css:99`–`src/style.css:104` 给 `.w-main` 纵向布局、`.w-text` 100% 宽。浏览器注入 `internationalization` 后，列表、状态栏、双排与单格画布均完整显示该词：`docs/reviews/W-003-P2-verify-long-entry.png`、`docs/reviews/W-003-P2-verify-double-idle.png`、`docs/reviews/W-003-P2-verify-single-idle.png`。

### 2.2 待机、单格、双排显示

**规格**：待机取第一条；播放中各格显示当前条目；单格显示词条+音标+中文；双排两格都有词。
**结论**：通过。
**证据**：`src/render/layout.js:89`–`src/render/layout.js:96` 的 `resolveDisplayEntry()` 在 `currentIndex=-1` 时取 `previewIndex`；`src/render/renderer.js:498`–`src/render/renderer.js:501` 对每一格调用 `drawEntryInCard()`；`src/render/renderer.js:547`–`src/render/renderer.js:585` 在 single 版式追加音标与中文。`tests/layout.test.js:88`–`tests/layout.test.js:117` 覆盖待机第一条、当前条目、点亮集合与配色。截图：`docs/reviews/W-003-P2-verify-idle.png`、`docs/reviews/W-003-P2-verify-double-idle.png`、`docs/reviews/W-003-P2-verify-single-idle.png`。

### 2.3 音频驱动时钟

**规格**：注入假 utterance；`onstart` 前无画面推进，`onend` 才进下一场；超长 ≤1.5× 拉伸；绝不抢先进下一词。
**结论**：通过。
**证据**：`src/play/player.js:134`–`src/play/player.js:145` 在阶段开始时创建 utterance；`src/play/player.js:147`–`src/play/player.js:196` 只在 `onstart`（或静默兜底）后调用 `_beginAudioBeats()`；`src/play/player.js:198`–`src/play/player.js:204` 由 `onend` 释放阶段；`src/play/player.js:237`–`src/play/player.js:252` 在音频未结束时最多拉伸 `ceil(originalBeats*0.5)`（总计 ≤1.5×），之后等待 `onend`/5s 兜底，不提前 `_advance()`。`tests/player.test.js:89`–`tests/player.test.js:177` 用注入 utterance 逐帧验证上述四条。实跑 `node tests/player.test.js` → `61 passed, 0 failed`。

### 2.4 跟读开关只静音

**规格**：开关前后帧序列与拍数一致；取消领读自动取消跟读。
**结论**：通过。
**证据**：`src/beat/engine.js:101`–`src/beat/engine.js:131` 的 `entryBeatPlan()` 不再接收 `followEnabled`，拍数结构固定；`src/play/player.js:150`–`src/play/player.js:156` 只在静默时跳过发声，`src/play/player.js:258`–`src/play/player.js:268` 仍推进 follow 画面场。`tests/player.test.js:181`–`tests/player.test.js:233` 对比全开/关跟读的 beat 数、`currentIndex:phase:syllableIndex` 帧序列完全一致，声音从 4 次降到 2 次。`src/main.js:773`–`src/main.js:777` 在 `setLead(false)` 时同步取消 `followEnabled`，并禁用跟读勾选框。浏览器全屏控件测试中点击取消领读后，领读/跟读两个勾选框均为 unchecked：`docs/reviews/W-003-P2-verify-settings-applied.png`。

### 2.5 全屏齿轮实时设置

**规格**：全屏内齿轮面板的音乐强度/速度/领读/跟读/静音实时生效，并与右栏同步。
**结论**：通过。
**证据**：`src/main.js:116`–`src/main.js:132` 定义面板；`src/style.css:157` 仅全屏显示 `#fsSettings`；`src/main.js:724`–`src/main.js:755` 五个控件调用 `player.setBgmVolume/setBpm/setLeadEnabled/setFollowEnabled/setMuted`；`src/play/player.js:339`–`src/play/player.js:373` 为实时 setter。浏览器逐项操作后右栏同步为 BGM 25%、140 BPM、静音勾选、领读/跟读联动取消：`docs/reviews/W-003-P2-verify-fullscreen-settings.png`、`docs/reviews/W-003-P2-verify-settings-applied.png`。无头 Chrome 不授予真实 Fullscreen API，因此截图用内联样式打开同一面板来验证控件；`:fullscreen` 门控由 CSS 规则静态确认。

### 2.6 新增测试真实存在并通过

**规格**：报告声称新增测试必须存在且通过。
**结论**：通过。
**证据**：新增小节位于 `tests/player.test.js:89`（`[countdown + audio-driven clock]`）、`tests/player.test.js:149`（`[audio longer than beats: stretch <= 1.5x]`）、`tests/player.test.js:181`（`[follow toggle semantics]`）、`tests/player.test.js:235`（`[lead toggle semantics]`）、`tests/player.test.js:254`（`[live toggle mid-play]`）与 `tests/layout.test.js:88`（`[idle preview + lit cells]`）。九组测试实跑均 0 failed，总计 721 passed（见第 3 节）。

## 3. 测试、构建与断言总数

**规格**：`node tools/check.js`、全部 `node tests/*.test.js`、`npm run build` 实跑通过，核对 721 断言。
**结论**：通过。
**证据（实跑）**：

```text
node tools/check.js → check wb-workbench: OK（exit 0）

node tests/beat.test.js           → 237 passed, 0 failed
node tests/bgm.test.js            →  96 passed, 0 failed
node tests/export.test.js         →  31 passed, 0 failed
node tests/importer.test.js       →  49 passed, 0 failed
node tests/layout.test.js         →  66 passed, 0 failed
node tests/player.test.js         →  61 passed, 0 failed
node tests/theme-defaults.test.js →  19 passed, 0 failed
node tests/theme-params.test.js   → 104 passed, 0 failed
node tests/timeline.test.js       →  58 passed, 0 failed
合计：9 个文件，721 passed, 0 failed

node node_modules/npm/bin/npm-cli.js run build → exit 0
vite v6.4.6，32 modules transformed，✓ built in 743ms
```

构建产物：`dist/assets/index-*.js` 703.91 kB、`index-*.css` 6.72 kB，触发 Vite >500 kB 提示但不阻断。该体积是开发构建产物，不等于导出的单文件课件体积。

## 4. 视觉与并排对照

### 4.1 舞台场景

**规格**：拱门、灯束、侧塔、地台、彩纸、粒子、暗角成立。
**结论**：通过。
**证据**：`src/render/renderer.js:146`–`src/render/renderer.js:169` 依次绘制底色/聚光/拱门/灯束/侧塔/记分板/地台/粒子/彩纸；`src/render/renderer.js:139` 最后绘制暗角。待机、倒计时、播放与导出截图中这些元素均可见：`docs/reviews/W-003-P2-verify-idle.png`、`docs/reviews/W-003-P2-verify-countdown.png`、`docs/reviews/W-003-P2-verify-export-playing.png`。参考站工作台同状态截图为 `docs/reviews/W-003-P2-verify-reference-workbench.png`（只读截图，未复制其资源或代码）。

### 4.2 纸卡、字体、描边与投影可读性

**规格**：暖白纸面、波浪边、虚线描边、辉光呼吸、浅卡深字；活动格高亮；Andika 单层 a/g；标题渐变+描边。
**结论**：通过。
**证据**：`src/render/renderer.js:423`–`src/render/renderer.js:501` 绘制波浪纸面、颗粒、点亮虚线、活动格蓝色呼吸辉光，并让所有格渲染当前词；`src/render/renderer.js:547`–`src/render/renderer.js:585` 使用深色 `PAPER.ink`。`src/render/renderer.js:665`–`src/render/renderer.js:701` 给标题渐变、描边、阴影。浏览器 `document.fonts.check('700 48px Andika') = true`；导出截图中的 `internationalization` 可见单层 `a/g`：`docs/reviews/W-003-P2-verify-export-playing.png`。`tests/layout.test.js:119`–`tests/layout.test.js:138` 验证 4 条 `@font-face`、无外部 URL、字体族名与画布字体栈。

### 4.3 倒计时、顶部词带、出场动画

**规格**：3-2-1 大数字、顶部词带当前项高亮、条目出场缩放/淡入。
**结论**：通过。
**证据**：`src/render/renderer.js:590`–`src/render/renderer.js:615` 实现倒计时缩放/淡出/背板；`src/render/renderer.js:427`–`src/render/renderer.js:433` 为 220ms 出场动画；`src/render/renderer.js:703`–`src/render/renderer.js:743` 绘制顶部胶囊词带和当前高亮。截图：`docs/reviews/W-003-P2-verify-countdown.png`、`docs/reviews/W-003-P2-verify-idle.png`。

### 4.4 结束页（重点）

**规格**：结束后应只留舞台 + `Good!` + 彩纸；报告截图里 `Good!` 后仍有巨大 `apple` 与半透明卡，画面显脏，必须判断是否应隐藏词卡。
**结论**：**不通过（阻断）**。应当隐藏纸卡、词条、标题/词带或至少用完全不透明舞台遮罩覆盖；当前实现只叠 68% 暗幕，导致原词卡与文字仍明显透出。
**证据**：`src/render/renderer.js:120`–`src/render/renderer.js:136` 先无条件绘制 `drawCells()`、`drawTitle()`、`drawWordBand()`，再调用 `drawEndPage()`；`src/render/renderer.js:617`–`src/render/renderer.js:643` 的结束页遮罩仅为 `rgba(8,5,24,0.68*t)`，没有隐藏底层词卡。自然结束后的浏览器截图 `docs/reviews/W-003-P2-verify-end.png` 清楚显示四张半透明纸卡与 `internationalization` 残影；直接以模块 `renderFrame()` 注入 endPage 的 Canvas 截图 `docs/reviews/W-003-P2-verify-end-canvas.png` 同样复现。

### 4.5 参考站可比性限制

`https://wordbeat.cn/demo.html` 当前返回空舞台/0:0 或 404（取决于裸域/www 与路径形式），`https://www.wordbeat.cn/workbench` 可见工作台但登录/会员入口存在；本轮仅做只读截图，未登录、未调用其播放/API。由于参考站播放/结束页无法在只读条件下进入同状态，播放/结束/单格/双排只能按规格与结构判断，不能声称与参考站逐像素同状态。截图：`docs/reviews/W-003-P2-verify-reference-demo.png`、`docs/reviews/W-003-P2-verify-reference-workbench.png`。

## 5. 导出回归

**规格**：单文件 `file://` 离线可播、无外部 URL、体积约 361KB、版式/字体/视觉随导出。
**结论**：通过。
**证据**：浏览器点击“导出课件 HTML”得到 `.local/单词节拍闪读.html`，实测 360,956 字节（352.5 KiB，报告称 361KB 一致）。正则扫描 `src|href` 外链 0、`http(s)://` 字符串 0、4 个 `data:font/woff2;base64` 内联字体。用 `file://` 打开后 `document.fonts.status='loaded'`、`document.fonts.check('700 48px Andika')=true`；点击画布后提示变为“1 词 · 播放中”，舞台/双排纸卡/词带/字体与工作台一致：`docs/reviews/W-003-P2-verify-export-playing.png`。

## 6. 红线

**规格**：未复制原站代码/样式/素材；无会员/登录；PEP 未改。
**结论**：通过。
**证据**：

- `git diff 08b2bd3..HEAD -- AGENTS.md CLAUDE.md orca.yaml docs/specs/W-003-visual-parity.md public/data/vocab_banks/人教版PEP（小学）/pep.json` 为空。
- 代码差异中无 `wordbeat.cn`、外部 `/api/` 或会员/登录实现；`src/` 运行时代码中 `http` 仅出现在 `src/assets/fonts/OFL.txt` 的字体许可证 URL。
- 新增代码 diff 无 `api_key/secret/token/password` 命中。
- 仓库内 `wordbeat` 字样均为既有规格/报告文本；参考站截图仅作对照证据，未进入源码。

## 7. UI 实测截图清单

- 待机/长文本：`docs/reviews/W-003-P2-verify-idle.png`、`docs/reviews/W-003-P2-verify-long-entry.png`
- 倒计时/播放：`docs/reviews/W-003-P2-verify-countdown.png`、`docs/reviews/W-003-P2-verify-quad-playing.png`、`docs/reviews/W-003-P2-verify-double-playing.png`、`docs/reviews/W-003-P2-verify-single-playing.png`
- 结束页残影：`docs/reviews/W-003-P2-verify-end.png`、`docs/reviews/W-003-P2-verify-end-canvas.png`
- 全屏设置：`docs/reviews/W-003-P2-verify-fullscreen-settings.png`、`docs/reviews/W-003-P2-verify-settings-applied.png`
- 导出离线播放：`docs/reviews/W-003-P2-verify-export-playing.png`
- 参考站只读对照：`docs/reviews/W-003-P2-verify-reference-demo.png`、`docs/reviews/W-003-P2-verify-reference-workbench.png`

说明：参考站 `https://wordbeat.cn/demo.html` 当前打开为空白播放壳，工作台需要登录/会员，因此播放/结束/单格/双排没有可比的官方同状态图；本次以 spec 文字与已有结构证据对照，不把这些状态判为视觉不通过。

## 缺陷清单

### 阻断

1. **结束页显脏**：`src/render/renderer.js:120`–`src/render/renderer.js:136` 先画词卡再叠半透明结束幕，四张纸卡与巨大词条透出，违反 `Good!` 后只留舞台+彩纸的视觉要求。修复建议：`state.endPage` 时跳过 `drawCells()`/`drawTitle()`/`drawWordBand()`/`drawFooter()`，或绘制完全不透明舞台底后再画 `Good!`+彩纸；补充结束页截图回归。

### 一般

1. 构建产物 JS 703.91 kB，Vite 给出 chunk size 警告；本轮不阻断，但 P2.5 内置音频前应做体积预算和拆分。
2. 无头 Chrome 未能进入真实 Fullscreen API，全屏面板通过 CSS 规则 + 控件实测双重确认；建议在真机浏览器再点一次齿轮入口做最终人工确认。
3. 超长 utterance 超过 1.5× 拉伸上限后等待 `onend`（最多 5s）会出现节拍停顿；实现符合“不抢先”，但 P2.5 内置音频后宜预分配时长。

### 建议

1. 为结束页增加一条渲染断言或像素回归，防止词卡/词带再次透出。
2. 参考站 `https://wordbeat.cn/demo.html` 当前可直接读到空白播放壳；因涉外部服务状态，不建议把本轮无法同状态对比作为缺陷计入执行者。
3. 后续把 UI 自动化脚本改为 UTF-8 文件输入，避免 Windows shell 中文编码失真影响截图文案。

VERDICT: 需修复

## 修复复核（8e7d437）

复核对象：`6131ab8..HEAD` 的单提交 `8e7d437`。只复核上一轮唯一阻断项及回归，不重复全量评审。

### R1. 提交范围

**规格**：仅有 `8e7d437`；diff 只含结束态渲染、`tests/renderer.test.js`、报告/证据；保护文件与 `pep.json` 不变。
**结论**：通过。
**证据**：

```text
git rev-list --count 6131ab8..HEAD → 1
git log --oneline 6131ab8..HEAD
8e7d437 W-003 P2 修复轮: 结束态彻底隐藏词卡层与词条 + spy ctx 渲染测试 + verifier 证据入库
```

`git diff --name-status 6131ab8..HEAD` 包含 `src/render/renderer.js`、`tests/renderer.test.js`、`docs/reviews/W-003-P2-report.md` 及报告/截图。`docs/specs/W-003-visual-parity.md`、`AGENTS.md`、`CLAUDE.md`、`orca.yaml`、`public/data/vocab_banks/人教版PEP（小学）/pep.json`、`package.json`、`package-lock.json`、`vite.config.js` 均无 diff。

### R2. 结束页修复

**规格**：`renderFrame` 在 `endPage` 时不再绘制 cells/word band；截图无词条/卡残影；`Good!`、提示、署名、舞台与彩纸保留。
**结论**：通过。
**证据**：`src/render/renderer.js:120`–`src/render/renderer.js:127` 现以 `if (!state.endPage)` 包住 `drawCells()`，并以 `state.showPills !== false && !state.endPage` 约束 `drawWordBand()`；标题、页脚、舞台场景和 `drawEndPage()` 仍保留。`docs/reviews/W-003-P2-fix-end.png` 实拍确认：画布内无纸卡、无 `apple`/词带残影，仅见舞台、`Good!`、读完提示与彩纸；底部署名仍在。

### R3. 导出运行时

**规格**：导出与工作台同一渲染路径，`file://` 结束页同样干净。
**结论**：通过。
**证据**：`src/export/assemble.js:149`–`src/export/assemble.js:152` 的 `renderFrameNow()` 仍调用同一个 `renderFrame()`；新导出文件中可直接读到修复后的 `if (!state.endPage) { drawCells(...) }` 与 `&& !state.endPage` 条件。重新导出得到 361,096 字节、0 个 `http(s)://`、4 个 `data:font/woff2;base64`，`file://` 加载后 `document.fonts.status='loaded'`、`document.fonts.check('700 48px Andika')=true`、点击画布进入播放。为复现结束态，对该导出副本注入测试用 `state.endPage`（不改动提交内源码），截图 `docs/reviews/W-003-P2-fix-export-end.png` 显示导出结束页同样没有词条、纸卡或词带残影，`Good!`、提示、署名、舞台与彩纸完整。

### R4. 测试与构建

**规格**：`node tools/check.js`、全部 `node tests/*.test.js`（10 文件 734 断言）、`npm run build` 实跑；新测试断言结束态不绘制词条/格位标签。
**结论**：通过。
**证据**：

```text
node tools/check.js → OK（exit 0）
beat 237 / bgm 96 / export 31 / importer 49 / layout 66 / player 61 /
renderer 13 / theme-defaults 19 / theme-params 104 / timeline 58
合计 10 文件，734 passed, 0 failed
npm run build → exit 0，vite 6.4.6，32 modules transformed，built in 709ms
```

`tests/renderer.test.js:52`–`tests/renderer.test.js:86` 使用 spy ctx 记录 `fillText`：结束态断言包含 `Good!`、再来一遍、署名、标题，且不含 `apple`、`good morning`、`苹果`、`领读`、`跟读`、`banana`；非结束态待机与播放态仍断言绘制词条和格位标签。

### R5. 回归抽查与上一轮七项修复

**规格**：待机/播放/倒计时/单格/双排未受影响，七项 owner 修复仍成立。
**结论**：通过。
**证据**：新测试的非结束态对照断言待机预览、播放当前词、领读/跟读格位标签和词带仍绘制；`tests/player.test.js` 的音频驱动时钟、跟读开关语义、领读联动、实时切换仍为 61 passed；`tests/layout.test.js` 的待机第一条/点亮集合/字体仍为 66 passed。因本轮 diff 仅改 `renderFrame()` 的结束态分支，非结束态路径未改动；上一轮截图 `docs/reviews/W-003-P2-verify-idle.png`、`...-countdown.png`、`...-double-idle.png`、`...-single-idle.png` 作为未回归证据保留。

### R6. 红线

**规格**：未复制原站素材、无会员/登录、PEP 未改、未合并/push。
**结论**：通过。
**证据**：`git diff 6131ab8..HEAD` 的代码部分无 `wordbeat.cn`、外部 `/api/`、会员/登录/注册路径；保护文件与 `pep.json` diff 为空；当前分支仍为 `zhoulinan/w003-p1`，HEAD 为 `8e7d437`，未合并 main；本轮未执行 push。

VERDICT: 可合并
W-003-P2-REVERIFY-DONE

## 修复轮 2 复核（7746ab3）

复核对象：`8e7d437..HEAD` 的单提交 `7746ab3`。只复核 3-2-1 倒计时“整段播放一次”及回归，不重复全量评审。

### R2-1. 提交范围

**规格**：仅有 `7746ab3`；diff 只含 `src/play/player.js`、`src/main.js`、`tests/player.test.js`、报告与截图；保护文件和 `pep.json` 不变。
**结论**：通过。
**证据**：

```text
git rev-list --count 8e7d437..HEAD → 1
git log --oneline 8e7d437..HEAD
7746ab3 W-003 P2 修复轮2: 3-2-1 倒计时只在整段开始时一次（词间/循环/续播不倒计时）+ 测试与截图
```

`git diff --name-status 8e7d437..HEAD` 仅包含 `src/main.js`、`src/play/player.js`、`tests/player.test.js`、`docs/reviews/W-003-P2-report.md`、`docs/reviews/W-003-P2-verify.md` 与两张截图。`docs/specs/W-003-visual-parity.md`、`AGENTS.md`、`CLAUDE.md`、`orca.yaml`、`public/data/vocab_banks/人教版PEP（小学）/pep.json`、`package.json`、`package-lock.json`、`vite.config.js` diff 为空。

### R2-2. 倒计时语义

**规格**：N 词 1 遍倒计时恰好一次且属于第 1 词；第 2/3 词首帧直接领读；循环第 2 遍、暂停继续不再倒计时；停止后重新播放重新倒计时。
**结论**：通过。
**证据**：`src/play/player.js:119`–`src/play/player.js:132` 保留 `_startCountdown()` 作为唯一倒计时入口；`src/play/player.js:271`–`src/play/player.js:289` 的 `_advance()` 改为沿 `scheduleBeats()` 已按循环展开的扁平时间轴调用 `_beginEntry()`，直接进入 `lead`，不再调用 `_startCountdown()`。`src/play/player.js:423`–`src/play/player.js:428` 的 `resume()` 恢复当前 phase（lead/follow），不会重播倒计时；`stop()` 清空状态，`play()` 重新从 `_startCountdown(0,0)` 开始。`src/main.js:822`–`src/main.js:825` 的总拍数从 `totalBeats + entries.length * COUNTDOWN_BEATS` 改为 `totalBeats + COUNTDOWN_BEATS`。

`tests/player.test.js` 新增并实跑以下断言：

- `[countdown exactly once]`：3 词 1 遍的倒计时帧全部 `currentIndex === 0`，总数等于初始帧 + 3 拍；第 2、3 词首个可见帧都是 `phase='lead'`，且倒计时帧数不再增长。
- `[loop: no countdown on restart]`：第 2 遍从 flat index 2、`_loop=1` 直接领读，倒计时帧数不变。
- `[pause/resume: no re-countdown]`：暂停/继续后倒计时帧数不变，恢复到 `lead`。

`docs/reviews/W-003-P2-fix2-no-countdown.png`（380,664 字节）显示第 2 词 `banana` 刚开始、顶部词带高亮第 2 词、四格显示 `banana`、状态栏 `拍 13 · banana`，画布内无大数字 3/2/1 倒计时层。本轮另以 dev server + 12 词静默播放复核：开始状态显示倒计时 3，之后连续播放至第 12 词期间状态栏 0 次出现“倒计时”，总拍数显示 59（20 静态 + 3 倒计时一次，12 词×2 场的原计数结构）。

### R2-3. 测试与构建

**规格**：`node tools/check.js`、全部 `node tests/*.test.js`、`npm run build` 实跑。
**结论**：通过；断言总数据实为 749，任务描述中的 750 与执行报告明细不一致。
**证据（实跑）**：

```text
node tools/check.js → check wb-workbench: OK（exit 0）
beat 237 / bgm 96 / export 31 / importer 49 / layout 66 /
player 76 / renderer 13 / theme-defaults 19 / theme-params 104 / timeline 58
合计：10 文件，749 passed, 0 failed
npm run build → exit 0，vite 6.4.6，32 modules transformed，built in 732ms
```

执行报告 `docs/reviews/W-003-P2-report.md:195`–`204` 的逐文件明细同样合计 749；没有名为 750 的逐项输出。较修复轮 1 的 734 增加 15 条，均来自 `player.test.js`（61 → 76）。构建仅有 chunk >500 kB 非阻断提示。

### R2-4. 导出回归

**规格**：单文件 `file://` 播放同样只在开始倒计时一次；结束页仍干净。
**结论**：通过。
**证据**：重新导出得到 362,921 字节，0 个 `http(s)://`、4 个 `data:font/woff2;base64`。导出源码同时包含修复后的 `_beginEntry(nextIdx, Math.floor(nextIdx / wordsLen))` 与结束态 `if (!state.endPage)` / `&& !state.endPage` 条件。`file://` 加载后 `document.fonts.status='loaded'`、`document.fonts.check('700 48px Andika')=true`、点击画布后提示变为“12 词 · 播放中”。用测试副本注入 `state.endPage` 后截图 `docs/reviews/W-003-P2-fix2-export-end.png` 显示无词条/纸卡/词带残影，`Good!`、读完提示、署名、舞台与彩纸保留。

### R2-5. 原有修复与红线

**规格**：七项修复、721+ 基线、红线与保护文件未破坏。
**结论**：通过。
**证据**：测试总数 749 ≥ 721；`tests/player.test.js` 仍保留音频驱动时钟、跟读/领读开关语义、实时切换、暂停/停止清理断言，并适配新的连续播放语义；`tests/layout.test.js` 待机/字体断言、`tests/renderer.test.js` 结束页断言均通过。代码 diff 无 `wordbeat.cn`、外部 `/api/`、会员/登录/注册；保护文件与 `pep.json` 无变化；当前分支 `zhoulinan/w003-p1`，HEAD `7746ab3`，main 仍在 `38f20b2`，未合并、未 push。

VERDICT: 可合并
W-003-P2-REVERIFY2-DONE
