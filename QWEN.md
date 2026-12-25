# RTK Extension — Agent Context

You are running with the RTK (Rust Token Killer) extension enabled.

## What RTK does

RTK compresses CLI command output before you read it. When you run `git status`,
`cargo test`, or `npm test`, RTK runs the command through its filter engine and
returns a compressed summary instead of the full output. This can reduce command
output by up to 90%, saving tokens and context window space.

## How the integration works

- **PreToolUse hook**: When you issue a `run_shell_command` tool call, the RTK extension
  checks if the command is supported by RTK and rewrites it to `rtk <command>`.
  If RTK is not installed or doesn't support the command, the original command
  runs unchanged — this is a zero-risk, fail-open integration.

- **PostToolUse hook**: After a command completes, if it was rewritten through
  RTK, a savings summary may be shown in the conversation.

## Commands you can use

- `rtk gain` — View token savings since installation
- `rtk discover` — Find commands you're not yet saving on
- `rtk bypass <cmd>` — Run a command unfiltered (still tracked)
- `rtk session` — Show RTK adoption across recent sessions

## Important notes

1. RTK is **optional**. If it's not installed, all commands pass through unchanged.
2. RTK never hides information. Compressed output includes `rtk recall` lines
   to retrieve the full version of any command's output.
3. RTK passes through the original command's exit code unchanged.
4. To skip RTK for a specific command, use `rtk bypass` or set
   `QWEN_RTK_FORCE_BYPASS=true`.
5. The extension reads RTK's hook check database to know which commands to
   rewrite — this is the same database `rtk init -g` uses for agent setup.

## Why RTK matters for Qwen Code

Every line of CLI output you read costs tokens. RTK reduces that cost
dramatically without changing your workflow. The more commands you run,
the more RTK pays for itself in token savings.
