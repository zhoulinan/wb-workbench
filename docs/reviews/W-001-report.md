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

---

# 修复轮（W-001-fix）

- 日期：2026-12-11
- 依据：独立 verifier 对交付 `zhoulinan/mermaid @ 5cd3423` 的验证反馈（1 阻断 + 3 一般缺陷）

## 缺陷与修复方式

### 阻断 1：导出脚本注入
- 缺陷：`buildStandaloneHtml` 对标题/背景 DataURL 只做 HTML 实体转义，未防脚本块击穿——用户输入含 `</script>`（或 `</SCRIPT>`、`<!--` 变体）时提前终止导出页内联脚本。
- 修复：数据通道全量安全序列化——`JSON.stringify(data)` 后把**所有 `<` 转义为 `<`**（JSON 与 JS 字符串字面量均合法，反解后语义不变），一次性杜绝大小写/注释变体；`<title>` 保留实体转义；导出运行时以 `document.title = DATA.title` 为标题单一来源。
- 实测：无头 Chrome 打开标题为 `</script><img src=x onerror=window.__XSS=1>标题` 的导出文件——页面完整渲染（见 `W-001-shot-fix-inject-playing.png`），`window.__XSS` 未被置位（无脚本执行），无异常，点击可正常播放；标题原样显示在画布上。

### 一般 2：领读/跟读开关应独立静音各自声部
- 缺陷：关闭领读时，跟读会顶替领读声部（反之亦然）。
- 修复：`player.js` 节拍调度与朗读均按事件声部（male=领读、female=跟读）独立门控——关闭的声部不调度节拍音、不朗读；朗读音调按声部固定（领读 0.9、跟读 1.3），不再随开关漂移。

### 一般 3：导出课件未应用自定义背景图
- 处理：将导出纯逻辑重构为 `src/export/assemble.js`（`normalizeLessonData` + `assembleLessonHtml` 纯字符串函数），`exporter.js` 仅做 `?raw` 源码注入。重构后全链路复测：DataURL 背景经 `__EXPORT_DATA__` 内联 → 运行时 `new Image()` 加载 → `renderFrame` 绘制并压暗，无头 Chrome 实测 DataURL 正确加载绘制（`hasUrl:true, loaded:true`，见 `W-001-shot-fix-bg.png`）。工作台侧 `state.bgImageDataUrl`（FileReader 结果）随导出传入，路径一致。

### 一般 4：标题变化应同步导出产物
- 修复：导出运行时增加 `document.title = DATA.title`；`<title>` 与画布标题同源于 `DATA.title`。实测：改标题后再次导出，产物 `<title>`、画布标题、`document.title` 三处同步（`第一版标题` → `第二版标题` 均正确写入新产物）。

## 导出路径补测（tests/export.test.js，node 直测字符串产物）

20 项断言全过，覆盖：
- (a) 注入：标题含 `</script>`/`</SCRIPT>`/`<!--`/`word 字段` 注入——数据行无裸 `<`、script 块数配对、JSON 反解语义不变
- (b) DataURL 背景：完整内联、反解一致、运行时确实使用
- (c) 标题同步：`<title>` 同步、`document.title = DATA.title` 单一来源、改标题再导出产物更新
- `normalizeLessonData` 默认值兜底

## 复跑验收输出

- `node tools/check.js` → `check wb-workbench: OK`（exit 0）
- `node tests/beat.test.js` → `161 passed, 0 failed`（exit 0）
- `node tests/export.test.js` → `20 passed, 0 failed`（exit 0，新增）
- `npm run build` → `✓ built in 307ms`（exit 0）
- 无头 Chrome 实测：含 `</script>` 标题的导出文件 `file://` 打开正常、无 XSS 执行、可播放；背景图导出文件 DataURL 加载绘制正常。

## 修复轮修改文件

- `src/export/assemble.js`（新增：纯拼装逻辑，node 可测）
- `src/export/exporter.js`（改为依赖注入 + `?raw`）
- `src/play/player.js`（声部独立门控）
- `tests/export.test.js`（新增）
- `tools/verify-fix.cjs`（新增：修复轮无头验证脚本）
- `docs/reviews/W-001-report.md`（本节）
- 截图 2 张（`W-001-shot-fix-inject-playing.png`、`W-001-shot-fix-bg.png`）

## 遗留项

- 无阻断/一般缺陷遗留。原报告「已知限制」1–6 条不变（词库部分单元留空、音节估算近似等，属规格允许范围）。
