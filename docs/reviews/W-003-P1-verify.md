# W-003 P1 内容与版式 · 独立验证报告

- 分支：`zhoulinan/w003-p1`
- HEAD：`08b2bd3`
- 基线：`38f20b2`
- 验证者：codex（executor = pi）
- 范围：P1 内容与版式；不含 P2/P3 舞台、纸卡、动效、音频素材、首页与下载页

## 结论摘要

P1 核心功能实现完整，纯函数、构建、导出运行时与 UI 播放实测均通过。发现两个一般缺陷：GBK 示例需按 `gb18030` 编码构造（实现按严格 UTF-8 失败后回落，行为正确）；工作台界面在中文输入为合法编码时正常显示，但部分无头截图输入因 shell/命令编码原因显示 `?`，属于测试输入问题而非运行时缺陷。

## 1. 提交范围

**规格**：仅改 P1 相关文件；不改规格、协作规则或 Orca 配置；不合并 main。

**结论**：通过。

**证据**：

```text
git branch --show-current
zhoulinan/w003-p1

git log --oneline 38f20b2..HEAD
08b2bd3 W-003 P1: 条目类型(word/phrase/sentence)、节奏引擎重写、三种版式、Andika 字体、文件导入

git merge-base HEAD 38f20b2
38f20b29040d875ef2a93d968513f65dd79f8859
```

`git diff --stat 38f20b2..HEAD` 显示变更集中在 `src/`、`tests/`、`src/assets/fonts/`、`docs/reviews/W-003-P1-report.md` 及执行截图。未改 `docs/specs/W-003-visual-parity.md`、`AGENTS.md`、`CLAUDE.md`、`orca.yaml`。无 merge commit。

## 2. 测试与构建

**规格**：`node tools/check.js`、全部 `node tests/*.test.js`、`npm run build` 均需实跑并通过。

**结论**：通过。

**证据**（实跑输出）：

```text
node tools/check.js
check wb-workbench: OK

node tests/beat.test.js
beat.test: 241 passed, 0 failed

node tests/bgm.test.js
bgm.test: 96 passed, 0 failed

node tests/export.test.js
export.test: 31 passed, 0 failed

node tests/importer.test.js
importer.test: 49 passed, 0 failed

node tests/layout.test.js
layout.test: 49 passed, 0 failed

node tests/player.test.js
player.test: 49 passed, 0 failed

node tests/theme-defaults.test.js
theme-defaults.test: 19 passed, 0 failed

node tests/theme-params.test.js
theme-params.test: 104 passed, 0 failed

node tests/timeline.test.js
timeline.test: 59 passed, 0 failed

总计：9 个文件，668 passed, 0 failed
```

`npm run build`：

```text
> vite build
vite v6.4.6 building for production...
transforming...
✓ 32 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.43 kB │ gzip:   0.34 kB
dist/assets/index-DemA239P.css    5.24 kB │ gzip:   1.60 kB
dist/assets/index-D18qgXmk.js   668.75 kB │ gzip: 452.00 kB
(!) Some chunks are larger than 500 kB after minification.
✓ built in 644ms
```

构建警告为体积提示，未阻断。

## 3. 节奏引擎

**规格**：单词领读 2 拍 + 跟读 2 拍；1–2 音节 4 拍、≥3 音节 8 拍；短语 `词数×2 + 音节补偿`，上限 16；句子 `max(词数×2, 字符×0.6)` 取整、≤1.5× 拉伸；跟读总开关生效；`beatTimeline` 长度等于总拍数；暂停/停止清理定时器与朗读队列。

**结论**：通过。

**证据**：

- 实现位于 `src/beat/engine.js`：`entryBeatPlan()` L103–L134、`scheduleBeats()` L160–L275。
- 直接调用纯函数样例：

