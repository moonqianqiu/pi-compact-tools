# pi-compact-tools

[![npm version](https://img.shields.io/npm/v/@moonqianqiu/pi-compact-tools.svg)](https://www.npmjs.com/package/@moonqianqiu/pi-compact-tools)
[![CI](https://github.com/moonqianqiu/pi-compact-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/moonqianqiu/pi-compact-tools/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MPL--2.0-blue.svg)](LICENSE)

A render-only [Pi](https://pi.dev) extension that compacts tool rows without changing execution.

It collapses tool calls to **one title line + optional one-line preview**. Consecutive exploration calls (`read` / `grep` / `find` / `ls`) merge into a group card. Click a row or press `Ctrl+O` to expand; each tool gets its native renderer back, including syntax highlighting, diffs, and images.

> Current: v0.7.8 fixes history groups lost after resume / switch, invented `bash` durations on restored rows, control characters leaking into previews, and diff content mistaken for hunk headers; changing density from the settings page or commands now repaints existing rows (`native` still needs `/reload`). v0.7.7 falls back to text / diff when a wrapped renderer draws an empty expanded row; v0.7.6 adds MCP wildcards for `grouping.kinds`. Earlier versions are in the [changelog](https://github.com/moonqianqiu/pi-compact-tools/blob/main/CHANGELOG.md). Display modes: `compact` / `preview` / `diff` / `native`.

[中文 README](README.zh-CN.md) · [Documentation](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/README.md) · [Changelog](https://github.com/moonqianqiu/pi-compact-tools/blob/main/CHANGELOG.md)

## What it does

| Tool | Collapsed content lines | Notes |
|---|---:|---|
| `read` | 1 | title + line range / total lines |
| `grep` | 1 | title + matches / files; non-default path shows `in <path>`; truncated counts get `+` |
| `find` | 1 | title + files; non-default path shows `in <path>`; truncated counts get `+` |
| `ls` | 1 | title + entries; truncated counts get `+` |
| `write` | 1 | title + lines / bytes written |
| `edit` | 3 (2 for pure add/remove) | title + `+N -M`, at most two diff lines: `-` then `+` |
| `bash` / `powershell` | 1 (2 on failure) | title + status / duration; failures add exit code and first error line |
| errors | 2 | title + first error line; never hidden |
| MCP / tools without a renderer | 2 | title + first result line; never dumps argument JSON |
| expanded | native | native renderer when available; lightweight text / diff fallback when it is missing or renders nothing |

```text
▸ edit pi-lab/demo/notes.md · +1 -1
  -1 not-a-real-regex-content
  +1 edited-by-compact-tools-test
```

## Install

```powershell
pi install npm:@moonqianqiu/pi-compact-tools
```

Requires Pi `>=1.10.0`.

## Grouping

Only **consecutive** `read` / `grep` / `find` / `ls` calls group, and only when there are at least two; a single `read` stays a normal row. `bash` / `edit` / `write`, user messages, and non-empty assistant text break the run. Failed groups collapse to two lines so the error stays visible; image results detach to their own row.

```text
▸ 5 calls · read 3 · grep 2 · src/a.ts +4 · 1.4s
▸ 3 calls · read 3 · running…
▸ 4 calls · read 4 · 1 failed · 2 passed · 1 running · src/a.ts +3
```

Which tools can head a group is set by `grouping.kinds` (default `read` / `grep` / `find` / `ls`); `mcp` and `mcp__<server>__*` are wildcards. Run `/compact-tools reload` after editing it. Full rules and edge cases: [display behavior](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/behavior.zh-CN.md).

## Display modes

`compact` (title only), `preview` (title + one line), `diff` (title + up to two diff lines, `edit` only), `native` (hand the tool back to its native renderer; affects new calls only until `/reload`). `bash` / `powershell` default to `compact`; set them to `preview` for the last-output-line behavior. Configuration, presets, and the settings page are in [configuration](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/configuration.zh-CN.md).

## Screenshots

Two SVGs illustrate the renderer output; the PNGs are real TUI captures from Pi 1.10.0 under Xvfb + xterm, driven by the isolated mock provider. Light theme is shown first; dark theme is folded below.

| Group card | Edit diff |
|---|---|
| ![group card before/after, light](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/group-before-after.light.svg) | ![edit diff before/after, light](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/edit-diff-before-after.light.svg) |

| Expanded `read` group | Search scope |
|---|---|
| ![expanded read group, light](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/read-sequential.light.png) | ![search scope, light](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/search-scope.light.png) |
| **limit / truncated markers** | **`grep` long-line truncation** |
| ![limit and truncation markers, light](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/limits.light.png) | ![grep long-line truncation, light](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/grep-lines.light.png) |

<details>
<summary>Dark theme</summary>

| Group card | Edit diff |
|---|---|
| ![group card before/after, dark](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/group-before-after.dark.svg) | ![edit diff before/after, dark](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/edit-diff-before-after.dark.svg) |

| Expanded `read` group | Search scope |
|---|---|
| ![expanded read group, dark](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/read-sequential.dark.png) | ![search scope, dark](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/search-scope.dark.png) |
| **limit / truncated markers** | **`grep` long-line truncation** |
| ![limit and truncation markers, dark](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/limits.dark.png) | ![grep long-line truncation, dark](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/grep-lines.dark.png) |

</details>

Reproduce them with the [mock lab](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/mock-lab.zh-CN.md).

## Documentation

Detailed docs are currently written in Chinese and use the `.zh-CN.md` suffix. Start with the [documentation index](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/README.md).

- [Display behavior](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/behavior.zh-CN.md)
- [Configuration and commands](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/configuration.zh-CN.md)
- [Design spec](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/design.zh-CN.md)
- [Development and tests](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/development.zh-CN.md)
- [Release process](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/release.zh-CN.md)
- [Backlog](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/backlog.zh-CN.md)
- [Decision log](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/decisions.zh-CN.md)
- [Mock lab](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/mock-lab.zh-CN.md)
- [Third-party notices](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/THIRD_PARTY_NOTICES.md)

## Development

```powershell
npm install      # also builds dist via prepare
npm test
npm run check
```

`dist/` is not committed: `prepare`, `pretest`, and CI build it from `src/`. `.pi-lab/` is isolated from `~/.pi`. See [Development and tests](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/development.zh-CN.md) for probes, tests, and the mock lab.

## License

MPL-2.0. Third-party packages were studied for architecture comparison only; no source code was copied. See [Third-party notices](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/THIRD_PARTY_NOTICES.md).
