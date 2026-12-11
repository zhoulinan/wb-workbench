# W-002 规格：补全 PEP 词库剩余单元

## 基本信息
- 项目：W（wb-workbench）
- 任务编号：W-002
- 风险等级：R0（数据补全，简化快车道）
- 执行 Agent：pi（executor）
- 独立验证 Agent：codex（verifier，须与 executor 不同）
- 合并方式：门禁通过后合并 main，事后报备 owner

## 目标
把 `public/data/vocab_banks/人教版PEP（小学）/pep.json` 中 **29 个空单元**补全为真实人教版 PEP 词表。当前 6 册共 36 单元，仅 7 个单元有词，29 个单元 `words` 为空数组。

## 数据格式（必须严格保持）
文件结构：`grades → 年级 → books → 册 → units[] → { name, words[] }`。
每个词对象字段：
- `word`（必填，英文词/短语）
- `phonetic`（必填，国际音标，如 `/ˈruːlə(r)/`）
- `meaning`（必填，中文释义）
- `syllables`（可选，仅多音节词显式标注整数音节数，如 eraser=3；引擎对未标注词按规则近似估算）

参照已填单元（如三年级上册 Unit 1、四年级上册 Unit 1）的字段风格与详略程度。

## 29 个待补单元清单
- 三年级上册：Unit 4 We love animals / Unit 5 Let's eat! / Unit 6 How many?
- 三年级下册：Unit 1 Welcome back to school! / Unit 2 My family / Unit 3 At the zoo / Unit 4 Where is my car? / Unit 5 Do you like pears? / Unit 6 How many?
- 四年级上册：Unit 3 My friends / Unit 4 My home / Unit 5 Dinner's ready / Unit 6 Meet my family!
- 四年级下册：Unit 1 My school / Unit 2 What time is it? / Unit 3 Weather / Unit 4 At the farm / Unit 5 My clothes / Unit 6 Shopping
- 五年级上册：Unit 3 What would you like? / Unit 4 What can you do? / Unit 5 There is a big bed / Unit 6 In a nature park
- 五年级下册：Unit 1 My day / Unit 2 My favourite season / Unit 3 My school calendar / Unit 4 When is Easter? / Unit 5 Whose dog is it? / Unit 6 Work quietly!

## 内容要求
1. 使用**真实人教版 PEP 小学英语三/四/五年级**对应单元的核心词汇，不得编造、不得用占位词、不得跨单元复制凑数。
2. 每单元补齐该单元主要生词，数量参照已填单元（约 8–15 词/单元）。
3. 音标与释义准确；多音节词（≥3 音节）显式标注 `syllables`。
4. 保持 `name` 字段原样，只填 `words` 数组。不得改动已填的 7 个单元、不得改动文件结构或其他字段。
5. 词库仅限人教版 PEP 小学三/四/五年级——不得引入其他版本、其他学段。

## 授权范围
- 允许修改：仅 `public/data/vocab_banks/人教版PEP（小学）/pep.json`
- 禁止修改：src/、tests/、tools/、index.html、package.json、AGENTS.md、CLAUDE.md、orca.yaml、docs/specs、docs/reviews/ 历史报告
- 禁止：合并 main、调用外部 API、复制任何第三方站点数据

## 验收命令（executor 自跑并留输出）
1. `node tools/check.js`
2. `node tests/beat.test.js`（161 项回归，确认词库结构兼容）
3. 新增/自写一次性校验脚本（可放 `.local/`，不进 Git）：解析 pep.json，断言 36 单元全部 `words.length > 0`，断言无重复词、字段齐全（word/phonetic/meaning 非空）
4. 无头浏览器或人工抽查：三级联动任选 2–3 个原空单元，确认"加入词表"能正确显示词与音节拍数标注

## 交付物
- 修改后的 pep.json（工作树提交到新分支，不合并 main）
- 报告：`docs/reviews/W-002-report.md`，含修改单元数、总词数、验收命令输出、抽样单元词表、自写校验脚本结果与残余说明
- 明确声明：词表来源与准确性依据（教材词汇），未引入非 PEP 内容

## 证据要求与验收门
- executor 完成后由 coordinator 抽查词表准确性与结构完整性
- 独立 verifier（codex）复跑验收命令、逐单元核对词表非空、红线合规（无第三方数据/无结构破坏/已填单元未被改动）
- 门禁通过后合并 main，清理 worktree，写 workspace-events.jsonl
