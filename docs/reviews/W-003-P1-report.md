# W-003 P1 内容与版式 · 执行报告

- 分支：`zhoulinan/w003-p1`（本 worktree 提交，未合并 main、未 push）
- 执行：executor = pi；验证：待 verifier（codex）复核
- 依据：`docs/specs/W-003-visual-parity.md`（owner 已批准）+ P1 任务规格
- 结论：**P1 范围全部完成，可交 verifier**

## 一、改了什么

### 1. 条目模型（`src/beat/engine.js`）
- 新增类型 `word | phrase | sentence`：`detectType()`（含 `.?!` 或 >4 词 → sentence；2–4 词 → phrase；1 词 → word）、`countWords()`。
- 音节估算：`effectiveEntrySyllables()`——单词沿用元音组规则；短语/句子 = 各词音节之和（自带 syllables 优先）。`entryUnits()`：单词按音节、短语/句子按词做点亮单元。
- 列表每条显示「音节 · 小节 · 拍」（`entryBeatPlan()` 输出 bars/beats）。

### 2. 节奏引擎重写（`src/beat/engine.js` + 调用方 + 测试）
- 单词：领读 2 拍（male）+ 跟读 2 拍（female）；1–2 音节 4 拍，≥3 音节 8 拍（两小节），长词领读/跟读各 4 拍。
- 短语：`拍数 = 词数 × 2 + max(0, 音节-2) 补偿`，上限 `PHRASE_BEAT_CAP = 16`；整条一次领读 + 一次跟读（`speakEvents`）。
- 句子：`max(词数×2, 非空字符数×0.6) 取整`，下限 4、上限 32；拍数 < 音节数时自动拉伸一次（`SENTENCE_STRETCH_MAX = 1.5`）。
- 跟读总开关：`scheduleBeats(items, { followEnabled })`，关闭时只保留领读半场，拍数相应减少（12 词样本 64 → 32 拍）。
- role 按场划分：每条目前半场 male、后半场 female（不再按绝对拍奇偶）；跟读阶段格位从头重新点亮（长词两轮点亮）。
- `beatTimeline` 长度恒等于总拍数（回归 W-001r）；`timeline` = 朗读单元事件（每单元领读+跟读各一次）；`entries[].speakEvents` 驱动 TTS 队列。
- 播放器（`src/play/player.js`）：逐拍节拍音（beatTimeline）、朗读队列改为「每条目领读一次 + 跟读一次」、`onFrame` 增加 `currentRole/entryCells/leadBeats/absoluteBeat/text`；暂停/停止清理逻辑沿用 W-001r 修复不变。
- 状态栏：`播放中 · 5.5s · 16 条 · 领读+跟读 · 拍 12 · banana`（`src/main.js statusText()`）。

### 3. 三种版式（`src/render/layout.js` 新增 + `src/render/renderer.js` 参数化）
- `quad` 2×2 固定；`double` rows×cols 参数化（默认 2×1，行 1–3、列 1–4，工作台行/列下拉可调）；`single` 1 格铺满，显示 词条 + 音标 + 中文。
- 手动选择（版式下拉：按类型推荐 / quad / double / single）+ 按类型自动推荐（word→quad，phrase→double，sentence→single），用户可覆盖。
- 网格矩形纯函数 `computeGridRects()`；画布 1920×1080 逻辑分辨率，CSS 等比缩放（沿用 aspect-ratio 自适应）。
- **不换行、不分页**：`pickFontSize()` 自适应缩字号，最小字号 `MIN_FONT_PX = 32`（1920 逻辑分辨率）。
- 超过 60 字符的句子（`SENTENCE_LENGTH_LIMIT`）在添加/导入时弹确认提示（建议确认或拆分），仍可导入并自动缩字号。
- 词带胶囊多行折叠（上限 3 行，超出显示 +N），支持 300 条。

### 4. Andika 字体（`src/assets/fonts/` + `src/fonts.js`）
- 内置 Andika Regular/Bold woff2（latin + latin-ext 子集，覆盖音标 IPA 扩展区，共 ~200KB），许可证 `src/assets/fonts/OFL.txt`（SIL OFL 1.1）。
- `buildFontFaceCss()` 生成 @font-face（unicode-range 区分 latin/latin-ext）；工作台经 vite `?url`（构建时 assetsInlineLimit 内联为 data URI），导出经 `?inline` 强制 data URI。
- `document.fonts.ready` 后再开始绘制（1.5s 兜底防黑屏）；工作台与导出产物一致。
- 导出单文件 341KB（含 5 条示例 + 4 个字体 data URI），`file://` 离线打开可播，**无任何外部 URL**（已用正则全量检查）。

### 5. 文件导入（`src/importer.js` 新增 + 工作台「导入文件」页签）
- `.txt` / `.csv`；`decodeImportBuffer()` UTF-8 严格解码，失败自动回落 GBK（gb18030）。
- 行格式：`英文` / `英文<Tab>中文` / `英文  中文`（2+ 空格）；CSV 可选列 `text,meaning,type`（支持表头自动识别、引号字段、转义引号）。
- 导入前预览：条数、类型分布、去重数、错误行（行号+原因，全部跳过）、超长句警告、超上限提示；上限 300 条（`IMPORT_MAX_ENTRIES`）；按小写文本去重（支持与已有词条跨来源去重）。
- 导入后逐条可改文本/释义/类型、上移/下移排序、删除；改动后重算音节与拍。

