#!/usr/bin/env bash
# build-dist.sh — Create a distribution tarball of the RTK extension
#
# Usage:
#   ./scripts/build-dist.sh          # Create dist/rtk-qwen-extension-1.0.0.tar.gz
#   ./scripts/build-dist.sh --clean  # Clean dist/ first
#
# Output:
#   dist/rtk-qwen-extension-<version>.tar.gz

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXTENSION_ROOT="$(dirname "$SCRIPT_DIR")"
DIST_DIR="$EXTENSION_ROOT/dist"
VERSION=$(grep '"version"' "$EXTENSION_ROOT/package.json" | head -1 | sed 's/.*"version": *"\(.*\)".*/\1/')
TARBALL="rtk-qwen-extension-${VERSION}.tar.gz"

# Clean if requested
if [[ "${1:-}" == "--clean" ]]; then
  rm -rf "$DIST_DIR"
  echo "✓ Cleaned dist/"
fi

# Create dist directory
mkdir -p "$DIST_DIR"

# Copy files to staging
STAGING=$(mktemp -d)
cp -r "$EXTENSION_ROOT"/* "$STAGING/"
mv "$STAGING/rtk" "$STAGING/extension" 2>/dev/null || true
# Actually, just copy the extension dir itself
rm -rf "$STAGING"
cp -r "$EXTENSION_ROOT" "$STAGING"
mv "$STAGING/rtk" "$STAGING/extension" 2>/dev/null || true

# Better approach: tar directly from extension root
cd "$EXTENSION_ROOT"
tar -czf "$DIST_DIR/$TARBALL" \
  --exclude='dist' \
  --exclude='.git' \
  --exclude='node_modules' \
  --exclude='*.test.*' \
  --exclude='*.ts' \
  --exclude='.qwen' \
  .

echo "✓ Created $DIST_DIR/$TARBALL"
echo ""
echo "To install:"
echo "  tar -xzf $DIST_DIR/$TARBALL -C ~/.qwen/extensions/"
echo "  # or"
echo "  mkdir -p ~/.qwen/extensions && cp -r ./rtk ~/.qwen/extensions/"
