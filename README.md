# pi-compact-tools

[![npm version](https://img.shields.io/npm/v/@moonqianqiu/pi-compact-tools.svg)](https://www.npmjs.com/package/@moonqianqiu/pi-compact-tools)
[![CI](https://github.com/moonqianqiu/pi-compact-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/moonqianqiu/pi-compact-tools/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MPL--2.0-blue.svg)](LICENSE)

A render-only [Pi](https://pi.dev) extension that compacts tool rows without changing execution.

It collapses tool calls to **one title line + optional one-line preview**. Consecutive exploration calls (`read` / `grep` / `find` / `ls`) merge into a group card. Click a row or press `Ctrl+O` to expand; each tool gets its native renderer back, including syntax highlighting, diffs, and images.

> Current: v0.7.1 fixes Pi 1.10 `read` line counts and previews when the result has no header, and adds real TUI screenshots. v0.7.0 adds search scope, `+` / `lines truncated` markers, and running group state. Display modes: `compact` / `preview` / `diff` / `native`.

[中文 README](README.zh-CN.md) · [Documentation](docs/README.md) · [Changelog](CHANGELOG.md)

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
| expanded | native | native renderer when available; lightweight text / diff fallback otherwise |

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

Only **consecutive** `read` / `grep` / `find` / `ls` calls group, and only when there are at least two:

```text
▸ 5 calls · read 3 · grep 2 · src/a.ts +4 · 1.4s
▸ 3 calls · read 3 · running…
▸ 4 calls · read 4 · 1 failed · 2 passed · 1 running · src/a.ts +3
```

A single `read` stays a normal row. `bash` / `edit` / `write`, user messages, `custom` entries, cache-warming notices, and non-empty assistant text break the run; `turn_end`, `toolResult`, and thinking do not. Failed groups collapse to two lines so the error stays visible. Image results detach to their own row and leave the surrounding calls grouped when at least two remain.

## Display modes

- `compact`: one title line with tool stats, no preview.
- `preview`: title + one preview line.
- `diff`: title + at most two diff lines, `-` before `+`; only meaningful for `edit`.
- `native`: hand the tool back to its native renderer.

`bash` / `powershell` default to `compact`; set them to `preview` for the old last-output-line behavior. Unknown or invalid config falls back to defaults with a warning.

## Screenshots

The first two are illustrations built from the real renderer output; the last four are real TUI captures from Pi 1.10.0 under Xvfb + xterm, driven by the isolated mock provider.

![group before/after](docs/assets/group-before-after.svg)

![edit diff before/after](docs/assets/edit-diff-before-after.svg)

| Expanded `read` group | Search scope |
|---|---|
| ![expanded read group](docs/assets/tui/read-sequential.png) | ![search scope](docs/assets/tui/search-scope.png) |
| **limit / truncated markers** | **`grep` long-line truncation** |
| ![limit and truncation markers](docs/assets/tui/limits.png) | ![grep long-line truncation](docs/assets/tui/grep-lines.png) |

Reproduce them with the [mock lab](docs/mock-lab.zh-CN.md).

## Documentation

Detailed docs are currently written in Chinese and use the `.zh-CN.md` suffix. Start with the [documentation index](docs/README.md).

- [Display behavior](docs/behavior.zh-CN.md)
- [Configuration and commands](docs/configuration.zh-CN.md)
- [Design spec](docs/design.zh-CN.md)
- [Development and tests](docs/development.zh-CN.md)
- [Release process](docs/release.zh-CN.md)
- [Backlog](docs/backlog.zh-CN.md)
- [Decision log](docs/decisions.zh-CN.md)
- [Plugin comparison](docs/comparison.zh-CN.md)
- [Mock lab](docs/mock-lab.zh-CN.md)
- [Third-party notices](docs/THIRD_PARTY_NOTICES.md)

## Development

```powershell
npm install
npm run build
npm test
npm run check
```

`.pi-lab/` is isolated from `~/.pi`. See [Development and tests](docs/development.zh-CN.md) for probes, tests, and the mock lab.

## License

MPL-2.0. Third-party packages were studied for architecture comparison only; no source code was copied. See [Third-party notices](docs/THIRD_PARTY_NOTICES.md).
