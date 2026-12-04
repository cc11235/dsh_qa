# Changelog

## 0.3.1 — 2026-12-04

### 中文

#### 修复

- 只读 / 调试命令（`tail`、`cat`、`grep`、`git log` 等）的失败不再登记为缺陷；即使日志内容包含 `Traceback`、`RuntimeError` 与源码位置，也只说明 DSH 在调试或查看日志。

#### 验证

- `npm test`：257 个测试通过。

### English

#### Fixed

- Failures of read-only/debug commands (`tail`, `cat`, `grep`, `git log`, …) no longer create defects; a `Traceback`/`RuntimeError` with source locations in that output only means DSH was debugging or reading logs.

#### Verification

- `npm test`: 257 tests passed.

## 0.3.0 — 2026-12-02

### 中文

#### 新增

- 用户消息登记方式可配置：默认仅模型决策（`qa_from_user_report`），可选强症状候选（进入「待确认」）或规则自动登记（旧行为）；未分类消息在 `qa_list_bugs` 待办摘要与面板横幅提示。无需每轮分类：只有疑似缺陷的消息才会提示，闲聊、确认、指令、需求与提问不产生提醒，且只保留最近一条候选。

#### 修复

- 结构化文档（PRD、调研笔记、方案）不再被按行拆成多条用户缺陷；含直接故障描述或错误堆栈的长文仍按缺陷处理。

#### 验证

- `npm test`：256 个测试通过。

### English

#### Added

- User-report registration mode: model-driven by default (`qa_from_user_report`), with strong-symptom candidates (enter `Pending`) or legacy rules as options; unclassified messages appear as pending reminders in `qa_list_bugs` and as a panel banner. No per-turn classification: only messages that look like defects raise a reminder, and only the latest one waits.

#### Fixed

- Structured documents (PRDs, research notes, plans) are treated as requirements and are no longer split into user defects; text carrying a direct symptom or an error trace still counts.

#### Verification

- `npm test`: 256 tests passed.

## 0.2.3 — 2026-12-02

### 中文

#### 新增

- 同类静音：自动捕获的缺陷可静音同类 30 天，命中只计数、不新建缺陷，到期自动恢复；致命缺陷不可静音；顶部「静音规则」可查看与解除。
- 延迟关闭（策略 B）：模型 `verified:true` 先进入「待验证」，24 小时无人工操作后自动关闭；致命缺陷需人工确认；期间任何人工操作都会取消计时。
- 状态撤销：详情页可撤销上次状态变更，撤销记录写入状态历史。
- 待办摘要：`qa_list_bugs` 返回未分诊、待验证、自动关闭、致命、超期和停滞摘要，推动模型主动处理。
- 批量删除：只允许「已忽略 / 重复」，删除前自动备份，并在追踪动态记录一条汇总。
- 清理入口：顶部「清理」按项目清理已忽略超过 30 天或重复项；已关闭缺陷保留，用于趋势与回归判断。
- 修复完成判定：按证据分级推进缺陷（复跑通过 / Git 提交 / 编辑后检查通过 / 模型声明 / 超时无证据），每级带独立观察窗口，待验证队列到期自动排空；致命缺陷始终人工确认。
- 面板设置（标题旁齿轮按钮）：可配置各级观察窗口、修复中停滞转待验证小时、待验证预警条数、弱证据是否自动关闭、是否捕获日常命令失败与 QA 模式时长，保存于数据文件，重启后保留。

#### 改进

