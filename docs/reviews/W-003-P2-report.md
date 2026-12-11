# W-003 P1.5 修复 + P2 视觉层 · 执行报告

- 分支：`zhoulinan/w003-p1`（本 worktree 提交，未合并 main、未 push）
- 执行：executor = pi；验证：待 verifier（codex）独立复核 + owner 批准
- 依据：owner 7 条反馈 + 已批准 spec 第六/五节（A 方向视觉标准）
- 结论：**7 条阻断修复全部完成；P2 视觉层（舞台场景/纸卡/动效/外壳）完成；可交 verifier**

## 一、七条修复（阻断项逐条对账）

### 1. 左侧条目排版（两行式）✅
- 第一行：文本输入占满整行（10+ 字母单词完整可见，截图可见 `good morning`、`I like apples.` 全文）。
- 第二行：类型下拉（单词/短语/句子）、释义输入、`音节·小节·拍`、↑/↓/✕（竖排小按钮）。
- 左栏加宽至 330px；文件 `src/main.js renderWordList()`、`src/style.css`。

### 2. 双排格/单格没有单词 ✅
- **待机**：`resolveDisplayEntry()`（`src/render/layout.js`）取第一条做静态预览，四宫格/双排/单格都有内容；单格显示 词条+音标+中文（`drawEntryInCard`）。
- **播放**：所有格都绘制当前条目（`drawCells` 对每个 rect 调 `drawEntryInCard`），活动格高亮辉光，已点亮格较亮、未点亮格 0.42 透明度。
- **顺带修复一个真 bug**：引擎格位 0–3 在 double/single（矩形数 < 4）下按矩形数取模映射；此前单格版式可能映射到不存在的格 1–3，导致卡片常暗（由单格播放截图发现并修复）。

### 3. 领读/跟读与屏幕同步（音频事件驱动时钟）✅
播放器整体重写为音频驱动状态机（`src/play/player.js`）：
- 朗读 utterance 的 `onstart` 作为该条目该场的第 1 拍起点——画面不早于声音（测试：onstart 前无 lead 帧）。
- 场推进链：3-2-1 倒计时（3 拍）→ 领读 onstart → 领读拍 → 音频 onend → 跟读 onstart → 跟读拍 → 下一条目倒计时。
- 音频超过分配拍数：单次拉伸 ≤1.5×（`ceil(原拍数×0.5)` 加拍）；拉伸用尽仍读不完则**等待 onend**（5s 兜底强制推进），画面绝不先于声音进入下一词（测试覆盖）。
- 跟读在领读结束（含拉伸等待）后才开始（测试：等待期间不发起跟读朗读）。
- 朗读器可注入（`opts.utteranceFactory`），无头测试用假 utterance 事件驱动。
- 无语音环境/静音时该场静默推进（不等待音频），画面节拍不变。

### 4. 领读/跟读开关语义 ✅
- 取消领读 → 跟读自动取消（UI 勾选联动 + 全屏面板同步 + 播放器 `setLeadEnabled`）。
- 取消跟读 → **只有跟读声音消失**：引擎拍数结构不再随开关变化（`entryBeatPlan` 移除 followEnabled 参数；P1 把 64 拍减到 32 的行为已删除），跟读场照样推进、格位照样点亮，只是不发声、无跟读朗读。
- 测试：`[follow toggle semantics]` 逐帧对比全开/关跟读两种配置——帧序列（条目/场/点亮单元）完全一致，仅朗读次数不同（4 → 2）；引擎侧 `scheduleBeats` 拍数结构与开关无关。
- 节拍音（男 660/女 880/倒计时 440）同样受开关/静音控制。

### 5. 全屏实时设置 ✅
- 全屏内右上角齿轮按钮 + 设置面板（`#fsSettings`，仅 `:fullscreen` 显示）：背景音乐强度、播放速度、领读/跟读开关、静音。
- 全部实时生效：`player.setBgmVolume/setBpm/setFollowEnabled/setLeadEnabled/setMuted`；改速度下一拍生效；静音 = 节拍音+朗读+BGM 全静但画面节拍照常。
- 与右栏主面板双向同步（滑杆/下拉/勾选互相同步）。

### 6. 新增测试 ✅
- 开关语义（拍数不变、帧序列一致）→ `tests/player.test.js [follow toggle semantics]`。
- 音频驱动时钟（注入假 utterance：onstart 驱动第一拍、onend 释放下一场、超长拉伸 ≤1.5×、不提前进下一词）→ `[countdown + audio-driven clock]`、`[audio longer than beats]`。
- 待机态渲染（待机取第一条、点亮集合、倒计时数字、纸卡浅底深字）→ `tests/layout.test.js [idle preview + lit cells]`。
- 全量：9 个测试文件 721 断言全绿（见下）。

