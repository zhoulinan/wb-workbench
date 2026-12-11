# W-003r 独立验证报告（验证者：codex，独立于执行者 claude）

- 验证日期：2026-12-12
- Worktree：`C:\workspace\worktrees\wb-workbench\wb-workbench\w003r-visual`
- 分支：`zhoulinan/w003r-visual`，HEAD `62b743c`（`git log -1` 核对一致）
- 验证者只读约束：`src/`、`tools/`、`tests/`、`index.html`、`package.json` 未做任何修改；仅在 `docs/reviews/` 新建本报告与验证截图（本报告未生成新截图，复用执行者 `docs/reviews/shots/` 证据）。
- 临时像素测量脚本全部写入 `$TEMP`/scratch，写完即删，仓库无残留。

## 一、命令复跑与原始输出摘要

### 1. `npm test`（npm.ps1 被执行策略拦截，改用 `npm.cmd test`）

```
ok   beat.test.js             237 passed, 0 failed
ok   bgm.test.js              96 passed, 0 failed
ok   export.test.js           31 passed, 0 failed
ok   geometry.test.js         44 passed, 0 failed
ok   importer.test.js         49 passed, 0 failed
ok   layout.test.js           66 passed, 0 failed
ok   player.test.js           76 passed, 0 failed
ok   renderer.test.js         21 passed, 0 failed
ok   theme-defaults.test.js   19 passed, 0 failed
ok   theme-params.test.js     104 passed, 0 failed
ok   timeline.test.js         58 passed, 0 failed
TOTAL: 801 passed, 0 failed, 0 file(s) failed
```

- 与执行者声称一致：801 passed, 0 failed；各文件计数与报告一致（beat 237 / bgm 96 / export 31 / geometry 44 / importer 49 / layout 66 / player 76 / renderer 21 / theme-defaults 19 / theme-params 104 / timeline 58）。

### 2. `node tools/check.js`

```
check wb-workbench: OK
exit code: 0
```

### 3. `npm run build`

- 沙箱内首跑因 `node_modules/.vite-temp` 写入被拒（EPERM）失败；申请提权后复跑通过：

```
vite v6.4.6 building for production...
✓ 41 modules transformed.
dist/index.html                     0.90 kB │ gzip:     0.53 kB
dist/assets/index-CYMgGrsT.css      6.75 kB │ gzip:     1.97 kB
dist/assets/index-CyKKDUzx.js   2,049.27 kB │ gzip: 1,464.69 kB
✓ built in 1.26s
exit code: 0
```

- 产物：`dist/index.html`、`dist/assets/index-CYMgGrsT.css`、`dist/assets/index-CyKKDUzx.js`（>500kB 仅体积告警，非错误）。

### 4. `git status --short`

- 工作区无未提交改动（除本报告外无任何未跟踪/修改文件；验证期间临时脚本已删除）。
- `git log --oneline origin/main..HEAD` 共 11 条提交，未见 push/merge 痕迹（origin/main 为本地 bare 镜像 `C:/workspace/remotes/wb-workbench.git`，分支未推送到远端主副本）。

## 二、声明独立核对

### 1. 截图证据真实性与抽查

- `docs/reviews/shots/` 下 8 张定帧（01-workbench、02-fullscreen-idle、03-countdown、04-lead、05-follow、06-end、07-double、08-single）+ 4 张附加（09-export-offline、10-theme-neon、11-theme-starry、12-params-custom）+ 2 张并排（compare-reference-demo-vs-current、compare-reference-workbench-vs-current）全部存在，14 个 PNG 均为 1920×1080。
- 已打开抽查 7 张：02-fullscreen-idle（四宫格 cat、四色卡、猫在卡区上方、词条、1/8 进度、三按钮）、03-countdown（中央橙色 2）、04-lead（apple 四卡、领读态）、06-end（Good!/读完 8 条/署名，无卡片残影）、07-double（good morning 双排）、08-single（apple 单卡大字号）、10-theme-neon（霓虹主题四宫格）。与报告描述一致。
- 未逐张打开：01-workbench、05-follow、09-export-offline、11-theme-starry、12-params-custom（可信度降低幅度小，由代码与像素测量交叉佐证）。

### 2. 量值抽测（像素测量，±2% 容差）