- 追踪动态显示操作者，并支持按模型 / 人工 / 规则筛选。
- 模型验证通过不再直接关闭，关闭前保留人工观测窗口。
- 自动关闭在下次加载或每 5 分钟巡检时执行，并写入「自动关闭」证据。
- 单条删除、批量删除和清理都会先生成数据备份，并清理合并关系中的悬空引用。
- 捕获口径：日常开发中 DSH 自己跑构建/测试/运行的失败不再登记为缺陷，只记录功能缺陷、用户要求做 QA 以及全面测试中发现的问题；设置页可开关「捕获开发过程中的命令失败」，并配置 QA 模式持续时长。
- 看板每一列列头新增「全选本列」复选框，可单独选中某个状态的全部缺陷；原有的「全选当前看板」保留。
- 安全：面板 API 的 URL 解析改用 `localhost` 基址（仅解析、不发请求），回环地址与主机允许列表集中为常量并注明用途；补充非回环地址、跨站请求与非法 Host 的拒绝用例。
- 打包规范：bundle patch 合并为单个 `cordis.patch.yml`（`dsh.bundle.patch` 使用字符串形式），移除 `private` 并补充 `repository` / `homepage` / `bugs` 元数据，许可证文件补齐行尾换行，便于社区目录校验通过。
- 归档：已关闭 / 已忽略超过默认 30 天自动归档，也可手动归档；列表新增「已归档」筛选与批量恢复。归档不删除记录，导出与备份仍包含全部数据，归档项不计入看板、统计与待办。

#### 修复

- 子会话（subagent）的委派文本不再被登记为用户反馈，子会话内的工具失败也不再进入看板。
- 用户再次反馈命中「重复」或「无法复现」记录时会重开为「待修复」；重复项已合并时记到主缺陷。
- 多个实例共用同一数据文件时加文件锁并合并对方记录，避免后写覆盖先写；无法解析的数据文件改名为 `data.json.corrupt-*` 保留。
- 拒绝未知状态时不再留下部分字段修改；清理入口的「全部项目」与「未归类」不再混淆。
- 详情页编辑后保存不再清空负责人、优先级、截止日期、版本和标签；导出失败会提示错误而不是假成功。
- 助手修复表述不再把问句当结论；`verified` 进入「待验证」并走 24 小时观察窗；历史回填遵守 `captureAssistant` 开关。
- 运行命令的通用异常（`Error:`、`ValueError`、`ECONNREFUSED` 等）可被识别，`node_modules` 堆栈不再算项目缺陷。
- 归档主缺陷时同时归档其合并出的重复项，避免出现指向隐藏主缺陷的可见记录。
- 已归档记录不再吸收同签名的工具失败，复现时新建记录。
- 多实例合并时保留归档标记，并发编辑不会让已归档记录重新回到看板。

#### 验证

- `npm test`：256 个测试通过。

### English

#### Added

- Signature muting: mute matching automatic failures for 30 days; hits are counted instead of creating defects, and capture resumes at expiry. Blockers cannot be muted; the rule dialog lists and removes rules.
- Quiet close (policy B): model `verified:true` enters `Verify` and closes after 24 hours without human action; blockers wait for human confirmation, and any human action cancels the timer.
- Status undo in the defect drawer, recorded in the history.
- Pending summary in `qa_list_bugs` covering untriaged, pending verification, scheduled closes, blockers, overdue and stalled defects.
- Bulk delete for ignored and duplicate defects, with an automatic backup and one summary activity entry.
- Cleanup dialog for ignored defects older than 30 days and duplicates, scoped to the current project; closed defects stay.
- Fix-completion verdict: evidence levels (rerun pass / Git commit / post-edit check / model claim / timeout) each carry their own observation window, so the verify queue always drains; blockers always wait for a human.
- Panel settings (gear beside the panel title): configure observation windows, stale-progress hours, verify-queue warning count, weak-evidence auto close, failure capture and QA-mode hours; stored in the data file and kept across restarts.

#### Changed

