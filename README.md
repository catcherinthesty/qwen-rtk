# RTK — Qwen Code Extension

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![Qwen Code](https://img.shields.io/badge/Qwen%20Code-%E2%89%A50.30.0-brightgreen)](https://github.com/QwenLM/qwen-code)
[![RTK](https://img.shields.io/badge/RTK-%E2%89%A50.40.0-brightgreen)](https://github.com/rtk-ai/rtk)
[![Tests](https://github.com/catcherinthesty/qwen-rtk/actions/workflows/test.yml/badge.svg)](https://github.com/catcherinthesty/qwen-rtk/actions/workflows/test.yml)

> **Compress CLI command output before Qwen Code reads it — up to 90% fewer tokens, zero config.**

## What This Does

RTK (Rust Token Killer) is a command-line proxy that compresses shell output before it reaches your AI agent. This Qwen Code extension integrates RTK directly into the hook system, so every `run_shell_command` tool call that RTK supports gets automatically compressed.

**Before RTK:** Agent reads 40 lines of `git status` output → 40 tokens × 4 = 160 tokens
**After RTK:** Agent reads 5-line summary → 5 tokens × 4 = 20 tokens → **87% savings**

## Quick Install

```bash
# 1. Install RTK (if not already installed)
# Linux / macOS / WSL / Git Bash:
curl -fsSL https://raw.githubusercontent.com/rtk-ai/rtk/refs/heads/master/install.sh | sh
# Windows (native):
winget install rtk-ai.rtk

# 2. Clone this extension
git clone git@github.com:catcherinthesty/qwen-rtk.git
cd qwen-rtk

# 3. Install (one command; bash — Linux/WSL)
./scripts/rtk-setup.sh
# Windows (native): qwen extensions link . — see INSTALL.md

# 4. Restart Qwen Code
# The extension auto-discovers at ~/.qwen/extensions/rtk
```

## How It Works

```
┌─────────────────────────────────────────────────────┐
│  Qwen Code Agent:                                   │
│  run_shell_command { command: "git status" }        │
└──────────────────┬──────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────┐
│  PreToolUse Hook Fires                              │
│  1. Is RTK installed? ──✓── Yes                     │
│  2. Is command interactive? ──✗── No (git status)   │
│  3. Does RTK support it? ──✓── Yes                  │
│  4. Rewrite: "git status" → "rtk git status"        │
└──────────────────┬──────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────┐
│  RTK Filters & Compresses Output                    │
│  40 lines → 5 lines (with recall info)              │
└──────────────────┬──────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────┐
│  PostToolUse Hook: Optional Savings Report          │
│  "💡 RTK saved 87% tokens on this command"          │
└─────────────────────────────────────────────────────┘
```

## What Gets Compressed

RTK supports 100+ commands across these categories:

| Category | Examples |
|----------|----------|
| **Git** | `git status`, `git diff`, `git log`, `git branch`, `git show` |
| **Build** | `cargo build`, `npm run build`, `pnpm install`, `make`, `gradle build` |
| **Test** | `cargo test`, `pytest`, `npm test`, `go test`, `jest` |
| **Search** | `grep`, `rg`, `find`, `ls`, `tree` |
| **Docker** | `docker ps`, `docker logs`, `kubectl get` |
| **Lint** | `ruff check`, `eslint`, `cargo clippy`, `mypy` |

Commands RTK doesn't support pass through unchanged — **zero risk**.

## Safety Guarantees

| Guarantee | How |
|-----------|-----|
| **Fail-open** | All hooks exit 0 silently on error; agent never breaks |
| **Idempotent** | `_rtkRewritten` marker prevents double-wrapping |
| **No hidden output** | Compressed output ≤ original output always |
| **Exit codes preserved** | RTK passes through the original command's exit code |
| **No system changes** | Extension reads-only; no files written outside workspace |

## Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `QWEN_RTK_ENABLED` | `true` | Master switch for RTK rewriting |
| `QWEN_RTK_SKIP_COMMANDS` | (empty) | Space-separated commands to skip (e.g., `"vim ssh"`) |
| `QWEN_RTK_FORCE_BYPASS` | `false` | Always use `rtk bypass` for all commands |
| `QWEN_RTK_SAVINGS_REPORT` | `true` | Show PostToolUse savings hints |

## Commands

```bash
# Check if RTK is available
./scripts/rtk-check.sh

# One-command setup
./scripts/rtk-setup.sh

# Test command rewriting
./scripts/rtk-rewrite.sh git status

# Manual RTK commands
rtk gain              # View token savings
rtk discover          # Find commands you're not saving on
rtk bypass git log    # Run unfiltered (still tracked)
```

## Testing

```bash
# Run all tests
npx vitest run

# Run specific test suites
npx vitest run hooks/pretooluse-rtk.test.cjs
npx vitest run hooks/posttooluse-insight.test.cjs
npx vitest run hooks/integration.test.mjs
npx vitest run rtk-extension.test.ts
```

## Uninstall

```bash
# Remove extension
rm -rf ~/.qwen/extensions/rtk

# Or disable in settings
# Add to .qwen/settings.json:
# { "extensions": { "disabled": ["rtk"] } }
```

## Architecture

```
extensions/rtk/
├── qwen-extension.json      # Qwen Code extension manifest
├── plugin.json              # Agent Plugins v1 manifest
├── package.json             # NPM package metadata
├── hooks/
│   ├── pretooluse-rtk.cjs   # PreToolUse hook (rewrites commands)
│   ├── posttooluse-insight.cjs  # PostToolUse hook (reports savings)
│   ├── pretooluse-rtk.ts    # TypeScript version (advanced)
│   ├── posttooluse-insight.ts
│   ├── pretooluse-rtk.test.cjs   # Unit tests
│   ├── posttooluse-insight.test.cjs
│   └── integration.test.mjs      # E2E tests
├── scripts/
│   ├── rtk-check.sh         # RTK availability checker
│   ├── rtk-rewrite.sh       # Shell wrapper for commands
│   └── rtk-setup.sh         # One-command setup
├── QWEN.md                  # Agent-facing documentation
├── design.md                # Architecture design doc
├── CHANGELOG.md             # Version history
├── LICENSE                  # Apache-2.0
└── README.md                # This file
```

## Links

- [RTK Website](https://www.rtk-ai.app)
- [RTK GitHub](https://github.com/rtk-ai/rtk)
- [RTK Docs](https://www.rtk-ai.app/docs/)
- [Qwen Code](https://github.com/qwen-code/qwen-code)
- [Report Issues](https://github.com/catcherinthesty/qwen-rtk/issues)

## License

Apache-2.0 — [See LICENSE](LICENSE) for details.

RTK command filters are Apache-2.0. The compression engine (`rtk-engine`) is BUSL-1.1 but included in the `rtk` binary under an Additional Use Grant for production use.