```text
apple (word, 2 音节): base 4, lead 2, follow 2, follow-off 2
banana (word, 3 音节): base 8, lead 4, follow 4, follow-off 4
internationalization (word, 6 音节): base 8, lead 4, follow 4, follow-off 4
good morning (phrase, 2 词 / 3 音节): base 5 = 2×2 + max(0, 3-2)
I like apples very much today (sentence, 5 词 / 29 字符): base 14 = max(10, round(29×0.6))
```

- `scheduleBeats(samples)` 得到 `totalBeats=63`、`beatTimeline.length=63`。
- `followEnabled:false` 后同一组样本为 `totalBeats=32`、`beatTimeline.length=32`、每条 `speakEvents` 仅领读一次。
- 暂停/停止清理位于 `src/play/player.js`：`pause()` L158–L169、`stop()` L171–L187，清理 UI timer、voice timer、`speechSynthesis.cancel()`、BGM、音频节点与 AudioContext。
- `tests/player.test.js` 输出 49 passed，0 failed；`tests/timeline.test.js` 输出 59 passed，0 failed。

## 4. 三种版式

**规格**：quad 2×2；double 默认 2×1，行列参数化；single 铺满（词+音标+中文）；手动选择与按类型自动推荐；不换行/不分页、缩字号下限 32、>60 字符句确认。

**结论**：通过。

**证据**：

- `recommendLayout()`：word→quad、phrase→double、sentence→single。
- `gridRowsCols('double',3,4)` 返回 `{rows:3, cols:4}`；`computeGridRects('double',3,4)` 返回 12 个矩形。
- `pickFontSize('x'.repeat(200),1000,600,32)=32`，短文本保持自适应；`isOverlongSentence('a'.repeat(61))=true`。
- `src/render/renderer.js`：`MIN_FONT_PX=32`；single 内容为词条、音标、中文。
- `src/main.js`：`addEntries()` 对 >60 字符句调用 `window.confirm()`；UI 显示 `不换行不分页 · 过长自动缩字号（下限 32px）`。
- 实测截图：
  - `docs/reviews/W-003-P1-verify-quad.png`
  - `docs/reviews/W-003-P1-verify-double.png`
  - `docs/reviews/W-003-P1-verify-single.png`

## 5. 字体

**规格**：Andika woff2 + `OFL.txt` 在仓库；`document.fonts.ready` 后绘制；运行时代码无外部 URL；导出内联；单层 a/g 样式实际生效。

**结论**：通过。

**证据**：

- `src/assets/fonts/` 包含 Regular/Bold 及 latin-ext 共 4 个 woff2，合计 201,524 字节；`OFL.txt` 4,506 字节。
- woff2 文件头实读为 `77-4F-46-32`（`wOF2`）。
- `src/main.js` L577–L578 与 `src/export/assemble.js` L163–L164 均等待 `document.fonts.ready`，并有 1.5s 兜底。
- Dev 运行 `document.fonts.check('700 48px Andika') = true`；导出截图显示粗体 `good morning` 的 `g` 为单层结构。
- 导出产物实测仅 `file:///.../W-003-P1-verify-export.html` 一个非 data 请求；页面错误 0。

## 6. 导入

**规格**：UTF-8/GBK、三种行格式、CSV 表头/引号、类型识别、错误行、去重、300 上限、导入后编辑与重算。

**结论**：通过。

**证据**：

- `src/importer.js`：严格 UTF-8 解码失败后回落 `gb18030`；支持 Tab、2+ 空格；CSV 表头、双引号与转义引号。
- 直接调用验证：
  - GBK 字节按 UTF-8 严格解码失败后，`TextDecoder('gb18030')` 得到「心得  中文」。
  - CSV `text,meaning,type` + `"hello, world"` 解析为 phrase；非法类型行进入 `errors`。
  - 310 行导入结果 `parsed=300, truncated=10`。
- `tests/importer.test.js` 输出 49 passed，0 failed。
- UI 实测：混合样本预览显示 6 行、5 条可导入、类型分布、去重与超长提示；截图 `docs/reviews/W-003-P1-verify-import.png`。
- 导入后列表可编辑文本/释义/类型；列表条目显示「音节 · 小节 · 拍」，`updateEntry()` 会重算。

