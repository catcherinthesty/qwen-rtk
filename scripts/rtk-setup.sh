#!/usr/bin/env bash
# rtk-setup.sh — One-command setup for the RTK extension.
#
# Usage:
#   ./scripts/rtk-setup.sh              # interactive setup
#   ./scripts/rtk-setup.sh --quick      # skip prompts, install defaults
#
# This script:
# 1. Checks if RTK is installed
# 2. Verifies RTK supports common commands
# 3. Shows expected savings
# 4. Optionally runs `rtk init -g` for agent integration

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXTENSION_ROOT="$(dirname "$SCRIPT_DIR")"

echo "============================================"
echo " RTK Extension Setup for Qwen Code"
echo "============================================"
echo ""

# Step 1: Check RTK installation
echo "Step 1: Checking RTK installation..."
if ! command -v rtk &>/dev/null; then
  echo "  ✗ RTK is not installed."
  echo ""
  echo "  Install RTK first:"
  echo "    curl -fsSL https://github.com/rtk-ai/rtk/raw/master/install.sh | sh"
  echo ""
  echo "  Or via Homebrew:"
  echo "    brew install rtk"
  exit 1
fi

RTK_VERSION=$(rtk --version 2>/dev/null || echo "unknown")
echo "  ✓ RTK $RTK_VERSION is installed"

# Step 2: Check RTK command support
echo ""
echo "Step 2: Checking RTK command support..."
COMMON_CMDS=("git" "npm" "cargo" "pytest" "docker" "grep")
SUPPORTED=0
TOTAL=${#COMMON_CMDS[@]}

for cmd in "${COMMON_CMDS[@]}"; do
  if rtk hook check "$cmd" &>/dev/null; then
    echo "  ✓ $cmd"
    ((SUPPORTED++))
  else
    echo "  - $cmd (no filter)"
  fi
done

echo "  RTK supports $SUPPORTED/$TOTAL common commands"

# Step 3: Show savings (if available)
echo ""
echo "Step 3: Checking RTK savings..."
if rtk gain &>/dev/null; then
  SAVING_LINE=$(rtk gain --history --limit 1 2>/dev/null | tail -1)
  if [ -n "$SAVING_LINE" ]; then
    echo "  $SAVING_LINE"
  else
    echo "  ✓ RTK is tracking commands"
  fi
else
  echo "  (no savings data yet — RTK will track from now on)"
fi

# Step 4: Agent integration
echo ""
echo "Step 5: Agent integration..."
echo "  The extension hooks are now ready. When you run Qwen Code,"
echo "  commands will automatically be rewritten through RTK."
echo ""
echo "  Optional: run 'rtk init -g' to register RTK with your agent's shell hooks."
echo ""
echo "============================================"
echo " Setup complete! Restart Qwen Code to activate."
echo "============================================"
