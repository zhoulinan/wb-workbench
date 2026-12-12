# W-P3 完成报告（首页 + 课件下载页含导航）

## 状态

- **完成**（M1 页面与导航 / M2 首页 / M3 下载页 / M4 视觉与门禁）
- 分支：`zhoulinan/w-p3-pages`（基于 main `3a783f9`，未合并、未 push，等待 codex 独立验证与 owner 验收）
- L1/L2/L3 全部通过；三页截图见 `docs/reviews/shots/W-P3-*.png`

## 修改文件

### 新增页面与共享层
- `home.html` / `download.html`：多 HTML entry（Vite `rollupOptions.input` 三入口），产物可独立访问，`index.html` 仍为默认工作台入口。
- `src/pages/home.js`：首页——hero 标语（原创文案「让单词跟着节拍闪动」）+ 三步说明（选词→预览→出片）+ 四特性卡（节拍闪读 / 教材词库（PEP 小学三四五年级）/ 6 套模板 / 离线 HTML 导出）+ 单 CTA「进入工作台」；无会员/注册/营销语。
- `src/pages/download.js`：课件下载页——页头统计（册次 6 / 单元 36 / 词表 423）、按册次分组（`<details>` 展开/收起，两级：册次→单元）、单元行动作「预览」（`buildStandaloneHtml` 生成该单元单文件离线课件、新标签页打开，复用导出能力不新造播放链路）与「去工作台自制」；无登录/会员。
- `src/site/bank.js`（新增）：词库浏览纯函数层（册次排序/简称/统计），node 与浏览器共用，测试可直测。
- `src/site/nav.js`（新增）：三页共享导航条（首页/工作台/课件下载），active 态高亮。

### 修改（最小侵入）
- `src/main.js`：仅在工作台 header 后插入共享导航条（含返回首页/去下载入口）；渲染层/工作台主体零改动。
- `src/style.css`：追加 W-P3 页面与导航样式（沿用 W-003r 视觉 token：`--accent`/`--panel`/`--border`；无营销渐变）。
- `vite.config.js`：多入口构建配置。
- `tests/pages.test.js`（新增）：下载页数据与导航单测。
- `tools/shoot-pages.mjs`（新增）：三页截图 + 导航三向可达 + 展开/收起 + 预览弹窗 + Console 零 Error 的 L3 验收脚本。

### 未改动（符合约束）
- `src/data/pep.json`：实际词库位于 `public/data/vocab_banks/人教版PEP（小学）/pep.json`（规格中的 `src/data/pep.json` 指同一份数据），**只读引用**，零改动。
- 节奏引擎、W-003r 渲染层与导出拼装逻辑：零改动；导出仍为单文件自包含 HTML（预览弹窗即导出产物验证）。

## 验证命令与结果

```bash
npm run check    # check wb-workbench: OK（退出码 0）
npm test         # TOTAL: 833 passed, 0 failed, 0 file(s) failed
npm run build    # 成功；dist/ 产出 index.html、home.html、download.html 三页及 data/vocab_banks 数据
node tools/shoot-pages.mjs   # 5 张 1920×1080 截图 + 12 项期望全过 + Console/pageerror/网络错误 0
```

- L1：check/build 退出码 0；三页构建产物齐全（`dist/*.html` + `dist/data/vocab_banks/…/pep.json`）。
- L2：833 通过（含新增 `pages.test.js` 32 项：36 单元与 pep.json 逐单元一致、单元名非空、6 册顺序与简称、导航三链接与 active 态、无会员/注册项）。
- L3：三页截图；导航三向可达（home→download→home→workbench→download→workbench，Playwright 实测）；下载页首册展开/收起交互；预览弹窗打开 12 词离线课件（`#stage canvas` 就绪）；Console 零 Error（dev 与 dist preview 双验证）。

## 截图（docs/reviews/shots/）

- `W-P3-01-home.png`：首页（hero + 单 CTA + 三步 + 四卡）
- `W-P3-02-download-collapsed.png`：下载页收起态（页头统计 6/36/423 + 六册卡片）
- `W-P3-03-download-expanded.png`：首册展开（单元列表 + 预览/去工作台自制）
- `W-P3-04-workbench.png`：工作台（含导航条与首页/下载入口）
- `W-P3-05-nav-final-workbench.png`：导航三向走查结束态

对照说明：沿用 W-003r 视觉语言（明亮舞台色系、白底卡片、accent 蓝），与原站两页的信息层级对应关系为——首页 hero/特性卡结构同原站但文案全部自写、单 CTA；下载页层级由原站「学段×版本×册次×单元」收窄为「册次→单元」两级（以规格 W 约束裁剪，不做深层嵌套）。已在 `W-P3-01/02` 截图中逐项核对区块。

## 残余差距（如实列出）

- 无阻断项。次要观察：
  1. 三上/三下均含「Unit 6 How many?」（源数据如此，如实呈现；册内单元名唯一）。
  2. 预览以新标签页打开 blob URL 课件（与导出产物同一拼装路径）；如需「另存为文件」下载，可后续在按钮上扩展，当前规格只要求「预览」。
  3. `index` chunk 1.67MB（含 three.js，>500KB 构建提示，沿用 W-003r 基线状态，未在本次范围内优化）。

## 交接

- 等待 codex 独立验证与 owner 验收；本分支不开 GitHub PR，不合并、不 push。