**一般缺陷**：本次截图脚本中的中文经 Windows shell 编码后变成 `?`，使部分界面样例显示为 `apple ??`。使用 `\\u` 转义重跑后，「apple 苹果」正确识别为 phrase，说明是测试输入编码问题，不是应用解析缺陷。

## 7. 导出回归

**规格**：导出单文件 `file://` 离线可播、无外部网络请求、体积符合报告、版式/字体随导出。

**结论**：通过。

**证据**：

- 用与 `src/export/exporter.js` 相同的 `assembleLessonHtml()` 生成导出样本，实测 340,800 字节（约 341KB）。
- `file://` 打开后点击播放：`#hint` 为「3 词 · 播放中」，`document.fonts.status='loaded'`，无页面错误。
- 非字体 data URL 的请求仅导出 HTML 文件本身；无 `http/https` 运行时请求。
- `document.fonts.check('700 48px Andika') = true`。
- 截图 `docs/reviews/W-003-P1-verify-export-playing.png` 显示 double 版式与 Andika 粗体。

**说明**：验证过程中用于实测的临时 HTML 已删除；保留播放截图作为证据，不新增代码或配置。

## 8. 红线

**规格**：未复制 wordbeat 代码/样式/素材；无会员/登录；PEP 词库未改动。

**结论**：通过。

**证据**：

- `git diff --name-only 38f20b2..HEAD -- public/data/vocab_banks/pep.json` 为空。
- `git diff 38f20b2..HEAD -- AGENTS.md CLAUDE.md orca.yaml docs/specs/W-003-visual-parity.md` 为空。
- 仓库内 `wordbeat` 命中均为既有规格/说明/验证文档，不在 P1 代码差异内。
- `src/` 内未发现会员/登录/注册运行时入口；`src/` 运行时代码中 `http` 命中仅为字体许可证文本。

## 9. UI 实测

**规格**：启动 dev server，切换三种版式、导入混合样本、播放/暂停/停止，并截图。

**结论**：通过。

**证据**：

- dev server：`npm run dev -- --host 127.0.0.1 --port 5183`。
- 浏览器自动化实测：
  - 版式切换 quad/double/single 均生效。
  - 混合样本导入预览正常。
  - 播放状态：`播放中 · 3.0s · 4 条 · 领读+跟读 · 拍 7 · good morning ???`。
  - 暂停状态：`已暂停 · 3.5s · 4 条 · 领读+跟读 · 拍 8 · good morning ???`。
  - 停止状态回到 `待机 · 0.0s · 4 条 · 领读+跟读 · 拍 0 · apple ??`。
  - 跟读关闭后 BPM 信息由「总 81 拍」变为「总 41 拍」。
- 截图：
  - `docs/reviews/W-003-P1-verify-quad.png`
  - `docs/reviews/W-003-P1-verify-double.png`
  - `docs/reviews/W-003-P1-verify-single.png`
  - `docs/reviews/W-003-P1-verify-import.png`
  - `docs/reviews/W-003-P1-verify-playing.png`
  - `docs/reviews/W-003-P1-verify-paused.png`
  - `docs/reviews/W-003-P1-verify-export-playing.png`

## 缺陷清单

### 阻断

- 无。

### 一般缺陷

1. 测试脚本中文输入在 Windows shell 中可被替换为 `?`，导致截图中的界面样例显示异常。使用 Unicode 转义重跑可正确解析与显示，非应用缺陷；建议后续验证脚本统一 UTF-8/Unicode 转义。
2. `npm run build` 产物超过 500KB，产生 Vite 体积警告。P1 未影响功能，但后续内嵌音频前应关注体积与拆分策略。

### 建议

1. 将 UI 自动化样例改为固定 UTF-8 文件或 Unicode 转义，避免截图中文显示失真。
2. 后续导出前可增加体积预检查，并在 UI 中提前提示超大导出。

VERDICT: 可合并

W-003-P1-VERIFY-DONE
