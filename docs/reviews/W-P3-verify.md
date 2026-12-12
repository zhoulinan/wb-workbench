# W-P3 独立验证报告（verifier=codex，只读）

## 验证对象
- 分支：`zhoulinan/w-p3-pages` @ `87be01f`（worktree `C:/workspace/worktrees/wb-workbench/wb-workbench/w-p3-pages`，基线 main `3a783f9`）。
- 报告：`docs/reviews/W-P3-report.md`。
- 验证模式：**只读验证**，未修改任何实现代码；验证产生的临时脚本 `tools/_verify_dist.mjs` 已在验证后删除，截图覆盖已还原，工作树回到 clean（`git status` 空）。

## 结论

**VERDICT：通过**（L1/L2/L3 全部满足，约束与红线核对通过，无阻断项）。

## L1 静态（check / build / 三页产物）
- `npm run check`：退出码 0（`check wb-workbench: OK`）。
- `npm run build`：退出码 0（产物见下）。
- 三页构建产物齐全：`dist/index.html`（工作台）、`dist/home.html`（首页）、`dist/download.html`（下载页），并产出 `dist/data/vocab_banks/人教版PEP（小学）/pep.json` 数据。
- 注：build 有 `index` chunk > 500 kB 提示（three.js 沿用 W-003r 基线），非阻断。

## L2 逻辑（npm test 全绿 + 新增 pages.test.js）
- `npm test`：**833 passed, 0 failed, 0 file(s) failed**（12 个测试文件全绿）。
- `tests/pages.test.js`：**32 passed, 0 failed**，独立复跑确认（本验证者直接运行 `node tests/pages.test.js` 通过）。
  - 册次 6，顺序与简称 `三上,三下,四上,四下,五上,五下`，全称与词库一致，均属三/四/五年级。
  - 单元 36（6 册 × 6 单元），名称非空、册内唯一，跨册同名以源数据为准。
  - 单元名与词表条数与 `public/data/vocab_banks/人教版PEP（小学）/pep.json` 逐单元一致。
  - 页头统计：册次 6 / 单元 36 / 词表 423（本验证者独立读取 pep.json 复算：6 册、36 单元、423 词，一致）。
  - 导航：恰 3 个链接（home/index/download），active 态正确，无会员/注册/登录项。

## L3 运行态（截图 / 导航 / 下载页 / Console）
- 重新运行 `node tools/shoot-pages.mjs`：**5 张截图、12 项期望全过、zero console errors**（脚本自身输出确认）。
- 截图齐全：`docs/reviews/shots/W-P3-01-home.png`、`W-P3-02-download-collapsed.png`、`W-P3-03-download-expanded.png`、`W-P3-04-workbench.png`、`W-P3-05-nav-final-workbench.png`。
- 导航三向可达：`home→download→home→workbench→download→workbench` 实测通过；工作台含「首页」「课件下载」入口。
- 下载页：页头统计 6/36/423 正确，6 册、36 单元行，单元名非空；首册展开交互正常。
- 预览：弹出单文件离线课件（`#stage canvas` 就绪，12 词），复用导出拼装路径。
- **Console 零 Error 双验证**：
  - dev（vite dev server）：`shoot-pages.mjs` 期间 console/pageerror/http/requestfailed 全部为 0。
  - dist（重新 `npm run build` 后 vite preview 加载 index/home/download 三页）：console/pageerror/http 全部为 0。

## 约束核对
- 无会员/登录/注册/营销/MP4/多版本词库：新增页面与导航源码检索 `会员|登录|注册|MP4|营销` 仅命中注释与页脚说明文案（「纯前端实现，无需登录注册」），无功能入口、无多版本词库。
- `pep.json` 只读未改：`git diff main...HEAD` 对 `public/data/vocab_banks/人教版PEP（小学）/pep.json` 为空（零改动）。
- 导出 HTML 仍单文件自包含：`src/export/exporter.js` 复用 `assembleLessonHtml`，字体以 `?inline` 内联为 data URI、背景 DataURL 内联、`<style>` 内联；`tests/export.test.js`（31 项全绿）覆盖内联与注入防护。

## 红线核对
- `git diff --name-only main...HEAD` 与 `\.git/|orca\.yaml|docs/specs/W-00` 匹配数为 **0**：`.git/**`、`orca.yaml`、`docs/specs/W-00*.md` 均未改动。
- 修改文件均在授权范围（`src/**`、`index.html`、`home.html`、`download.html`、`tests/**`、`tools/**`、`docs/reviews/**`、`vite.config.js`）。

## 阻断清单
- 无阻断项。

## 残余/次要观察（非阻断）
1. 三上/三下均含「Unit 6 How many?」，源数据如此，如实呈现；册内单元名唯一。
2. 预览以新标签页打开 blob URL 课件；如需「另存为文件」可后续扩展，当前规格只要求预览。
3. `index` chunk 约 1.67 MB（含 three.js，>500KB 构建提示，沿用 W-003r 基线，不在 W-P3 范围）。
4. 规格中数据路径写作 `src/data/pep.json`，实际位于 `public/data/vocab_banks/人教版PEP（小学）/pep.json`（报告已注明为同一份数据），属规格笔误，不影响实现。

## 验证证据（本验证者实际执行）
- `npm run check` → 退出码 0。
- `npm run build` → 退出码 0，三页产物齐全。
- `npm test` → 833 通过 / 0 失败。
- `node tests/pages.test.js` → 32 通过 / 0 失败（独立复跑）。
- `node tools/shoot-pages.mjs` → 5 截图、12 期望全过、Console 零 Error。
- dist 预览三页 Console 零 Error（临时脚本验证后已删除）。
