#!/usr/bin/env bash
# rtk-rewrite.sh — Standalone shell wrapper for RTK command rewriting.
#
# This script can be used as a command hook fallback when the TypeScript
# extension hooks are not available. It wraps a single command through RTK
# if RTK supports it.
#
# Usage:
#   ./scripts/rtk-rewrite.sh <command> [args...]
#
# Exit code:
#   0 — command succeeded (possibly through RTK)
#   1 — RTK not available, runs command directly
#   2 — RTK error, runs command directly
#   N — original command's exit code (when RTK passes it through)

set -uo pipefail

# Check if RTK is available
if ! command -v rtk &>/dev/null; then
  # RTK not installed — run command directly (fail-safe)
  exec "$@"
fi

# Get the base command for RTK check
BASE_CMD="$1"
shift

# Check if RTK has a filter for this command
CHECK_OUTPUT=$(rtk hook check "$BASE_CMD" 2>/dev/null) || true

if [ -n "$CHECK_OUTPUT" ]; then
  # RTK supports this command — run through RTK
  exec rtk "$BASE_CMD" "$@"
else
  # RTK doesn't support this command — run directly
  exec "$BASE_CMD" "$@"
fi
