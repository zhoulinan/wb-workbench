# WB-Workbench 项目协作规则

## 项目身份
- 项目 ID：W
- 项目名：wb-workbench
- 主仓：C:\workspace\projects\wb-workbench
- Worktree 根：C:\workspace\worktrees\wb-workbench
- 目标：复刻四宫格单词节拍闪读课件工作台（功能原创实现，不复制第三方代码与素材）

## 目录职责
- docs/specs：任务规格
- docs/reviews：验证报告与复盘
- src：源码
- public：静态资源与词库数据（public/data/vocab_banks）
- tests：测试
- tools：项目检查脚本
- .shared：跨 Worktree 共享，不进 Git
- .local：本机状态，不共享

## 必跑命令
- 检查：node tools/check.js

## 技术约束
- 纯前端优先：预览与 HTML 导出在浏览器端完成，不依赖自建后端。
- TTS 使用浏览器内置 SpeechSynthesis，本地合成，不调用第三方付费 API。
- 词库数据自备：内置演示词表，支持自定义粘贴；词库结构兼容 vocab_banks 三层结构（学段→版本→册→单元）。
- 导出课件为单文件离线 HTML。

## 红线
- main 只接收合并。
- 一个任务一个 Worktree。
- 执行者不得担任验证者。
- 密钥不得写入仓库。
- 不得复制 wordbeat.cn 的代码、样式资源、品牌名、素材或调用其 API。
