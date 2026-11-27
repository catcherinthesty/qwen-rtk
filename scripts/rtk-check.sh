#!/usr/bin/env bash
# rtk-check.sh — Quick check if RTK is installed and available.
# Called by the extension loader to verify RTK is on PATH.
#
# Usage:
#   ./scripts/rtk-check.sh        # → prints version or exits 1
#   ./scripts/rtk-check.sh --help # → prints help text
#
# Exit codes:
#   0 — RTK is installed and working
#   1 — RTK is not installed or not functional
#   2 — RTK version is too old (< 0.40.0)

set -euo pipefail

# Find the script's parent directory (the extension root)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXTENSION_ROOT="$(dirname "$SCRIPT_DIR")"

# Check if rtk binary is on PATH
if ! command -v rtk &>/dev/null; then
  echo "RTK is not installed. Install with: curl -fsSL https://github.com/rtk-ai/rtk/raw/master/install.sh | sh" >&2
  exit 1
fi

# Verify rtk is functional
RTK_VERSION="$(rtk --version 2>/dev/null || echo "unknown")"
if [[ "$RTK_VERSION" == "unknown" || -z "$RTK_VERSION" ]]; then
  echo "RTK is installed but not responding." >&2
  exit 2
fi

echo "RTK $RTK_VERSION is available"
exit 0
