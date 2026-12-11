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

## 七、修复轮（独立 verifier 在 0c6479c 复核后）

独立 verifier 在 0c6479c 上给出 1 个阻断 + 2 个一般缺陷。本轮在同一 worktree
（`capricorn`，分支 `zhoulinan/w001r-remediation`）全部修复并复跑验收。

### 7.1 缺陷与修复

| # | 级别 | 缺陷 | 根因 | 修复 |
|---|---|---|---|---|
| 1 | 阻断 | 播放时间轴索引错位：12 词样本在 24/64 拍提前停止，画面与 TTS/BGM 失步，BGM 被提前关闭 | `player.js` 用拍序号直接索引 `timeline`，而 `timeline` 每个元素是**音节事件**（12 词样本只有 24 个），不是每一拍；24 个事件播完即 `stop()` | `engine.js` 新增逐拍映射 `beatTimeline`（长度恒等于 `totalBeats`）：音节拍指向对应音节，词内补白拍沿用该词最后一个音节；`player.js` 改由绝对拍索引 `beatTimeline`，结束条件改为 `cur >= totalBeats`；播放时钟 0 点与音频排程起点共用 `AUDIO_LEAD_MS=50ms`，画面、TTS、BGM 同一时间轴 |
| 2 | 一般 | stop/pause 后 TTS 定时器未取消，恢复播放可能重复触发 | 朗读用裸 `setTimeout` 调度，句柄未保存；暂停只调用 `speechSynthesis.pause()`，未清理未触发的定时器 | 新增 `_voiceTimers`（Set）+ `_voiceQueue`；pause/stop 清空全部朗读与节拍定时器并 `speechSynthesis.cancel()`；resume 只补排暂停点之后且 `done=false` 的条目，已朗读条目不重复触发 |
| 3 | 一般 | 「恢复该模板默认」不清 BGM 强度，滑杆显示不同步 | `btnResetTheme` 只重置 `themeParams` 与 `bgmId`，未处理 `bgmVolume` | 6 套模板新增 `bgmVolume` 默认值，`theme-params.js` 新增 `defaultBgmVolumeForTheme()`；`setTheme` 与恢复默认按钮同时回滚 BGM 曲目与强度，`syncControls()` 同步滑杆与数值标签 |
| 附 | 清理 | 自然结束后控制台出现 `InvalidStateError: AudioContext is closed.` 未处理拒绝 | 无头/静音环境下 `AudioContext` 初始 suspended，`resume()` 的 Promise 在 `close()` 时被拒绝 | `player.js` 对 `resume/suspend/close` 的 Promise 统一 catch，静音环境控制台无报错 |

### 7.2 新增测试

| 测试 | 断言数 | 覆盖 |
|---|---|---|
| `tests/timeline.test.js` | 37 | `beatTimeline` 长度 = 总拍数；第 b 个事件绝对拍 = b；12 词样本 64 拍逐拍归属（第 32 拍仍属第 8 词、第 33 拍进入第 9 词、末拍属第 12 词）；补白拍沿用最后音节；循环 3 遍 192 拍完整覆盖；空词表 |
| `tests/player.test.js` | 42 | 按播放时钟驱动 64/128 帧不提前结束、第 65/129 拍才触发 `onEnd`；pause 后朗读与节拍定时器归零；resume 只补排未读条目（已读 1 条则只排 11 条）；stop 后定时器/队列/时间轴/BGM/AudioContext 全部清空 |
| `tests/theme-defaults.test.js` | 19 | 6 套模板 `bgmVolume` 默认值合法且取自数据表；未知模板回退首个模板 |

### 7.3 复跑验收（全部实跑）

```
=== node tools/check.js ===
check wb-workbench: OK
=== node tests/beat.test.js ===
beat.test: 161 passed, 0 failed
=== node tests/export.test.js ===
export.test: 20 passed, 0 failed
=== node tests/bgm.test.js ===
bgm.test: 96 passed, 0 failed
=== node tests/theme-params.test.js ===
theme-params.test: 104 passed, 0 failed
=== node tests/timeline.test.js ===
timeline.test: 37 passed, 0 failed
=== node tests/player.test.js ===
player.test: 42 passed, 0 failed
=== node tests/theme-defaults.test.js ===
theme-defaults.test: 19 passed, 0 failed
=== npm run build ===
✓ 20 modules transformed.
✓ built in 404ms
```

### 7.4 无头浏览器实测（Chrome 158，CDP；`node tools/verify-w001r-fix.cjs`）

机器可读结果：`.local/W-001r-fix-report.json`（未提交）。实测时钟为
`performance.now()`；理论时长 = 总拍数 × 每拍秒数 × 循环次数。

| 场景 | 配置 | 理论时长 | 实测时长 | 偏差 | 音频时间轴关闭时刻 | 朗读次数 | 页面错误 |
|---|---|---|---|---|---|---|---|
| 工作台 12 词 | 120 BPM，1 遍，64 拍 | 32000 ms | **32117 ms** | +117 ms（+0.37%） | 32062 ms | 12 | `[]` |
| 工作台循环 2 遍 | 3 词（3×4 拍）×2，140 BPM，24 拍 | 10286 ms | **10504 ms** | +218 ms | 10360 ms | 6（本场景新增） | `[]` |
| 单文件导出 | 同循环场景（导出内联同一 Player） | 10286 ms | **10429 ms** | +143 ms | 10351 ms | 6 | `[]` |

说明：实测时长含最多 100 ms 的轮询检测间隔，故略大于理论值；更接近理论的是
`AudioContext.close()` 时刻（32062 / 10360 / 10351 ms），证明音频与 BGM 在整份
词表（含循环）播完前没有被提前关闭。12 词样本若仍按旧实现会在第 24 拍（≈12 s）
停止，本轮实测 64 拍完整播完。

清理与默认值实测：

```
resetThemeDefaults:
  选 ink-mono → 强度拖到 100 → 点「恢复该模板默认」
  → 滑杆/数值回到 40（该模板默认），BGM 仍为 gentle-morning；
  切回 bright-stage → 强度 50，BGM sunny-bounce
stopCleanup:
  播放 2.5s 后停止：停止前 speak=20；再等 2.5s 仍为 20（residualSpeaks=0），
  cancel 次数 +1；UI 回到「3 词 · 点击播放」
pauseCleanup:
  播放 2.5s 后暂停：暂停时 speak=22；再等 2.5s 仍为 22（residualSpeaksDuringPause=0）；
  点继续后 UI「3 词 · 播放中」，后续正常补读 1 次（resumedSpeaks=1）
```

### 7.5 修复后残余

- 无已知阻断或一般缺陷残留；停止/暂停后无残留朗读，完整播放不提前停止。
- verifier 复核的其余对照结论不受本轮修改影响（原站对照、音色差异等见第五节）。
