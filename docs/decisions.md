# 决策记录

只记"选了一条路、放弃了另一条"的决定。每条都要能回答**什么情况下我们会翻案**——没有重审触发的决定，要么是物理事实，要么是习惯。

写法：`决定` 一句话；`替代方案` 是当时真实考虑过的；`重审触发` 必须是可观察的信号（数字、报错、上游变动），不能是"觉得不合适"。

| 日期 | 决定 | 替代方案 | 何时重审 |
|---|---|---|---|
| 2026-12-11 | 只做渲染层：`renderCall/renderResult`，不改工具定义、不重注册、不改参数 | 重注册内置工具以挂渲染器；给 schema 加 `displaySummary` 字段 | Pi 提供公开的"显示元数据"API，且不会增加模型输入；否则不翻案 |
| 2026-12-11 | 不做 intent，折叠标题只从已有参数/结果推导 | 模型在工具调用里写一句 `displaySummary` | 不需要重新注册工具、且字段零 token 成本（目前看不到路径） |
| 2026-12-11 | 分组用 head-only + 0 行隐藏，不画大边框、不遍历 TUI 组件树 | 遍历 `chat.children` 聚合真实行；整卡边框 | `renderShell:"self"` 的 0 行语义被上游改掉，或分组在真实会话里误判超过 1/10 |
| 2026-12-12 | 分组默认开启，只合并连续的 read/grep/find/ls，≥2 个才成组；bash/edit 永不进组 | 默认关闭；对所有工具分组；按 turn 强行合并 | 真实使用中"行消失"造成误判/找不到调用，且 `group off` 一个月内被频繁使用 |
| 2026-12-12 | 分组展开一级到位：Ctrl+O 展开组头即见全部成员完整输出，不做二级成员展开 | 组头只列成员摘要、再点成员看全文（saifymatteo 式） | 完整输出高度不可接受，或用户明确要求按成员钻取 |
| 2026-12-11 | 按工具策略（line/preview/count/stat/hidden/native），不搞一刀切两行 | 所有工具统一两行 | 默认策略表覆盖 95% 使用场景、无人改配置；连续三个月没有配置 issue |
| 2026-12-12 | 第三方工具走"通用兜底 + schema 签名 profile"，不按包名写死 | 为 `pi-tiny-better-edit` 写特例 | schema 识别误判率 > 5%，或同类工具出现两种互斥的参数形状 |
| 2026-12-12 | 不强制全局折叠，只让自己的行默认折叠 | `session_start` 调 `setToolsExpanded(false)`（nicknisi 的做法） | Pi 提供按行/按扩展的折叠 API；否则尊重用户的 Ctrl+O 状态 |
| 2026-12-12 | 不接管 Ctrl+O，使用宿主 `app.tools.expand`；不注册快捷键、不替换 editor、不 patch InteractiveMode | 自定义 editor 拦截按键；让用户把 `app.tools.expand` 改到别的键后抢 `ctrl+o`；patch `setToolsExpanded` | Pi 开放 per-row 展开 API，或取消 `app.tools.expand` 的 reserved 限制；否则不翻案 |
| 2026-12-12 | edit diff 的变更词强调从终端反色改为加粗，保留红/绿前景，不出现红绿背景块 | 保留 Pi 原生反色；完全去掉变更词强调 | Pi 的 `renderDiff` 提供关闭 intra-line 反色的公开选项，或终端反色不再产生整块背景 |
| 2026-12-12 | v0.3.0 的 `group/preset` 命令只改运行时配置，不写 `config.json` | 命令直接改写用户文件；每条命令都做文件合并 | 用户明确要求命令持久化，或配置文件格式支持无损写回 |
| 2026-12-12 | `/compact-tools` 无参数打开 `ctx.ui.custom` 配置页；页面修改先写盘、再应用运行时，失败则不应用 | 配置页只改运行时；命令统一负责持久化 | 用户希望配置页也能"暂存/取消"，或写盘失败需要在页面内回滚 |
| 2026-12-12 | 配置页语言用 `config.language` 持久化，默认 `zh-CN`；只翻译配置页，工具行保持原生工具名 | 跟随系统 locale；把整份 TUI 输出都本地化 | 用户明确要求组卡/命令输出也跟随语言，或需要第三种语言 |
| 2026-12-12 | 配置模式收敛为 `compact/preview/generic/native`；旧 `line/count/stat` 解析为 `compact` | 保留六种模式并让 count/stat 各自改变统计内容 | 出现必须单独控制“只显示数量”或“只显示变更量”的真实需求 |
| 2026-12-11 | 不复制 AGPL/GPL 代码；MIT 代码可借鉴但保留声明 | 直接复用 saifymatteo / schovest 的实现 | 永不翻案（法律约束，不是偏好） |
| 2026-12-12 | 许可证采用 MPL-2.0；保留文件级 copyleft 与 MIT/Apache 代码的兼容空间 | 继续使用本地原 MIT | 出现必须整库 relicensing 的合并或法律要求，或主要贡献者明确要求 MIT/Apache |

## 文档地图

- [设计稿](design.md) — 视觉规格、每工具行为、配置、验收（核心 4 项已确认）
- [项目规划](project-plan.zh-CN.md) — 目标、原则、架构、路线图
- [九个插件的对比与实现剖析](pi-compact-tools-comparison.zh-CN.md) — 源码级对照
- [Socket 评分口径记录](socket-score.md) — 75 分是怎么来的、哪些告警不属于本包
- 兼容性矩阵（待建）— Pi 版本 × 工具 × 包装结果
- 测试计划（待建）— 探针、快照、隔离实验室
