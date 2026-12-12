# pi-compact-tools

一个只改显示、不改执行的 [Pi](https://pi.dev) 工具行渲染扩展。

默认把每个工具调用压成两行：标题 + 一行结果预览；`Ctrl+O` 或点击展开后，恢复该工具原本的渲染器（语法高亮、diff、图片都不丢）。

> 状态：M0（仓库与实验室搭建完成，v0.1 尚未实现）。设计稿见 [design.md](docs/design.md)（待确认），路线见 [项目规划](docs/project-plan.zh-CN.md)，九个同类插件的源码级对比见 [对比与实现剖析](docs/pi-compact-tools-comparison.zh-CN.md)，取舍记录见 [决策记录](docs/decisions.md)。

## 目标

- **Render-only**：不改工具执行、不改会话记录、不改模型上下文。
- **Public API only**：只依赖 `pi.registerToolRenderer()` 等公开接口，不 patch `Container` / `InteractiveMode`。
- **按工具策略**：read 一行、bash 预览两行、grep 只报数量、edit 报增删行数，而不是一刀切。
- **渐进披露**：折叠时安静，展开时是原生体验。
- **可测试**：无头渲染探针，不启动 TUI 也能看到真实行输出。

## 非目标

- 不做全量 TUI 接管（输入框、footer、主题）。
- 不向工具 schema 注入字段，不重新注册工具，不改工具调用参数。
- 不往 assistant 消息里注入展示文本。

## 开发

仓库内的 `.pi-lab/` 是隔离实验室：独立 `PI_CODING_AGENT_DIR`，不会读写系统 `~/.pi`。

```powershell
# 初始化实验室（本地安装 Pi 宿主，隔离 agent 目录）
pwsh scripts/setup-lab.ps1

# 无头渲染探针：加载扩展并打印真实行输出
cd .pi-lab
node ..\scripts\probe-render.mjs "@nicknisi/pi-compact-tools"

# 针对 registerTool 注册的工具（如 pi-tiny-better-edit），可对比原生与包装后的行
node --experimental-transform-types ..\scripts\probe-tool.mjs ".\plugins\tiny-edit\index.ts" edit "@nicknisi/pi-compact-tools"
```

## 目录

```
docs/        设计与对比文档
scripts/     实验室初始化、无头渲染探针
src/         （v0.1 起）扩展源码
tests/       （v0.1 起）渲染快照与策略测试
```

## License

MIT（待添加 LICENSE 文件）。