- The activity feed shows the actor and filters by model / human / rule.
- Model verification no longer closes immediately; a human observation window is preserved.
- Auto-close runs on load or the 5-minute sweep and records `auto-close` evidence.
- Single delete, bulk delete and cleanup back up the data file first and prune dangling merge links.
- Capture policy: build/test/run failures from ordinary development no longer create defects; only functional defects, user-requested QA and comprehensive-test findings are recorded. The settings page toggles failure capture and sets how long a QA request stays active.
- Each board column header now has a select-column checkbox, so one column can be selected in one click; the board-wide select-all remains.
- Security: the panel API parses request URLs against a `localhost` base (parsing only, no request), and the loopback address/host allowlists live in documented constants; tests cover rejection of non-loopback addresses, cross-site requests and foreign hosts.
- Archive: closed/ignored defects are archived after 30 quiet days by default (or manually); the list gains an archived filter and bulk restore. Archiving never deletes records, export and backups keep everything, and archived items are excluded from the board, stats and pending work.

#### Fixed

- Delegated subagent prompts are no longer recorded as user reports, and tool failures inside subagent sessions stay out of the board.
- A fresh user report reopens a `Duplicate` or `Cannot reproduce` record as `Open`; merged duplicates forward the report to their master.
- Instances sharing one data file take a file lock and merge each other's records instead of overwriting them; an unparsable data file is kept as `data.json.corrupt-*`.
- Rejecting an unknown status no longer leaves partial field changes behind; the cleanup dialog no longer confuses "All projects" with "Unclassified".
- Saving the drawer after editing keeps assignee, priority, due date, versions and tags; a failed export reports the error instead of claiming success.
- Assistant fix statements are no longer inferred from questions, `verified` enters `Verify` with the 24-hour window, and backfill obeys `captureAssistant`.
- Generic runtime exceptions (`Error:`, `ValueError`, `ECONNREFUSED`, …) are recognized, while `node_modules` stack frames no longer count as project defects.
- Archiving a merged master now archives its merged duplicates too, so no visible duplicate points at a hidden master.
- Archived records no longer absorb same-signature tool failures; a recurrence creates a new record.
- The multi-instance merge keeps the archived flag, so a concurrent edit cannot bring an archived record back onto the board.

#### Verification

- `npm test`: 256 tests passed.

## 0.2.2 - 2026-11-27

### 中文

- 负责人优先使用已登录的 DSH 账号显示名，未登录、读取失败或超时回退系统用户名。
- 当前用户账号解析增加超时保护，避免账号服务拖慢插件激活。
- 历史数据中的旧系统用户名会迁移为 DSH 账号名；为空时继续按来源补齐。
- 保留 `currentUser` 强制覆盖和显式负责人优先。

### English

- Prefer the signed-in DSH account display name for the current user, falling back to the OS username when signed out, failed or timed out.
- Add a timeout to account-name resolution so the account service cannot delay plugin activation.
- Migrate legacy system-name assignees to the DSH account name; empty assignees remain filled by source.
- Keep the `currentUser` override and explicit-assignee precedence.

## 0.2.1 - 2026-11-27

### 中文

- 负责人默认规则：`auto` / `agent` 来源为 `bot`，`user` / `manual` 来源为当前用户账号。
- 当前用户账号默认取操作系统用户名，可用 `currentUser` 配置覆盖。
- 启动时为历史空负责人按来源补齐；合并重复项时主缺陷为空则继承重复项负责人。
- 面板状态返回 `currentUser`，负责人标签将 `bot` 显示为「机器人」。

### English

- Default assignees: `auto`/`agent` sources use `bot`; `user`/`manual` sources use the current user account.
- The current user account defaults to the OS username and can be overridden with `currentUser`.
- Empty historical assignees are filled by source at startup; merging lets an empty master inherit the duplicate’s assignee.
- Panel state exposes `currentUser`, and the `bot` assignee renders as “机器人”.

## 0.2.0 - 2026-11-27

### 中文

#### 新增

- 验证闭环：记录验证命令、输出摘要和结果；验证通过关闭、验证未通过回到修复中、无法复现进入终态。
- 重复合并：把重复缺陷合并到主缺陷，保留原记录、证据、备注、出现次数和重复关系。
- 负责人、优先级、截止日期、发现/修复版本和标签，可编辑、筛选和展示。
- 本地保存筛选视图。
- JSON / CSV / Markdown 导出，JSON 导入前自动备份，保留最近 7 份备份。