## 二、P2 视觉层（本轮主交付）

### 1. 舞台场景（bright-stage 主题，原创绘制）
深紫/深蓝底 + 中央聚光；**拱门**（三重同心圆弧，金紫渐变随时间微动）；**左右灯束**（摆动半透明光带）；**侧塔**（左右灯柱 + 闪烁灯点）；**记分板**（右上角进度 `n/N`）；**地台**（梯形地板 + 透视线条 + 中央光池）；**彩纸**（70 片下落循环）+ **粒子**（星野复用）；**暗角**。文件 `src/render/renderer.js drawStageScene` 系。

### 2. 纸卡（全部 6 套模板统一标准）
- 暖白纸面渐变（领读暖纸/跟读冷纸微色差）+ 细颗粒（每格确定性 70 点）+ **不规则波浪边**（正弦扰动四边，幅度由 `params.wave.amplitude` 驱动、随拍呼吸）。
- 点亮格：虚线描边（`PAPER.dashLit`）；活动格：蓝色辉光（`#4aa3ff`）随 `beatPhase` 呼吸 + 主题色描边。
- **浅卡深字**（`PAPER.ink #3b2f1e` / `inkSoft`），投影视读性硬门槛满足；未点亮文字降透明度。

### 3. 字体/排版
英文 Andika（单词/短语/句子/英文标题，单层 a/g）；中文系统黑体；标题渐变+描边+投影（舞台主题用金→橙→紫渐变）；卡内字号随长度自适应（`pickFontSize`，下限 32px），短语/句子不换行。

### 4. 动效
- 条目出场动画：220ms 缩放 0.94→1 + 淡入。
- 逐拍辉光呼吸（活动格 shadowBlur 随 beatPhase 正弦）。
- 3-2-1 倒计时：大数字渐变+描边+辉光，随拍缩放/淡出，暗色背板。
- 结束页：`Good!` 大字渐变+描边+辉光 + 彩纸（110 片）+ 「读完 N 条 · 再来一遍？」，播放自然结束后停留，点击播放重来。
- 顶部词带：胶囊词条横排（自动换行，当前条高亮 + 辉光），置于画布顶部（对齐原站结构）。

### 5. 工作台外壳
- 区块编号：①单词录入 ②课件预览 ③主体模板 ④参数与操作（`col-head` + 圆形序号）。
- 模板缩略图：6 套均为**渲染预览**（mini canvas 336×188@2x，各主题真实渲染一帧），不再是纯文字按钮。
- 控制条/状态栏样式：状态栏改深色等宽字体条（`播放中 · 10.0s · 6 条 · 领读+跟读 · 拍 16 · banana`）。

### 6. 其余 5 套模板
参数化背景（星空/网格/渐变/点阵）保留；纸卡/字体/辉光/动效按同一标准重做（`drawCells` 为全主题共享路径；stage 场景仅 `theme.stage: true` 的明亮舞台启用）。

## 三、取证与并排对比（docs/reviews/）

| 文件 | 内容 |
|---|---|
| `W-003-P2-workbench-idle.png` | 我们的工作台待机（①②③④外壳 + 待机预览 + 词带 + 缩略图） |
| `W-003-P2-countdown.png` | 3-2-1 倒计时（大数字 2 + 背板） |
| `W-003-P2-playing-quad.png` | 播放·四宫格：全格显示 banana，活动格辉光，状态栏 `拍 16 · banana` |
| `W-003-P2-playing-double.png` | 播放·双排格：good morning 上下两卡（领读暖纸/跟读冷纸 + 蓝辉光） |
| `W-003-P2-playing-single.png` | 播放·单格铺满 |
| `W-003-P2-end-good.png` | 结束页 Good! + 彩纸 |
| `W-003-P2-fullscreen.png` / `-settings.png` | 全屏 + 齿轮实时设置面板（音乐强度/速度/领读/跟读/静音） |
| `W-003-P2-export-playing.png` | 导出单文件 361KB 经 `file://` 离线播放（双排格 paper 卡 + 舞台） |
| `W-003-P2-compare-workbench.png` | **并排**：我们工作台 vs 原站工作台（结构对齐证据） |
| `W-003-P2-compare-countdown.png` | **并排**：我们倒计时 vs 原站倒计时 |

