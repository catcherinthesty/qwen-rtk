# RTK Extension for Qwen Code — Installation Guide

## Quick Start

### 1. Install RTK

```bash
# Option A: Install script
curl -fsSL https://github.com/rtk-ai/rtk/raw/master/install.sh | sh

# Option B: Homebrew
brew install rtk
```

### 2. Enable the Extension in Qwen Code

**Method A: Place in the workspace extensions directory**

Copy the extension to your Qwen Code workspace extensions directory:

```bash
mkdir -p ~/.qwen/extensions
cp -r /root/design/qwen-code-rtk/qwen-code/extensions/rtk ~/.qwen/extensions/
```

Then restart Qwen Code. The extension will be auto-discovered.

**Method B: Symlink from this project**

```bash
mkdir -p ~/.qwen/extensions
ln -sf /root/design/qwen-code-rtk/qwen-code/extensions/rtk ~/.qwen/extensions/rtk
```

**Method C: Enable via settings**

Add to your Qwen Code settings (`.qwen/settings.json`):

```json
{
  "extensions": {
    "enabled": ["rtk"]
  }
}
```

### 3. Verify

```bash
# Check RTK is working
rtk gain

# Test the extension hook
echo '{"tool_name":"run_shell_command","tool_input":{"command":"git status"}}' | \
  node ~/.qwen/extensions/rtk/hooks/pretooluse-rtk.cjs
# Expected: {"continue":true,"decision":"allow","reason":"rewritten through RTK",...}
```

## How It Works

```
User/Agent runs: git status
       │
       ▼
Qwen Code fires PreToolUse hook
       │
       ▼
RTK Hook checks: rtk hook check git status
       │
       ▼
RTK returns: "rtk git status"
       │
       ▼
Hook rewrites tool_input.command = "rtk git status"
       │
       ▼
Qwen Code executes: rtk git status
       │
       ▼
RTK compresses output (40 lines → 5 lines)
       │
       ▼
Agent reads compressed output (saves ~87% tokens)
       │
       ▼
PostToolUse hook fires → optional savings report
```

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `QWEN_RTK_ENABLED` | `true` | Master switch for RTK rewriting |
| `QWEN_RTK_SKIP_COMMANDS` | (empty) | Space-separated commands to never rewrite (e.g., `"vim ssh"`) |

## Troubleshooting

**Hook not firing?**
- Check the extension is loaded: `qwen extensions list`
- Check Qwen Code logs for extension errors

**RTK not rewriting a command?**
- Check if RTK supports it: `rtk hook check <command>`
- Some commands (like `npm test`) may not have filters yet

**Want to skip RTK for a command?**
- Use `rtk bypass <command>` to run unfiltered
- Add the command to `QWEN_RTK_SKIP_COMMANDS`

**Extension failing silently?**
- All hooks are fail-open: errors never break the agent
- Check hook output manually: `echo '{}' \| node hooks/pretooluse-rtk.cjs`

## Uninstall

Remove the extension directory:

```bash
rm -rf ~/.qwen/extensions/rtk
```

Or disable in settings:

```json
{
  "extensions": {
    "disabled": ["rtk"]
  }
}
```

## Files

```
extensions/rtk/
├── qwen-extension.json      # Qwen Code extension manifest
├── plugin.json              # Agent Plugins v1 manifest (compatibility)
├── package.json             # NPM package metadata
├── hooks/
│   ├── pretooluse-rtk.cjs   # PreToolUse hook (rewrites commands)
│   └── posttooluse-insight.cjs  # PostToolUse hook (reports savings)
├── scripts/
│   ├── rtk-check.sh         # RTK availability checker
│   ├── rtk-rewrite.sh       # Shell wrapper for commands
│   └── rtk-setup.sh         # One-command setup
├── QWEN.md                  # Agent-facing documentation
├── README.md                # User-facing documentation
├── design.md                # Architecture design doc
└── rtk-extension.ts         # TypeScript module (advanced usage)
```