#### 验证

- `npm test`：198 个单元/API 测试通过。
- 新增验证、合并、导入导出、备份和字段持久化测试。

### English

#### Added

- Verification loop with command/output summary and outcomes: pass closes, fail returns to progress, cannot-reproduce is terminal.
- Duplicate merging into a master defect while preserving records, evidence, notes, occurrence and duplicate links.
- Owner, priority, due date, found/fix version and tags, editable, filterable and visible on cards/lists.
- Locally saved filter views.
- JSON/CSV/Markdown export, JSON import with automatic backup and seven retained backup copies.

#### Verification

- `npm test`: 198 unit/API tests passed.
- Added verification, merge, export/import, backup and field persistence tests.

## 0.1.0 - 2026-11-27

### 中文

#### 新增

- 自动捕获构建、测试、类型检查、运行失败和用户反馈的实际缺陷。
- 用户消息分类：bug / feature / question；混合消息通过 `items[]` 拆分。
- 6 个 Agent 工具：`qa_from_user_report`、`qa_capture`、`qa_begin_fix`、`qa_mark_fixed`、`qa_list_bugs`、`qa_backfill_sessions`。
- 看板、缺陷列表、日历、追踪动态、批量解决 / 忽略 / 标记待验证。
- 已关闭缺陷从看板隐藏，可从「已关闭 N 条」进入列表查看。
- Git `fix(scope): ...` 提交解析、SHA/scope/message 提取和缺陷关联。
- 功能模块推断：代码路径、用户措辞、修复位置回填和 Git scope。
- 「编码与缺陷追踪」Agent 预设（`coding-qa`）。
- `qa-defect-tracking` skill，覆盖分类、拆分、关联、状态流转和反模式。

#### 改进

- 助手文本自动提取默认关闭，减少需求清单和状态图例误报。
- 自动「已修复」匹配要求相似度 ≥ 0.3，取消“最近一条”兜底，避免误关。
- 状态工具统一支持 `id / title / query / latest`；`qa_list_bugs` 支持关键词。
- 工具精简为 6 个核心入口，降低相似工具之间的选择歧义。
- 统一 LF 换行，增加 `.gitignore`、`npm test` 和完整 README。

#### 验证

- `npm test`：190 个单元/集成测试通过。
- `node --check`：`index.js`、`client.js`、`lib/*.js`、`test/*.js` 通过。
- `git diff --check`：通过。

### English

#### Added

- Automatic capture for failed builds, tests, type checks, runtime commands and user-reported defects.
- User-message classification into bug, feature or question, with `items[]` splitting for mixed messages.
- Six Agent tools: `qa_from_user_report`, `qa_capture`, `qa_begin_fix`, `qa_mark_fixed`, `qa_list_bugs` and `qa_backfill_sessions`.
- Kanban board, defect list, calendar, activity feed and bulk close/ignore/verify actions.
- Closed defects leave the board and remain available through the “closed N” list link.
- Git `fix(scope): ...` parsing with SHA/scope/message extraction and defect linking.
- Module inference from code paths, user wording, fix locations and Git scope.
- Optional `coding-qa` Agent preset.
- `qa-defect-tracking` skill covering classification, splitting, linking, status transitions and anti-patterns.

#### Changed

- Assistant-text extraction is disabled by default to reduce false positives from requirement lists and status legends.
- Automatic “fixed” matching requires similarity ≥ 0.3 and no longer falls back to the most recent defect.
- Status tools accept `id / title / query / latest`; `qa_list_bugs` supports keyword search.
- Tool surface reduced to six core entries to avoid selection ambiguity.
- Normalized line endings, added `.gitignore`, `npm test` and complete README files.

#### Verification

- `npm test`: 190 unit and integration tests passed.
- `node --check`: `index.js`, `client.js`, `lib/*.js` and `test/*.js` passed.
- `git diff --check`: passed.