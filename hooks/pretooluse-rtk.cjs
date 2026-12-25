#!/usr/bin/env node
/**
 * RTK PreToolUse Hook — rewrites run_shell_command calls through RTK.
 *
 * Reads the hook input JSON from stdin (fd 0), checks whether RTK supports
 * the command, and rewrites it to `rtk <command>` (or `rtk bypass <command>`
 * when QWEN_RTK_FORCE_BYPASS=true). Uses file descriptors 0/1 instead of
 * /dev/stdin|stdout so it works on Windows, Linux, and macOS.
 *
 * Env switches (advertised in qwen-extension.json settings):
 * - QWEN_RTK_ENABLED=false        disable rewriting entirely
 * - QWEN_RTK_SKIP_COMMANDS="a b"  never rewrite these first words
 * - QWEN_RTK_FORCE_BYPASS=true    rewrite everything through `rtk bypass`
 *
 * Fail-open: every error path exits 0 with no output.
 *
 * Exports pure functions for testing: hasRtk, rtkSupportsCommand,
 * shouldRewrite, isRtkEnabled, getSkipCommands, isSkippedCommand,
 * isForceBypass, buildRewriteOutput, run.
 */

'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

// Qwen Code's shell tool name (the hooks docs match on ^run_shell_command$).
const TOOL_NAME = 'run_shell_command';

const INTERACTIVE_PREFIXES = [
  'vim ', 'vi ', 'nano', 'emacs', 'less ', 'more ', 'top ', 'htop ',
  'ssh', 'sudo', 'su ', 'passwd',
];

/**
 * Check if RTK is available on PATH.
 * @returns {boolean}
 */
function hasRtk() {
  try {
    execFileSync('rtk', ['--help'], { stdio: 'ignore', timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if RTK supports rewriting the given command.
 * `rtk hook check <tokens...>` prints the rewritten command (starting with
 * "rtk ") when supported; a missing rtk binary throws, so this single check
 * also covers availability.
 * @param {string} cmd - the full command string
 * @returns {boolean}
 */
function rtkSupportsCommand(cmd) {
  try {
    const result = execFileSync('rtk', ['hook', 'check', ...cmd.trim().split(/\s+/)], {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    });
    return result.toString().trim().startsWith('rtk ');
  } catch {
    return false;
  }
}

/**
 * Determine if the command should be rewritten.
 * Skips: empty, already-rewritten, interactive commands.
 * @param {string} cmd
 * @returns {boolean}
 */
function shouldRewrite(cmd) {
  const trimmed = cmd.trim();
  if (!trimmed || trimmed.startsWith('rtk ')) return false;
  for (const p of INTERACTIVE_PREFIXES) {
    if (trimmed.startsWith(p)) return false;
  }
  return true;
}

/**
 * QWEN_RTK_ENABLED gate (default: enabled).
 * @returns {boolean}
 */
function isRtkEnabled() {
  return String(process.env.QWEN_RTK_ENABLED ?? 'true').toLowerCase() !== 'false';
}

/**
 * Commands listed in QWEN_RTK_SKIP_COMMANDS (matched on first word).
 * @returns {string[]}
 */
function getSkipCommands() {
  return String(process.env.QWEN_RTK_SKIP_COMMANDS ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Whether this command's first word is in the skip list.
 * @param {string} cmd
 * @returns {boolean}
 */
function isSkippedCommand(cmd) {
  const first = cmd.trim().split(/\s+/)[0] ?? '';
  return getSkipCommands().includes(first);
}

/**
 * QWEN_RTK_FORCE_BYPASS gate (default: off).
 * @returns {boolean}
 */
function isForceBypass() {
  return String(process.env.QWEN_RTK_FORCE_BYPASS ?? 'false').toLowerCase() === 'true';
}

/**
 * Build the rewritten hook output JSON string.
 * @param {string} command - the original command
 * @param {Record<string, unknown>} toolInput - the original tool input
 * @param {string} [prefix] - "rtk " (default) or "rtk bypass "
 * @returns {string} JSON output for stdout
 */
function buildRewriteOutput(command, toolInput, prefix = 'rtk ') {
  const rewritten = { ...toolInput, command: `${prefix}${command}`, _rtkRewritten: true };

  return JSON.stringify({
    continue: true,
    decision: 'allow',
    reason: 'rewritten through RTK',
    hookSpecificOutput: {
      updatedInput: rewritten,
    },
  });
}

/**
 * Main entry point (invoked by Qwen Code's hook runner).
 */
function run() {
  try {
    // fd 0 instead of /dev/stdin — works on Windows too.
    const stdin = fs.readFileSync(0, 'utf-8').trim();
    if (!stdin) process.exit(0);

    let parsed;
    try { parsed = JSON.parse(stdin); } catch { process.exit(0); }
    if (typeof parsed !== 'object' || parsed === null) process.exit(0);

    if (parsed.tool_name !== TOOL_NAME) process.exit(0);

    const toolInput = parsed.tool_input;
    if (typeof toolInput !== 'object' || toolInput === null) process.exit(0);

    const command = toolInput.command;
    if (typeof command !== 'string') process.exit(0);

    if (!isRtkEnabled()) process.exit(0);
    if (!shouldRewrite(command)) process.exit(0);
    if (isSkippedCommand(command)) process.exit(0);

    if (isForceBypass()) {
      process.stdout.write(buildRewriteOutput(command, toolInput, 'rtk bypass ') + '\n');
      process.exit(0);
    }

    if (!rtkSupportsCommand(command)) process.exit(0);

    process.stdout.write(buildRewriteOutput(command, toolInput) + '\n');
  } catch {
    // Fail open — never break the agent
    process.exit(0);
  }
}

// Export for testing
module.exports = {
  hasRtk,
  rtkSupportsCommand,
  shouldRewrite,
  isRtkEnabled,
  getSkipCommands,
  isSkippedCommand,
  isForceBypass,
  buildRewriteOutput,
  run,
};

// Execute when run as main
if (require.main === module) {
  run();
}
