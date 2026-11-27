# Changelog

All notable changes to this RTK extension for Qwen Code will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Initial release of RTK extension for Qwen Code
- PreToolUse hook for command rewriting
- PostToolUse hook for savings reporting
- Comprehensive test suite (unit, integration, E2E)
- Installation scripts (rtk-check, rtk-rewrite, rtk-setup)

### Changed
- Nothing yet — this is the initial release

### Deprecated
- Nothing yet

### Removed
- Nothing yet

### Fixed
- Nothing yet

### Security
- All hooks are fail-open: errors never break the agent

---

## [1.0.0] — 2026-11-26

### Added
- Initial release
- `hooks/pretooluse-rtk.cjs` — PreToolUse hook that rewrites commands through RTK
- `hooks/posttooluse-insight.cjs` — PostToolUse hook that reports savings
- `hooks/pretooluse-rtk.test.cjs` — Unit tests for PreToolUse hook
- `hooks/posttooluse-insight.test.cjs` — Unit tests for PostToolUse hook
- `hooks/integration.test.mjs` — End-to-end tests
- `scripts/rtk-check.sh` — RTK availability checker
- `scripts/rtk-rewrite.sh` — Shell wrapper for command rewriting
- `scripts/rtk-setup.sh` — One-command setup script
- `qwen-extension.json` — Qwen Code extension manifest
- `plugin.json` — Agent Plugins v1 manifest
- `README.md` — User documentation
- `AGENTS.md` — Agent-facing documentation
- `QWEN.md` — Extension context for Qwen Code agents
- `design.md` — Architecture design document
- `CHANGELOG.md` — This file
- `LICENSE` — Apache-2.0

### Security
- Fail-open design: all hooks exit 0 on error
- No system modifications: extension is read-only
- Graceful degradation when RTK is unavailable

[1.0.0]: https://github.com/catcherinthesty/qwen-rtk/releases/tag/v1.0.0
[Unreleased]: https://github.com/catcherinthesty/qwen-rtk/compare/v1.0.0...HEAD
