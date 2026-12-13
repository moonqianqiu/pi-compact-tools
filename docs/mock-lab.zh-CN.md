# 本地 mock provider（TUI 验收）

隔离 lab 里的 `mock` provider 是一个零依赖的 OpenAI-compatible 服务。它不调用真实模型，也不消耗 token；根据提示词回放固定的 `read` / `grep` / `find` / `ls` 调用，用来验收 `pi-compact-tools` 的真实 TUI 渲染。

## 准备

```powershell
cd D:\WindLight\Documents\Code\GitHub\pi-compact-tools

# 只安装一次；默认复用仓库根目录的 Pi 宿主
npm ci
.\scripts\setup-lab.ps1

# 生成 demo 文件、models.json，并把 mock 设为 lab 默认模型
node .\scripts\setup-mock-lab.mjs
```

`find` 工具依赖 Pi 的 `fd`。第一次在 lab 里执行 `find` 时，Pi 会尝试下载 `fd`；如果处于离线环境，先联网跑一次，之后二进制会缓存在 `.pi-lab/agent/bin`。

Pi CLI 默认从仓库根目录的 `node_modules/@earendil-works/pi-coding-agent` 启动；`.pi-lab` 只保留隔离的 agent 配置、fixtures 和 mock 会话，不再安装第二套 Pi 宿主。需要对比其他插件时，再用 `.\scripts\setup-lab.ps1 -WithComparisonPlugins` 按需安装对比依赖。

## 启动

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\run-mock-lab.ps1
```

也可以直接带一个场景启动：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\run-mock-lab.ps1 -Prompt "scenario: limits"
```

脚本会：

1. 启动 `http://127.0.0.1:43123/v1` 的 mock provider。
2. 使用仓库根目录的 Pi CLI，并把 `.pi-lab/agent` 作为 Pi agent dir。
3. 用 `mock/mock-tool` 启动 TUI；退出 TUI 后自动停止 mock server。

只启动 provider、不启动 TUI：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\run-mock-lab.ps1 -NoLaunch
```

## 场景提示词

在 TUI 中输入下面任意一行：

| 提示词 | 触发内容 |
| --- | --- |
| `scenario: read-sequential` | 依次读取 5 个文件，观察组头从 `running…` 到最终耗时 |
| `scenario: read-burst` | 一次返回 5 个 `read` 调用 |
| `scenario: search-scope` | 子目录 `grep` / `find` + `ls`，观察 `in demo/sub` |
| `scenario: limits` | `grep` / `find` / `ls` 触发 limit，观察计数后的 `+` |
| `scenario: grep-lines` | 超长行触发 `lines truncated` |
| `scenario: mixed` | `read` + `grep` + `find` + `ls` 混合组 |
| `scenario: error` | 读取不存在的文件，观察失败组 |
| `scenario: single-read` | 单次 `read` 的基线 |

也可以只输入场景名，例如 `limits`、`grep-lines`。裸场景名是给终端自动化用的：`:` 需要按 Shift，某些自动化工具会留下 Shift 状态，导致 Enter 变成换行。

## 截图参数

README 中的 PNG 由 Pi 1.10.0 + Xvfb + xterm 实拍，统一使用 `126x34` 字符、约 `1264x650` 像素；`COLORTERM=truecolor`，`TERM=xterm-256color`。

| 主题 | Pi 参数 | xterm 背景 / 前景 |
| --- | --- | --- |
| 浅色 | `--use-theme light` | `#EFF1F5` / `#4C4F69` |
| 深色 | `--use-theme dark` | `#0C0C0C` / `#CCCCCC` |

不要用 `system` 主题拍宣传图：终端如果没有正确报告背景色或真彩色，Pi 会回退到 ANSI 索引色，工具成功背景会变成刺眼的 `#005F00`。显式指定 `light` / `dark` 才能得到实际的 `#DEE9E1` / `#254131`。

拍摄时先等待 TUI 完全启动，再输入场景名并用真实 Enter 提交；完成后按 `Ctrl+O` 展开工具输出，再按组卡范围裁剪。

## 边界

- mock provider 只回放预置工具调用，不验证模型推理或真实工具选择。
- 最终文本固定为 `mock: <scenario> complete`。
- 所有文件都在被 `.gitignore` 忽略的 `.pi-lab` 内，不会读写主 `~/.pi`。
- 需要真实 provider 的 TUI 验收仍走 `/login`；mock 只解决“无模型会话时如何稳定触发工具行”的问题。

