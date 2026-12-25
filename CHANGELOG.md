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

## [1.0.2] — 2026-12-25

### Fixed
- **`rtk-extension.ts` imported a phantom package**: `@qwen-code/qwen-code-core` does not exist, and the real `@qwen-code/qwen-code` package is a private CLI bundle with no importable entry point. The module is now self-contained — local hook-contract types mirror the manifest schema — so it compiles and its tests run
- **Duplicate `isRtkAvailable` declaration** (one exported, one private) — a hard TypeScript error; deduplicated to the exported function
- **Buffer/string handling**: `execSync` results are normalized before `.trim()`; the previous code crashed on Buffer returns (as the test mocks produce)
- **`shouldRewrite` missed bare interactive commands** (`top`, `htop`, `vi`, …): trailing-space patterns never matched the bare command; bare-word matching added
- **PreToolUse reference callback** checked only the first token against `rtk hook check`; it now delegates to the tested `shouldRewriteWithRtk`/`buildRewriteOutput` pure functions
- **Unix-only `2>/dev/null`** redirects inside `execSync` calls removed (they break on Windows cmd); `require()` calls in the ESM module replaced with the top-level import; dead `getRtkSupportedCommands` helper removed
- **CI**: `cache: 'npm'` removed from the test workflow (no lockfile is committed — `.gitignore` excludes it); `vitest` is now a declared devDependency (the `test` script referenced it undeclared)
- **`integration.test.mjs`**: TypeScript syntax (`interface`, parameter annotations, `as const`) removed — vitest collects it as a `.mjs` file, which must be valid JavaScript
- **`.cjs` hook tests used `describe`/`it` without importing them** — they only ran under vitest with `globals: true` (which no config sets), so the documented `node <test>` invocation and the npm scripts both failed; they now require `describe`/`it` from `node:test` and run under plain node. The CI `|| npx vitest` fallback steps were replaced with direct `node` invocations
- **vitest collection**: a new `vitest.config.ts` limits vitest to `*.test.ts`/`*.test.mjs` (the `.cjs` suites are plain node scripts run via the `test:*` npm scripts), so `npm test` passes
- **`plugin.json`**: removed `"shell": "bash"` (the hooks invoke `node` directly); added the PostToolUse hook entry the description promises
- **`package.json`**: `repository.url` now points at GitHub instead of the internal Gitea host; stale monorepo `repository.directory` removed; `peerDependencies` on `@qwen-code/qwen-code` removed — the package has no importable entry point, and npm auto-installs peers, so every `npm install` would pull the entire CLI for an extension that imports nothing from it

### Changed
- Version bumped to 1.0.2 across `package.json`, `qwen-extension.json`, `plugin.json`, and `getExtensionConfig()`

---

## [1.0.1] — 2026-12-25

### Fixed
- **Hooks never fired**: matcher and `tool_name` check used `RunCommand`; Qwen Code's shell tool is `run_shell_command` — corrected in `qwen-extension.json`, both hooks, the TS mirrors, tests, and docs
- **Hook script path did not resolve**: `${extensionId}` is not a hydrated manifest variable — replaced with `${extensionPath}${/}` in `qwen-extension.json`
- **Windows support**: hooks read `/dev/stdin` and wrote `/dev/stdout` (nonexistent on Windows, silently no-op) — switched to file descriptors 0/1
- **Double execution**: `pretooluse-rtk.cjs` ran its logic twice (duplicate top-level block plus redeclared helpers) — deduplicated to a single `run()`
- **Dead settings**: `QWEN_RTK_ENABLED`, `QWEN_RTK_SKIP_COMMANDS`, and `QWEN_RTK_SAVINGS_REPORT` were advertised in the manifest but never read by the hooks — now wired; `QWEN_RTK_FORCE_BYPASS` (documented in README/QWEN.md) implemented
- **Bogus npm dependency**: removed `"rtk": ">=0.40.0"` — RTK ships as a Rust binary (winget/brew/install script), not an npm package; the name would have been a typosquat vector
- **Context cost**: `contextFileName` no longer injects README.md into every request — QWEN.md only
- **`pretooluse-rtk.ts` rewrite check always false**: `execFileSync` returns a string, but the code checked `result.status === 0` (always `undefined`), and it passed only the first word to `rtk hook check` — now checks for the `rtk ` prefix on full-token output, matching the `.cjs` behavior
- `plugin.json`: referenced nonexistent `pretooluse-rtk.js` — corrected to `.cjs`; matcher corrected

### Changed
- Version bumped to 1.0.1; `peerDependencies.qwen-code` range corrected to `>=0.31.0`
- README/INSTALL: added Windows install path (winget + `qwen extensions link`)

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
