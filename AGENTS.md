# RTK Extension — Agent Instructions

## What This Extension Does

This extension integrates [RTK (Rust Token Killer)](https://github.com/rtk-ai/rtk) with Qwen Code. When active, it:

1. **PreToolUse Hook**: Intercepts `run_shell_command` tool calls and rewrites supported commands through RTK (`git status` → `rtk git status`)
2. **PostToolUse Hook**: Optionally reports token savings after compressed commands
3. **Graceful degradation**: If RTK isn't installed, all commands pass through unchanged — zero risk

## How RTK Helps You

Every line of CLI output you read costs tokens. RTK reduces that cost dramatically:

- `git status` → 5 lines instead of 40 (87% savings)
- `cargo test` → only failures shown, passing tests collapsed to a count
- `npm test` → same treatment for JavaScript/TypeScript tests
- `docker ps` → essential fields only

## When to Use RTK Commands

RTK automatically rewrites commands when you run them. You can also manually:

- Use `rtk bypass <cmd>` to run a command unfiltered (still tracked)
- Run `rtk gain` to see your total savings
- Run `rtk discover` to find commands you're not yet saving on

## Important Notes

1. **RTK is optional** — if not installed, all commands pass through unchanged
2. **RTK never hides information** — compressed output includes `rtk recall` lines to retrieve full output
3. **Exit codes preserved** — RTK always passes through the original command's exit code
4. **Fail-open** — if RTK fails for any reason, the original command runs unfiltered

## Troubleshooting

### RTK not rewriting a command?
```bash
# Check if RTK supports it
rtk hook check <command>

# Expected output: "rtk <command>" if supported
# Expected output: "No rewrite for: <command>" if not supported
```

### Want to skip RTK for a specific command?
- Use `rtk bypass <command>` to run unfiltered
- Add to `QWEN_RTK_SKIP_COMMANDS` env var in settings

### Extension not loading?
```bash
# Check RTK is installed
rtk --version

# Check extension is in place
ls ~/.qwen/extensions/rtk/qwen-extension.json

# Check hook output manually
echo '{"tool_name":"run_shell_command","tool_input":{"command":"git status"}}' | \
  node ~/.qwen/extensions/rtk/hooks/pretooluse-rtk.cjs
```

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `QWEN_RTK_ENABLED` | `true` | Enable/disable RTK rewriting |
| `QWEN_RTK_SKIP_COMMANDS` | (empty) | Space-separated commands to skip |
| `QWEN_RTK_FORCE_BYPASS` | `false` | Always use `rtk bypass` |

## Setup

```bash
# 1. Install RTK (if needed)
curl -fsSL https://github.com/rtk-ai/rtk/raw/master/install.sh | sh

# 2. Install extension (if not already)
# Extension auto-discovers at ~/.qwen/extensions/rtk

# 3. Restart Qwen Code
```

## Uninstall

```bash
rm -rf ~/.qwen/extensions/rtk
```
