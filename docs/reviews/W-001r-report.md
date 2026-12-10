# W-001r 补救轮执行报告（R1）

- 执行 Agent：executor（worktree `capricorn`）
- 分支：`zhoulinan/w001r-remediation`，基于 `zhoulinan/mermaid @ 27f67da` 新建，**未合并 main**
- 角色边界：仅做开发实现与最低门槛验收取证；**不下最终验证结论**，不做原站对照最终判定，等待 coordinator 阶段 4 实测与独立 verifier 阶段 5 复核
- 规格：`docs/specs/W-001r-remediation.md`

## 一、交付内容对照

| 差距 | 实现 |
|---|---|
| 1 BGM 系统 | 新增 `src/bgm.js`：6 首原创程序化曲（振荡器 + 序列器 + 低通/延迟/反馈/卷积混响效果链），每首有 `loopStart/loopEnd`，循环整段事件提前排入 Web Audio 时间轴保证无缝；右栏新增「背景音乐」下拉（6 曲，切模板回默认、可手换）与「背景音乐强度」滑杆（0–100%，默认 50%，播放中 `setTargetAtTime` 即时生效，0% 走 `setValueAtTime(0)` 门控关闭） |
| 2 高级参数面板 | 主题区下方 `<details>` 折叠面板：边框形状（圆角/胶囊/波浪）、线条样式（实/虚/点）、线宽 3–20px、背景类型（星空/网格/渐变）、特效浓度 0–100% 步进 5%、恢复该模板默认；参数经 `src/theme-params.js` 逐项收敛，实时作用于 canvas 并进入导出 |
| 3 渲染质感 | `src/render/renderer.js` 重写：确定性星野（星点 + 十字星、随机相位/速度闪烁）、网格 line/dot 双模式（取自主题参数包）、波浪边框随节拍/时间正弦波动、点亮宫格分层 `shadowBlur` 辉光、大号渐变 + 描边 + 字距标题、主题按钮内嵌双色小色块与选中 ring；6 主题参数包（星点色/网格色/宫格色/辉光色/波浪参数）集中在 `src/themes.js` 数据表，配色原创近似风格方向 |
| 4 TTS 声音选择 | `src/voice.js` 枚举 `SpeechSynthesis.getVoices()` 的 en-US/en-GB 声音，按名字启发式分女声/男声/其他 optgroup；领读/跟读各一下拉，默认男/女声；选择只把**名字**写入导出，离线文件按名匹配，`resolveVoice` 匹配不到回退该声部默认并保留原生 `SpeechSynthesisVoice` 对象 |
| 5 交互细节 | 暂停按钮未播放时 disabled；播放/暂停互斥且播放按钮文案在「▶ 播放 / ⏸ 暂停」间切换；canvas 点击 = 播放/暂停切换；提示在「12 词 · 点击播放 / 播放中 / 已暂停」间切换；rAF 持续渲染驱动星空闪烁与波浪动画 |

## 二、修改文件清单

新增：
- `src/bgm.js`、`src/theme-params.js`、`src/voice.js`
- `tests/bgm.test.js`（96 断言）、`tests/theme-params.test.js`（104 断言）
- `tools/verify-w001r.cjs`（CDP 无头验收 + 原站截图采集）、`tools/compose_compare.py`（并排图合成）
- `docs/reviews/W-001r-report.md`、11 张截图（原始帧 8 张 + 并排对照 4 张，见第三节）

修改：
- `src/themes.js`（每主题参数包、默认 BGM、网格模式、波浪参数）
- `src/render/renderer.js`（星空/网格/波浪/辉光/标题）
- `src/main.js`（高级面板、BGM/声音控件、状态联动、rAF、导出参数）
- `src/play/player.js`（BGM 引擎接入、音量/换曲即时控制、声音选择、相位输出）
- `src/export/assemble.js`、`src/export/exporter.js`（新参数内联、离线运行时对齐）
- `src/style.css`（缩略图、面板、滑杆样式）

未修改：`AGENTS.md`、`CLAUDE.md`、`orca.yaml`、`.worktreeinclude`、`docs/specs/W-001r-remediation.md`、`docs/reviews/W-001-report.md`。

## 三、验收命令输出（全部实跑）

```
=== node tools/check.js ===
check wb-workbench: OK
exit=0
=== node tests/beat.test.js ===
beat.test: 161 passed, 0 failed
exit=0
=== node tests/export.test.js ===
export.test: 20 passed, 0 failed
exit=0
=== node tests/bgm.test.js ===
bgm.test: 96 passed, 0 failed
exit=0
=== node tests/theme-params.test.js ===
theme-params.test: 104 passed, 0 failed
exit=0
=== npm run build ===
✓ 20 modules transformed.
dist/index.html 0.43 kB / assets/index-Bc2Rv4w3.css 4.44 kB / assets/index-CQIrUeLG.js 95.53 kB
✓ built in 466ms
exit=0
```

无头浏览器实测（Chrome 158，CDP；`node tools/verify-w001r.cjs`，原始输出保留在本地未提交的 `.local/W-001r-browser.log`，机器可读结果 `.local/W-001r-browser-report.json`）：

