# WB-Workbench：四宫格单词节拍闪读课件工作台（功能复刻）

复刻 wordbeat.cn 工作台的核心功能，原创实现，不复制其代码/素材/品牌。

## 基本信息
- 项目：W（wb-workbench）
- 任务编号：W-001-mvp
- 风险等级：R1
- 执行 Agent：待派发
- 独立验证 Agent：待派发（须与执行者不同）
- 合并方式：人工审批（owner 决策）

## 目标
单页 Web 应用（纯前端，Vite + 原生 JS/TS 均可，倾向轻量），三栏布局：

1. **左栏 · 单词录入**：
   - "按词库 / 自定义"两个 Tab；自定义支持粘贴"word 释义"逐行文本解析
   - 演示词库（内置 JSON，≥30 词，含音节信息）；词库目录结构兼容三层（stages→versions→books），数据文件放 public/data/vocab_banks/
   - 当前词序列表：词、释义、音节数、小节/拍数（≥3 音节 = 2小节·8拍，否则 1小节·4拍），可移除、可清空；上限 30 词
2. **中栏 · 课件预览 + 模板**：
   - 16:9 canvas（1920×1080 逻辑分辨率）节拍闪读渲染
   - 6 套主题模板：明亮舞台（浅色）、霓虹夜、水墨单色、海浪律动、霓虹网格、点阵实验室——每套含背景类型/网格/四宫格配色（男女声各一组）/默认 BGM 标识
   - 播放/暂停/停止/全屏；播放时按 bpm 闪读：bpm ∈ {90, 120, 140}，beatSec=60/bpm
   - 节拍调度：第 n 个词起始拍 = 前面所有词拍数之和；音节随机映射到四宫格 cell（0-3 洗牌取模）；领读/跟读交替（偶数拍 male、奇数拍 female 声）
   - 顶部词条 pills（当前词高亮）、标题 + 副标题渐变文字、"技术支持"署名可配置
3. **右栏 · 参数与操作**：
   - 课件标题（≤24 字）、背景图片上传（可选，盖在主题背景上，亮度压暗）
   - 播放速度（慢/常/快）、整体循环次数（1-5）、领读开关、跟读开关
   - 导出：**单文件离线 HTML**（内联全部 JS/CSS/词表/参数，Web Audio 节拍音效 + SpeechSynthesis 朗读，双击可离线播放）——本次核心交付
   - MP4 导出：本次只留按钮置灰 + tooltip"规划中"，不实现

## 授权范围
允许修改：
- src/、public/、tests/、tools/、index.html、package.json、vite 配置

禁止修改：
- AGENTS.md、CLAUDE.md、orca.yaml、.worktreeinclude、docs/specs（新增文件除外）

## 执行要求
- 必须在独立 Worktree 中执行。
- 代码全部原创；canvas 渲染、节拍引擎自研（可参考公开的 Web Audio API 文档）。
- 不调用 wordbeat.cn 的任何 API；TTS 用浏览器内置 SpeechSynthesis。
- 保留测试输出。

## 验收命令
- node tools/check.js
- npm run build（如引入构建）或直接以静态页可打开为准
- node tests/beat.test.js（节拍引擎单元测试：给定词表与 bpm，断言起始拍、时长、cell 分配合法）

## 证据要求
- 修改文件清单
- 验收命令输出
- 截图：预览页三栏布局 + 播放中某一帧
- 未完成项

## 交接格式
按 worker-report.template.md 输出。
