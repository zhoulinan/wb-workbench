# W-003 素材清单与来源（W-003r）

- 更新日期：2026-12-12
- 范围：播放画面预渲染舞台背景板、Andika 字体；不含词库数据与 BGM（沿用既有实现）。
- 原则：只使用可商用/可再分发素材；逐文件登记来源、许可证、抓取日期与生成方式；原始 GLB 不入库。

## 一、3D 套件：Grab3D · Cozy Studio & Stage Kit

- 套件页：https://grab3d.com/kits/cozy-studio-stage/
- 许可证：**CC0 1.0 Universal**（公共领域贡献，无需署名）：https://creativecommons.org/publicdomain/zero/1.0/
- 抓取日期：2026-12-11
- 使用方式：下载 GLB 到项目外临时目录后，仅保留本场景需要的 12 个模型到 `tools/stage-render/models/`（该目录已加入 `.gitignore`，原始文件不入库）；用 Three.js 重新布局、打光、调色，渲染为 1920×1080 背景板。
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
| Clapperboard | https://grab3d.com/models/props/clapperboard/ | https://grab3d.com/dl/clapperboard/clapperboard.glb | 608,300 B | 右侧讲台道具（夹板） |
| Director Chair | https://grab3d.com/models/furniture/director-chair/ | https://grab3d.com/dl/director-chair/director-chair.glb | 634,800 B | 左侧导演椅 |
| Podium | https://grab3d.com/models/furniture/podium/ | https://grab3d.com/dl/podium/podium.glb | 555,104 B | 右侧讲台 |
| Movie Camera | https://grab3d.com/models/electronics/movie-camera/ | https://grab3d.com/dl/movie-camera/movie-camera.glb | 2,432,428 B | 右侧摄影机 |
| Light Stand | https://grab3d.com/models/electronics/light-stand/ | https://grab3d.com/dl/light-stand/light-stand.glb | 1,064,132 B | 左侧灯架 |

奖牌（gold medal）为 Three.js 程序化几何（圆盘 + 环 + 缎带），不依赖额外模型。

逐模型页面 JSON-LD 均标注 `"license": "https://creativecommons.org/publicdomain/zero/1.0/"`（抓取日期 2026-12-11）。

## 二、渲染后的背景板（入库）

- 生成命令：`node tools/stage-render/render.mjs`（可加 `--probe` 输出数值探针）
- 生成环境：Three.js r187 + Playwright（本机 Chrome 158 或 bundled Chromium），1920×1080，ACES Filmic，曝光 1.05。
- 分层：`stage-*.webp` 为底板；`stage-*-fx.webp` 为带透明通道的光束/纸屑/尘埃层，播放时按“背景特效浓度”调透明度叠加。
- 生成日期：2026-12-12（明亮舞台二次修正：两侧/顶部补光，座椅蓝紫提亮，侧墙面光左蓝右灰，减弱暗角；霓虹夜/星空未重渲）

| 文件 | 主题 | 体积 | SHA-256 | 说明 |
|---|---|---|---|---|
| `src/assets/stage/stage-bright.webp` | 明亮舞台 | 176,062 B | `daa3f6496746dbc6c297230bf901a6d2eadd31132bcff3bcc2f876a7409e5942` | 明亮蓝紫剧场、冷白幕布、两侧补光、奖牌/夹板/讲台/摄影机 |
| `src/assets/stage/stage-bright-fx.webp` | 明亮舞台 | 178,232 B | `dbeef45eb6b8bf6927226d649cbc10610999765c97d2a1d5c85d2313fcf288fb` | 冷白光束 + 彩屑 + 尘埃 |
| `src/assets/stage/stage-neon.webp` | 霓虹夜 | 159,140 B | `38b069a2693535cf568488cb1f6ec94314be3962514a7023fcb601269867b658` | 深蓝/品红舞台 |
| `src/assets/stage/stage-neon-fx.webp` | 霓虹夜 | 152,184 B | `2fac792eb4aec68890bf9015cc8dfba6d631a8abff5830c826ab4082b2d92f73` | 品红/青色光束 |
| `src/assets/stage/stage-starry.webp` | 星空单色 | 166,508 B | `ec22bfe363f6ffee51f7175494a39ed69c8949e1e6b70764cb4c637566c2eb3d` | 冷蓝灰单色舞台 + 星点 |
| `src/assets/stage/stage-starry-fx.webp` | 星空单色 | 166,782 B | `98461268a7ec0b4e89bc4c115bdba38b84c3966f220b86663850d0f01d892e03` | 星点/尘埃层 |

渲染参数（可在 `tools/stage-render/scene.mjs` 主题表核对）：

- 相机：Perspective 39°，位置 (0, 5.2, 24)，看向 (0, 4.6, -6)
- 灯光：冷色 key/fill/rim 聚光 + 前向补光 + 座椅洗光；明亮舞台另加左右侧墙聚光、侧席点光与侧墙加色 wash（左蓝紫、右冷灰，半径 0.46W）；`ACESFilmicToneMapping`，曝光 1.05
- 后处理：UnrealBloom（明亮舞台 0.26 / 霓虹夜 0.55 / 星空 0.30）+ 轻暗角（明亮舞台暗角强度 ×0.5）+ 轻颗粒
- 调色：GLB 贴图先转灰度，再按主题乘色（座椅蓝紫、幕布冷白、舞台浅蓝紫），避免原模型的暖绿偏色
- 背景板体积预算：≤400 KB/张（当前最大 178,232 B ≈174 KB）

## 三、字体：Andika

- 文件：`src/assets/fonts/Andika-{Regular,RegularExt,Bold,BoldExt}.woff2`
- 许可证：**SIL Open Font License 1.1**，许可证全文见 `src/assets/fonts/OFL.txt`
- 上游：SIL International · Andika（https://software.sil.org/andika/）
- 引入日期：2026-12-11（自 W-003-p1 分支引入，沿用其 latin / latin-ext 子集）
- 用途：英文单词/词条/标题；单层 a/g 为 owner 指定保留特征。中文使用系统黑体，不随包分发。
- 字重：单词/词条使用 700（Andika Bold），浏览器内 `document.fonts.check('700 100px Andika')` 为 true 且 700 face 状态 loaded；未使用合成假粗体。

## 四、参考帧（仅验收证据，不入产品）

以下截图来自既有验证材料，仅用于并排比对，不作为背景或界面素材：

- `docs/reviews/W-003-P2-verify-reference-workbench.png`（工作台参考帧；本轮取其预览区作舞台/词条/控件对照）
- `docs/reviews/W-003-P2-verify-reference-demo.png`（原站空状态 0/0，未用于构图对照）
- `docs/reviews/W-001r-shot-origin-*.png`

## 五、禁止项自查

- 未下载、未截取、未复用 wordbeat.cn 的代码、样式、字体、素材、品牌名或 API 数据。
- 未引入许可证不明确的素材；未入库原始 GLB 与第三方 2D 背景图。
- 所有新增二进制素材均在上表登记来源与许可证。