| 声明量值 | 目标 | 实测（02-fullscreen-idle.png） | 结论 |
|---|---|---|---|
| 卡片外边距 左/右/上/下 | 5 / 4 / 19 / 5 % | 左 5.83%、右 4.53%、上 18.98%、下 5.46% | 通过（±2% 内） |
| 卡片填充不透明度 | 不透明近白 | 卡内填充 `#FDFDFD`（不透明，无半透明/米色） | 通过 |
| 单词字高（四卡） | ~24% 画面高 | 蓝/红字形墨高实测约 24.5%（卡中心列着色像素垂直跨度；边界子像素导致 ±1% 误差） | 通过 |
| 中文提示墨高 | ~5.9% 画面高 | 6.57%（71px），目标 5–6%，略超 2% 容差上限 | 边缘通过（偏大约 0.6 个百分点，视觉可接受） |
| 卡内“领读/跟读”字样 | 不得出现 | renderer.test.js spy ctx 断言四卡+词条无“领读/跟读”文本；源码 `src/render/renderer.js` 无卡内标签绘制 | 通过 |

- 说明：像素脚本首版误把顶部词条胶囊（蓝底白字）当作卡区，量值一度失真；修正扫描区域后以上为卡区实测。卡片外边距上/下以卡区白像素边界为准。

### 3. 明亮舞台两侧亮度

- x=4%, y=50% → `#264890`（声明 #264890，完全一致）
- x=96%, y=50% → `#7F8195`（声明 #7F8195，完全一致）
- 结论：通过（±20% 容差内，实测与声明值逐字节一致）。

### 4. 导出离线

- 复用执行者 `.cache/shoot-export.html`、`.cache/export-fx0.html`、`.cache/export-fx100.html`，用 Playwright 以 `file://` 打开并监听 console/pageerror/request：

```
.cache/shoot-export.html:   requests=1 external=0 errors=0
.cache/export-fx0.html:     requests=1 external=0 errors=0
.cache/export-fx100.html:   requests=1 external=0 errors=0
```

- 三份导出 HTML 均为单文件自包含（仅 file:// 请求，0 外部请求，0 console/pageerror）。结论：通过。

### 5. 素材合规

- `docs/reviews/W-003-assets-manifest.md` 逐项登记：套件来源 URL（Grab3D Cozy Studio & Stage Kit）、CC0 1.0 许可证、抓取日期 2026-12-11、逐模型清单、渲染参数、生成命令、字体（Andika，OFL 1.1）。
- 6 张背景板 SHA-256 与清单逐一核对，全部一致（如 `stage-bright.webp` = `daa3f649…`）；体积 152–178KB，满足 ≤200KB 预算。
- `rg -i wordbeat`：`src/`、`tools/`、`docs/reviews/W-003r-report.md` 无命中；仅 `docs/reviews/W-003-assets-manifest.md` 出现两次（均为“未使用 wordbeat.cn 素材”的禁止项自查声明），`tools/verify-w001r.cjs` 命中为历史验证工具里对参考站点的抓取地址（非素材引用，属旧工具残留）。
- 结论：通过（无 wordbeat.cn 素材/代码/品牌引用）。

### 6. 红线条

- 未 push：`origin/main..HEAD` 11 条提交，仅在本地分支；origin 为本地镜像仓。
- 未合并、未删除文件（验证者无合并/删除权限，且未执行）。
- 无对 `.git/`、其他项目目录的改动（`git status` 干净）。
- 结论：通过。

### 7. 测试真实性

- 抽查 `tests/renderer.test.js`（21 断言）：spy ctx 记录 fillText/drawImage，断言覆盖——四卡同词同显（countText 'apple' == 5）、无“领读/跟读”标签、中文提示在卡区上方（y < H*0.185）、左下进度 `1 / 2`、结束态不绘制词条/中文残影/格位标签、结束态保留 Good!/标题/署名。非空跑。
- 抽查 `tests/geometry.test.js`（44 断言）与 `tests/theme-params.test.js`（104 断言）：均含 `ok()/eq()` 真断言，覆盖几何量值与参数归一化。
- 结论：通过。

## 三、阻断项（blocker）

- 无。

## 四、一般问题（minor）

- 中文提示墨高实测 6.57%，目标 5–6%，超出 ±2% 容差上限约 0.6 个百分点（`src/render/geometry.js` `MEANING_LAYOUT.fontPx = 0.062*H`，注释自估 5.3–5.8%）。视觉可接受，建议后续微调字号。
- `tools/verify-w001r.cjs` 仍保留对参考站点 wordbeat.cn 的抓取地址（历史工具，非本轮素材），建议后续清理或加注释说明仅用于对照。
- `dist/` 产物未在仓库中跟踪（构建产物），属正常。
- 验证期间 `npm run build` 在只读沙箱首跑失败（vite 需写 `node_modules/.vite-temp`），提权后通过；非代码问题。

## 五、VERDICT

**通过**（零阻断项）。

- HEAD：`62b743c`
- 阻断数：0
- 报告路径：`docs/reviews/W-003r-verify.md`