### 6. 导出（`src/export/assemble.js`、`exporter.js`）
- 数据模型：`words[]` 兼容旧 `word` 字段并映射为新 `text/type/phonetic/meaning/syllables`；`layout/gridRows/gridCols` 随导出内联。
- 导出运行时：字体 CSS 进 `<style>`（此前误入 module 造成语法错误的缺陷已修复并由测试覆盖）；等待 `document.fonts.ready`；播放时按条目类型解析 auto 版式。

### 明确未做（按 P2/P3 边界）
- 舞台场景、纸卡波浪边、辉光/粒子/彩纸、倒计时、结束页、内置词音频、BGM 素材、首页/下载页/路由。

## 二、测试输出原文

```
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

npm run build
vite v6.4.6 building for production...
✓ 28 modules transformed.
dist/index.html                 0.43 kB │ gzip:   0.34 kB
dist/assets/index-*.css         5.24 kB │ gzip:   1.60 kB
dist/assets/index-*.js        399.86 kB │ gzip: 248.52 kB
✓ built in 633ms
```

新增测试覆盖：类型识别、导入解析（编码/行格式/CSV/去重/上限/错误行）、短语/句子拍数（含补偿、上限、1.5× 拉伸）、三种版式布局（行列参数、矩形几何、字号自适应）、跟读开关（引擎拍数 + 播放器队列/时长）。原有测试随引擎行为更新（role 按场划分、朗读事件 ×2），全量绿。

## 三、截图（1280×720，docs/reviews/）

| 文件 | 内容 |
|---|---|
| `W-003-P1-workbench-quad.png` | 四宫格版式（按类型推荐→单词）+ 可编辑条目列表（音节·小节·拍）+ 状态栏 |
| `W-003-P1-workbench-double.png` | 双排格版式（2 行 × 1 列，行列参数下拉可见） |
| `W-003-P1-workbench-single.png` | 单格铺满版式（行/列参数隐藏） |
| `W-003-P1-workbench-playing.png` | 播放中：banana 点亮 3 格 + 跟读轮点亮、状态栏 `播放中 · 5.5s · 16 条 · 领读+跟读 · 拍 12 · banana` |
| `W-003-P1-import-preview.png` | 导入预览：13 行→可导入 8 条、类型分布 2/3/3、去重 5、超长句警告 |
| `W-003-P1-font-andika.png` | Andika 字体样张：单层 a/g、音标 IPA、Bold + 中文黑体对照（`document.fonts.check` = true） |
| `W-003-P1-export-playing.png` | 导出单文件 HTML 经 `file://` 离线打开播放（341KB、字体 data URI、无外部 URL） |

## 四、实现说明与边界

- 短语拍数公式按规格实现为「每超出 2 音节 +1 拍」（相对 2 音节基准），例：2 词 3 音节 → 5 拍；4 词 5 音节 → 11 拍；上限 16。
- 句子拉伸为「拍数 < 音节数时一次拉伸 ≤1.5×」；真实音频时长驱动的自适应归 P2（内置音频方案）。
- 音节估算是启发式（如 birthday 估 1 音节）；PEP 词库自带 syllables 时优先，导入条目支持列表内手改类型后按词求和重算。
- 手动改类型后如再改文本，类型会按文本重新识别（视为权威输入）。
- 工作台 dev 模式下字体走 vite 本地 URL、构建/导出均内联 data URI；运行时代码无外部网络请求。

## 五、残余问题

1. **启发式音节误差**：个别词（birthday/holiday 类）元音组规则估 1 个音节，影响该词拍数（词库自带 syllables 时不受影响）。建议 P2 结合音频时长校正。
2. **导出内联体积**：字体 4 个子集共 ~200KB（base64 后 ~270KB）；P2 若内嵌音频需关注 60MB 上限（本期不影响）。
3. **TTS 时长不可控**：句子按字符估算拍数，系统语音实际语速差异可能造成领读/跟读重叠感（跟读起点固定在半场）；真实时长自适应属 P2 范围。
4. **dev 模式导出**：`?inline` 已保证 dev/build 均内联；但 dev 导出体积较大（未压缩 woff2 data URI 与 build 一致），无功能影响。
5. 词带胶囊在条目数 >30 时每格宽度压缩至最小 56px 并最多 3 行折叠（+N 汇总），300 条时信息密度高但可用。

## 六、红线自查

- 未复制 wordbeat.cn 代码/样式/品牌/素材，未访问其 API。
- 无会员/登录/注册；教材仍限人教版 PEP 三/四/五年级（词库未改动）。
- 纯前端、离线可用；未新增运行时外部依赖或网络请求（字体为仓库内本地资源 + OFL 许可证存档）。
- 未修改 `docs/specs/W-003-visual-parity.md`、`AGENTS.md`、`CLAUDE.md`、`orca.yaml`。
- 仅在本 worktree 分支提交，未合并/push main。

W-003-P1-DONE