**原站参考图可得性说明**：手头仅有 2 张原站截图（W-001r 存档：工作台全景、倒计时帧），故并排对比做了这 2 组；播放中/结束页/单格/双排格 4 个状态**无原站同状态参考图**（原站需登录/会员，且不得调用其服务），已在下表以「结构对照说明」代替，verifier 如有原站截图可补充对比。

**逐区块差异与已消除项**（对照原站结构证据）：
| 区块 | 原站特征 | 本轮状态 |
|---|---|---|
| 外壳分区 | ①②③④ 编号区块 | ✅ 已对齐 |
| 顶部词带 | 画布顶部胶囊词条、当前条高亮 | ✅ 已实现（P1 在底部，已移顶部） |
| 模板缩略图 | 渲染预览缩略图 | ✅ 已实现（真实渲染帧） |
| 词序行 | 词+释义+音节·小节·拍+删除 | ✅ 已对齐（并按 owner 要求改两行式） |
| 倒计时 | 大数字随拍缩放/淡出 | ✅ 已实现 |
| 舞台质感 | 绚丽舞台场景 | ✅ 原创实现（拱门/灯束/侧塔/记分板/地台/彩纸/粒子/暗角） |
| 纸卡 | 暖白纸面+波浪边+虚线描边+蓝辉光 | ✅ 已实现 |
| 播放/结束/单格/双排 | 无参考图 | 已按 spec 实现，待 verifier 补充对照 |

## 四、测试输出原文

```
node tools/check.js
check wb-workbench: OK

node tests/beat.test.js        → beat.test: 237 passed, 0 failed
node tests/bgm.test.js         → bgm.test: 96 passed, 0 failed
node tests/export.test.js      → export.test: 31 passed, 0 failed
node tests/importer.test.js    → importer.test: 49 passed, 0 failed
node tests/layout.test.js      → layout.test: 66 passed, 0 failed
node tests/player.test.js      → player.test: 61 passed, 0 failed
node tests/theme-defaults.test.js → theme-defaults.test: 19 passed, 0 failed
node tests/theme-params.test.js   → theme-params.test: 104 passed, 0 failed
node tests/timeline.test.js    → timeline.test: 58 passed, 0 failed

npm run build → ✓ built in 672ms（28 modules transformed）
```

导出产物复查：单文件 361KB、4 个字体 data URI 内联、module 语法 `node --check` 通过、无外部 URL（正则全量扫描 0 命中）、`file://` 打开实测播放正常（截图为证）。

## 五、明确未做（避免误解）

- **首页 / 课件下载页 / 导航路由：未做**（P3 范围，本轮未动）。
- **内置词音频 / BGM 素材 / 音频资产：未做**（下一轮 P2.5，owner 已明确本轮不含）。
- 导出 MP4 仍为占位禁用。
- 教材仍限人教版 PEP 三/四/五年级；无会员/登录。

## 六、残余问题（修复轮更新）

1. TTS 实际时长超过 1.5× 拉伸上限时，画面在拉伸拍走完后等待 onend（最多 5s 兜底），期间画面停留当前条目不推进——符合「不抢先」要求，但节拍会短暂停顿；P2.5 内置音频后时长可预知，可预先分配拍数消除。
2. 播放中改 BPM 仅影响后续拍间隔，当前拍内不重排（可接受）。
3. 模板缩略图在字体未就绪时以系统字体渲染，`document.fonts.ready` 后重建（1.5s 兜底），极慢设备首屏缩略图可能闪换字体。
4. 拉伸上限后仍超 5s 的 utterance（极端长句 + 极慢语音）会被兜底截断推进；60 字符超长句已有导入确认提示。
5. 无原站播放/结束/单格/双排参考图，并排对比仅覆盖工作台与倒计时两态（证据见第三节说明）。

## 七、红线自查

- 未复制 wordbeat.cn 代码/样式/品牌/素材；原站截图仅作对照证据（W-001r 存档，未新访问其服务）。
- 无会员/登录/注册；不接外部 TTS/账号 API；教材限 PEP 三/四/五年级。
- 纯前端、离线可用；运行时无外部网络请求（导出单文件已扫描验证）。
- 未修改 `docs/specs/W-003-visual-parity.md`、`AGENTS.md`、`CLAUDE.md`、`orca.yaml`。
- 仅在本 worktree 分支提交，未合并/push main。

W-003-P2-DONE

## 八、修复轮（P2 verify 阻断项）

