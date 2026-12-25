# Design: RTK (Rust Token Killer) Integration for Qwen Code

## Problem

Qwen Code agents consume tokens when reading CLI command output. Long outputs from
`git status`, `cargo test`, `npm run build`, etc. fill up the context window with
redundant or low-signal information, wasting tokens and reducing the agent's effective
context for actual coding work.

RTK is a CLI proxy that compresses command output before the agent reads it, cutting
bash output by up to 90%. Currently RTK integrates with Claude Code, Cursor, Trae,
and other agents via shell hooks and rule files — but there is no native Qwen Code
extension.

## Solution

Build a first-class Qwen Code extension that integrates RTK's compression engine
directly into Qwen Code's hook system. The extension:

1. Intercepts `run_shell_command` tool calls via PreToolUse hooks
2. Rewrites supported commands through RTK (`git status` → `rtk git status`)
3. Reports token savings via PostToolUse hooks
4. Gracefully degrades when RTK is unavailable

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Qwen Code Agent                      │
│                                                         │
│   Tool: run_shell_command                                │
│   Input: { command: "git status" }                      │
└──────────────────┬──────────────────────────────────────┘
                   │ PreToolUse event
                   ▼
┌─────────────────────────────────────────────────────────┐
│              RTK PreToolUse Hook                        │
│                                                         │
│  1. Check: Is RTK installed?                            │
│     ├─ Yes → continue to step 2                         │
│     └─ No  → return { continue: true } (pass through)  │
│                                                         │
│  2. Check: Is command already RTK-wrapped?              │
│     ├─ Yes → skip (avoid double-compression)            │
│     └─ No  → continue to step 3                         │
│                                                         │
│  3. Check: Does RTK support this command?               │
│     └─ `rtk hook check <cmd>`                           │
│                                                         │
│  4. Rewrite: command → "rtk <command>"                  │
│     Add _rtkRewritten: true marker                      │
│     Return { decision: "allow", updatedInput: {...} }  │
└──────────────────┬──────────────────────────────────────┘
                   │ (modified tool call)
                   ▼
┌─────────────────────────────────────────────────────────┐
│                   Qwen Code Runner                      │
│                                                         │
│   Executes: rtk git status                              │
└──────────────────┬──────────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────────┐
│                     RTK Engine                          │
│                                                         │
│   1. Runs: git status                                   │
│   2. Applies filter: git/status.rs                      │
│   3. Compresses output: 40 lines → 5 lines              │
│   4. Returns compressed result                          │
└──────────────────┬──────────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────────┐
│              RTK PostToolUse Hook                       │
│                                                         │
│  1. Check: Was command rewritten? (_rtkRewritten)       │
│     └─ Yes → optionally report savings                  │
│                                                         │
│  2. Output: "💡 RTK saved tokens on this command..."    │
└─────────────────────────────────────────────────────────┘
```

## Files

| File | Purpose |
|------|---------|
| `plugin.json` | Agent Plugins v1 manifest for discovery |
| `rtk-extension.ts` | Main extension module with hook definitions |
| `rtk-extension.test.ts` | Unit tests |
| `hooks/pretooluse-rtk.ts` | Standalone PreToolUse hook (command hook fallback) |
| `hooks/posttooluse-insight.ts` | Standalone PostToolUse hook |
| `scripts/rtk-check.sh` | RTK availability checker |
| `scripts/rtk-rewrite.sh` | Shell wrapper for command rewriting |
| `scripts/rtk-setup.sh` | One-command setup script |
| `QWEN.md` | Agent-facing documentation |
| `README.md` | User-facing documentation |

## Safety Guarantees

1. **Fail-open**: All hooks return `{ continue: true }` on any error. RTK failures
   never break the agent.
2. **Idempotent**: `_rtkRewritten` marker prevents double-wrapping.
3. **No hidden output**: RTK's design guarantees compressed output ≤ original output.
4. **Exit code passthrough**: RTK never alters command exit codes.
5. **No system changes**: Extension reads-only; no files written outside workspace.

## RTK Command Support

RTK supports 100+ commands across these categories:

- **Git**: `git status`, `git diff`, `git log`, `git branch`, `git show`
- **Build**: `npm install`, `pnpm build`, `cargo test`, `make`, `gradle`
- **Test**: `pytest`, `jest`, `vitest`, `go test`, `cargo test`
- **Search**: `grep`, `rg`, `find`, `ls`, `tree`
- **Infrastructure**: `docker ps`, `kubectl get`, `terraform plan`
- **Lint**: `ruff check`, `eslint`, `cargo clippy`, `mypy`

The extension delegates command support checks to `rtk hook check <cmd>`, so it
always reflects the installed RTK version's filter database.

## Configuration

| Env Variable | Default | Description |
|-------------|---------|-------------|
| `QWEN_RTK_ENABLED` | `true` | Master switch |
| `QWEN_RTK_SKIP_COMMANDS` | (empty) | Space-separated commands to never rewrite |
| `QWEN_RTK_FORCE_BYPASS` | `false` | Always use `rtk bypass` |
| `QWEN_RTK_SAVINGS_REPORT` | `true` | Show PostToolUse savings hints |

## Future Work

1. **MCP Server**: Expose `rtk gain`, `rtk discover`, `rtk session` as MCP tools
2. **Pipeline integration**: Let users configure RTK pipelines via extension settings
3. **Custom filters**: Allow extension to register RTK plugin methods
4. **Proxy support**: Integrate with RTK proxy for API traffic compression
5. **Telemetry**: Report aggregate savings to Qwen Code analytics (opt-in)

## Testing

```bash
# Unit tests
cd qwen-code/extensions/rtk && npx vitest run

# Integration test (requires RTK installed)
./scripts/rtk-setup.sh --quick
```

## Why This Matters

- **Token savings**: 60-90% reduction in command output tokens
- **Zero config**: Works out of the box if RTK is installed
- **Agent-agnostic**: The same RTK filters work in Qwen Code as in Claude Code
- **Progressive enhancement**: No RTK = no change, RTK = automatic savings
