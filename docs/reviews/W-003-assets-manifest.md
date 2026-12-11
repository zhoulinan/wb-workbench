# W-003 素材清单与来源（W-003r）

- 更新日期：2026-12-11
- 范围：播放画面预渲染舞台背景板、Andika 字体；不含词库数据与 BGM（沿用既有实现）。
- 原则：只使用可商用/可再分发素材；逐文件登记来源、许可证、抓取日期与生成方式；原始 GLB 不入库。

## 一、3D 套件：Grab3D · Cozy Studio & Stage Kit

- 套件页：https://grab3d.com/kits/cozy-studio-stage/
- 许可证：**CC0 1.0 Universal**（公共领域贡献，无需署名）：https://creativecommons.org/publicdomain/zero/1.0/
- 抓取日期：2026-12-11
- 使用方式：下载 GLB 到项目外临时目录后，仅保留本场景需要的 7 个模型到 `tools/stage-render/models/`（该目录已加入 `.gitignore`，原始文件不入库）；用 Three.js 重新布局、打光、调色，渲染为 1920×1080 背景板。
- 未使用原站（wordbeat.cn）任何素材/截帧作为背景。

| 模型 | 模型页 | GLB 下载地址 | 文件大小 | 用途 |
|---|---|---|---|---|
| Theater Stage | https://grab3d.com/models/buildings/theater-stage/ | https://grab3d.com/dl/theater-stage/theater-stage.glb | 2,390,132 B | 舞台主体/拱门/幕布基底 |
| Stage Curtain | https://grab3d.com/models/props/stage-curtain/ | https://grab3d.com/dl/stage-curtain/stage-curtain.glb | 3,161,624 B | 左右侧幕 |
| Cinema Seat | https://grab3d.com/models/furniture/cinema-seat/ | https://grab3d.com/dl/cinema-seat/cinema-seat.glb | 1,688,884 B | 观众席（蓝紫调色） |
| Spotlight | https://grab3d.com/models/electronics/spotlight/ | https://grab3d.com/dl/spotlight/spotlight.glb | 1,483,256 B | 灯架灯具 |
| Stage Light | https://grab3d.com/models/electronics/stage-light/ | https://grab3d.com/dl/stage-light/stage-light.glb | 1,130,240 B | 舞台灯 |
| Stage Truss | https://grab3d.com/models/props/stage-truss/ | https://grab3d.com/dl/stage-truss/stage-truss.glb | 746,332 B | 顶部桁架 |
| Red Carpet | https://grab3d.com/models/props/red-carpet/ | https://grab3d.com/dl/red-carpet/red-carpet.glb | 1,960,768 B | 通道/隔离带（调成冷色） |

逐模型页面 JSON-LD 均标注 `"license": "https://creativecommons.org/publicdomain/zero/1.0/"`（抓取日期 2026-12-11）。

## 二、渲染后的背景板（入库）

- 生成命令：`node tools/stage-render/render.mjs`
- 生成环境：Three.js r187 + Playwright（本机 Chrome 158 或 bundled Chromium），1920×1080，ACES Filmic，曝光 1.0。
- 分层：`stage-*.webp` 为底板；`stage-*-fx.webp` 为带透明通道的光束/纸屑/尘埃层，播放时按“背景特效浓度”调透明度叠加。
- 抓取/生成日期：2026-12-11

| 文件 | 主题 | 体积 | SHA-256 | 说明 |
|---|---|---|---|---|
| `src/assets/stage/stage-bright.webp` | 明亮舞台 | 161,950 B | `3d8e0d3b3606cce2428bd923e9b4e9fe22f05f594be8f75e1b2c42fce03df9d3` | 蓝紫座椅、冷白幕布、深蓝背景 |
| `src/assets/stage/stage-bright-fx.webp` | 明亮舞台 | 166,038 B | `2897385b0b0688d12ab2af4a2a5bdf5f4c55104344e83330fe32eda5e30a5c88` | 冷白光束 + 彩屑 + 尘埃 |
| `stage-neon.webp` / `stage-neon-fx.webp` | 霓虹夜 | 待生成（门禁通过后） | — | 深蓝/品红 |
| `stage-starry.webp` / `stage-starry-fx.webp` | 星空单色 | 待生成（门禁通过后） | — | 单色星空 |

渲染参数（可在 `tools/stage-render/scene.mjs` 主题表核对）：

- 相机：Perspective 39°，位置 (0, 5.2, 24)，看向 (0, 4.6, -6)
- 灯光：冷色 key/fill/rim 聚光 + 前向补光 + 座椅洗光；`ACESFilmicToneMapping`
- 后处理：UnrealBloom（明亮舞台 0.38 / 霓虹夜 0.72 / 星空 0.34）+ 暗角 + 轻颗粒
- 调色：GLB 贴图经 hue-rotate/saturate/brightness 滤镜重染色；座椅蓝紫、幕布冷白、通道冷色
- 背景板体积预算：≤400 KB/张（当前明亮舞台底板 158 KB、光效层 162 KB）

## 三、字体：Andika

- 文件：`src/assets/fonts/Andika-{Regular,RegularExt,Bold,BoldExt}.woff2`
- 许可证：**SIL Open Font License 1.1**，许可证全文见 `src/assets/fonts/OFL.txt`
- 上游：SIL International · Andika（https://software.sil.org/andika/）
- 引入日期：2026-12-11（自 W-003-p1 分支引入，沿用其 latin / latin-ext 子集）
- 用途：英文单词/词条/标题；单层 a/g 为 owner 指定保留特征。中文使用系统黑体，不随包分发。

## 四、参考帧（仅验收证据，不入产品）

以下截图来自既有验证材料，仅用于并排比对，不作为背景或界面素材：

- `docs/reviews/W-003-P2-verify-reference-demo.png`
- `docs/reviews/W-003-P2-verify-reference-workbench.png`
- `docs/reviews/W-001r-shot-origin-*.png`

## 五、禁止项自查

- 未下载、未截取、未复用 wordbeat.cn 的代码、样式、字体、素材、品牌名或 API 数据。
- 未引入许可证不明确的素材；未入库原始 GLB 与第三方 2D 背景图。
- 所有新增二进制素材均在上表登记来源与许可证。