- **验证结论**：codex 验证七项修复/断言/构建/离线导出/红线全部通过，唯一阻断：结束页残留词卡（`docs/reviews/W-003-P2-verify.md`，renderer.js 120-136：先画纸卡再叠 68% 暗幕，`Good!` 后仍有巨大词条与半透明卡残影）。
- **修复**（`src/render/renderer.js` renderFrame）：`state.endPage` 时**彻底跳过 drawCells（词卡层）与 drawWordBand（词带词条）**，结束态只保留舞台场景 + 标题（视觉判断保留）+ `Good!` + 彩纸 + 「读完 N 条，再来一遍？」+ 署名；导出运行时与工作台同一 renderFrame，自动同步。
- **新增测试**：`tests/renderer.test.js`（spy ctx 记录 fillText 调用）——结束态断言：不绘制词条（apple/good morning/苹果）、不绘制格位标签（领读/跟读）、绘制 Good! / 再来一遍 / 署名 / 标题；对照断言：非结束态待机预览与播放态正常绘制词条。13 断言全绿。
- **截图**：`docs/reviews/W-003-P2-fix-end.png`（1280×720，结束页干净无残影）。
- **验证证据入库**：verifier 产出的 `W-003-P2-verify.md` + 16 张 verify 截图一并提交。
- **测试输出**：

```
node tools/check.js
check wb-workbench: OK

node tests/beat.test.js        → beat.test: 237 passed, 0 failed
node tests/bgm.test.js         → bgm.test: 96 passed, 0 failed
node tests/export.test.js      → export.test: 31 passed, 0 failed
node tests/importer.test.js    → importer.test: 49 passed, 0 failed
node tests/layout.test.js      → layout.test: 66 passed, 0 failed
node tests/player.test.js      → player.test: 61 passed, 0 failed
node tests/renderer.test.js    → renderer.test: 13 passed, 0 failed
node tests/theme-defaults.test.js → theme-defaults.test: 19 passed, 0 failed
node tests/theme-params.test.js   → theme-params.test: 104 passed, 0 failed
node tests/timeline.test.js    → timeline.test: 58 passed, 0 failed

npm run build → ✓ built in 660ms
```

W-003-P2-FIX-DONE

## 九、修复轮 2：倒计时只在整段开始时一次

- **owner 反馈**：不是每个词都 3-2-1 开始；当前实现每个词前都有倒计时，错误。
- **修复**（`src/play/player.js`）：`_advance()` 改为直接进入下一条目领读（`_beginEntry`），不再插入倒计时——词与词之间、循环进入下一遍、暂停后继续都连续播放；3-2-1 倒计时只在 `play()` 整段开始时出现一次（首个词之前）。注意 `scheduleBeats` 的 entries 本就是按循环扁平展开的，顺序推进即可，越界自然结束触发 `Good!` 结束页（逻辑不变）。
- **总拍数口径**：总拍数 = 静态拍数 + 3（倒计时一次），不再按条目数累加（`src/main.js updateBpmInfo`）。
- **新增/更新测试**（`tests/player.test.js`，76 断言全绿）：
  - `[countdown exactly once]`：N=3 词 1 遍 → 倒计时帧恰好 4 帧（初始 + 3 拍）且全部属于第 1 个词；第 2/3 词前无倒计时，首帧直接是领读。
  - `[loop: no countdown on restart]`：循环第 2 遍直接进入第 1 条目领读，倒计时帧数不变。
  - `[pause/resume: no re-countdown]`：暂停/继续后无新倒计时帧，恢复直接回到领读场。
  - 其余场景（音频驱动时钟、拉伸、开关语义）同步更新为连续播放语义。
- **截图**：`docs/reviews/W-003-P2-fix2-no-countdown.png`——第 2 个词（banana）刚开始：无大数字，直接显示词/领读，状态栏 `播放中 · 6.0s · 4 条 · 领读+跟读 · 拍 13 · banana`，总拍数 23（20 静态 + 3 倒计时一次）。
- **测试输出**：

```
node tools/check.js
check wb-workbench: OK

node tests/beat.test.js        → beat.test: 237 passed, 0 failed
node tests/bgm.test.js         → bgm.test: 96 passed, 0 failed
node tests/export.test.js      → export.test: 31 passed, 0 failed
node tests/importer.test.js    → importer.test: 49 passed, 0 failed
node tests/layout.test.js      → layout.test: 66 passed, 0 failed
node tests/player.test.js      → player.test: 76 passed, 0 failed
node tests/renderer.test.js    → renderer.test: 13 passed, 0 failed
node tests/theme-defaults.test.js → theme-defaults.test: 19 passed, 0 failed
node tests/theme-params.test.js   → theme-params.test: 104 passed, 0 failed
node tests/timeline.test.js    → timeline.test: 58 passed, 0 failed

npm run build → ✓ built in 695ms
```

W-003-P2-FIX2-DONE