```
ourWords: "12"                       // 与原站同一 12 词表
advancedOpen: true
paramsApplied: {"shape":"wave","background":"stars","line":"dashed",
                "effects":"100","width":"20","bgm":"happy-beat","canvasChanged":true}
playingUi: {"playText":"⏸ 暂停","pauseDisabled":false,"hint":"12 词 · 播放中",
            "audioCalls":89,"errors":[]}
bgmSlider: zero={"label":"0","zeros":1}；full={"label":"100","positives":90}
canvasToggle: {"paused":"12 词 · 已暂停","resumed":"12 词 · 播放中"}
exportBytes: 49169
offlineExport: {"title":"单词节拍闪读","hint":"12 词 · 播放中",
                "audioCalls":89,"errors":[],"canvasNonEmpty":8320}
originParams: {"theme":"海浪律动","panel":true}
VERIFY-W001R-DONE
```

要点：`canvasChanged=true` 证明高级参数拖动后画布即时重绘；播放中滑杆 0% 产生门控置零、回到 100% 恢复正增益；导出文件 `file://` 打开后点击即播且同样产生 89 次音频参数调度（`errors:[]`），离线 BGM/星空/波浪与在线一致。过程中发现并修复了 `SpeechSynthesisUtterance.voice` 被赋成普通对象导致 TypeError 的真实缺陷（保留原生 voice 对象、导出只存名字）。

## 四、对照截图（逐张路径，均在 `docs/reviews/`）

并排对照（左=我们，右=原站；同一 12 词表）：
- `W-001r-compare-default.png` — 默认主题全景
- `W-001r-compare-advanced.png` — 展开高级参数面板
- `W-001r-compare-stars-wave.png` — 星空 + 波浪边框渲染帧（海浪律动主题、虚线、浓度 100%、线宽 20px）
- `W-001r-compare-export.png` — 离线导出播放帧（右侧为原站播放帧参考，原因见残余差距 1）

原始帧：
- `W-001r-shot-ours-default.png`、`W-001r-shot-origin-default.png`
- `W-001r-shot-ours-advanced.png`、`W-001r-shot-origin-advanced.png`
- `W-001r-shot-ours-stars-wave.png`、`W-001r-shot-origin-stars-wave.png`
- `W-001r-shot-ours-export-playing.png`

原站截图来自 `https://www.wordbeat.cn/workbench/` 的只读打开与截图，用于规格要求的对照；未抓取其代码、样式资源、品牌素材或 API 数据，也未把其任何内容写进课件运行时。

## 五、残余差距清单（如实）

1. **原站离线导出截图缺失**：原站「生成 HTML课件」弹出「请先登录 / 登录后才能导出 HTML课件」，我们无账号也未尝试绕过。因此 `W-001r-compare-export.png` 右侧使用原站**在线播放帧**作参考，不是原站导出文件帧；这是唯一无法按字面完全取得的对照项。
2. **TTS 音质与声音列表**：原站提示「服务端 TTS 不可用（网络受限）」并引导登录；我们按规格使用浏览器内置声音，分组为名字启发式（女/男/其他），不保证与原站「美式·男声 Guy / 美式·女声 Aria」同款声音；音质上限受本机浏览器语音包限制。
3. **BGM 音色不同**：原站曲目未暴露音源细节；我们全部为原创程序化合成（振荡器 + 效果链），风格方向对齐但听感不可能逐样本一致；循环点由我们自己定义（loopStart=0，loopEnd 8/12/16 拍）。
4. **视觉非像素级复刻**：三栏列宽、画布留白、标题文案与字号层次与原站不同（我们为原创 CSS/Canvas 实现，未复制其样式资源）；主题配色只是风格方向近似（浅色舞台/霓虹夜/水墨/海浪/紫红网格/绿色点阵）。
5. **模板默认参数不同**：原站面板显示线宽 10px、特效浓度 70%、BGM 强度 50% 等统一默认值；我们按主题数据表给出差异化默认（如海浪律动线宽 10、浓度 60；霓虹夜浓度 70），但取值范围、步进、恢复默认行为对齐。
6. **波浪与星空表现差异**：原站浅色主题下星空仍是深色夜空底图；我们浅色主题保留原渐变底、用前景色画星点以保证可见；波浪边框的正弦相位/幅度为原创实现，与原站曲线不逐点相同。
7. **导出 MP4**：原站按钮有登录/会员门槛，我们仍为置灰「规划中」（规格允许范围）。
8. **验证责任**：本轮只做 executor 自测与取证，未做原站对照最终判定，也未担任独立验证者；阶段 4/5 结论待 coordinator 与 verifier 输出。

## 六、红线自查

- 无会员/登录/注册/服务端依赖；无外部 TTS API；BGM 全部浏览器内合成，仓库内无任何 `.mp3/.wav/.ogg/.m4a` 文件，运行时代码无外部音频 URL。
- 未复制 wordbeat.cn 代码、样式资源、品牌名或素材；对照截图只作验收证据。
- 所有新增参数进入单文件导出，`export.test.js`（20 项）与新增导出完整性测试均通过。
- 未合并 main，未修改禁止修改的文件，未执行 `git push`。
