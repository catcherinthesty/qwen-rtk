#!/usr/bin/env node
/**
 * RTK PreToolUse Hook — Rewrites RunCommand calls through RTK.
 *
 * Reads hook input from stdin, checks if RTK supports the command,
 * and rewrites it to `rtk <command>` if so.
 *
 * Output: JSON with the rewritten command or pass-through.
 *
 * Exports pure functions for testing: `hasRtk`, `rtkSupportsCommand`,
 * `shouldRewrite`, `buildRewriteOutput`.
 */

'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

// --- Pure Functions (exported for testing) ---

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
 * @param {string} cmd - The full command string
 * @returns {boolean}
 */
function rtkSupportsCommand(cmd) {
  try {
    const result = execFileSync('rtk', ['hook', 'check', ...cmd.trim().split(/\s+/)], {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    });
    const output = result.toString().trim();
    return output.startsWith('rtk ');
  } catch {
    return false;
  }
}

/**
 * Determine if a command should be rewritten.
 * Skips: empty, already-rewritten, interactive commands.
 * @param {string} cmd
 * @returns {boolean}
 */
function shouldRewrite(cmd) {
  const trimmed = cmd.trim();
  if (!trimmed || trimmed.startsWith('rtk ')) return false;

  const interactive = [
    'vim ', 'vi ', 'nano', 'emacs', 'less ', 'more ', 'top ', 'htop ',
    'ssh', 'sudo', 'su ', 'passwd',
  ];
  for (const p of interactive) {
    if (trimmed.startsWith(p)) return false;
  }
  return true;
}

/**
 * Build the rewritten hook output JSON string.
 * @param {string} command - The original command
 * @param {Record<string, unknown>} toolInput - The original tool input
 * @returns {string} JSON output for stdout
 */
function buildRewriteOutput(command, toolInput) {
  const rewritten = { ...toolInput, command: `rtk ${command}`, _rtkRewritten: true };

  return JSON.stringify({
    continue: true,
    decision: 'allow',
    reason: 'rewritten through RTK',
    hookSpecificOutput: {
      updatedInput: rewritten,
    },
  });
}

// --- Main (executed when run directly) ---

function run() {
  try {
    const stdin = fs.readFileSync('/dev/stdin', 'utf-8').trim();
    if (!stdin) process.exit(0);

    let parsed;
    try { parsed = JSON.parse(stdin); } catch { process.exit(0); }
    if (typeof parsed !== 'object' || parsed === null) process.exit(0);

    if (parsed.tool_name !== 'RunCommand') process.exit(0);

    const toolInput = parsed.tool_input;
    if (typeof toolInput !== 'object' || toolInput === null) process.exit(0);

    const command = toolInput.command;
    if (typeof command !== 'string') process.exit(0);

    if (!shouldRewrite(command)) process.exit(0);
    if (!hasRtk()) process.exit(0);
    if (!rtkSupportsCommand(command)) process.exit(0);

    const output = buildRewriteOutput(command, toolInput);
    fs.writeFileSync('/dev/stdout', output + '\n', 'utf-8');
  } catch (err) {
    // Fail open — never break the agent
    process.exit(0);
  }
}

// Export for testing
module.exports = { hasRtk, rtkSupportsCommand, shouldRewrite, buildRewriteOutput, run };

// Execute when run as main
if (require.main === module) {
  run();
}

// --- Helpers ---

function hasRtk() {
  try {
    execFileSync('rtk', ['--help'], { stdio: 'ignore', timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

function rtkSupportsCommand(cmd) {
  try {
    const result = execFileSync('rtk', ['hook', 'check', ...cmd.trim().split(/\s+/)], {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    });
    // RTK returns the rewritten command on stdout if it supports rewriting
    const output = result.toString().trim();
    return output.startsWith('rtk ');
  } catch {
    return false;
  }
}

function shouldRewrite(cmd) {
  const trimmed = cmd.trim();
  if (!trimmed || trimmed.startsWith('rtk ')) return false;

  const interactive = [
    'vim ', 'vi ', 'nano', 'emacs', 'less ', 'more ', 'top ', 'htop ',
    'ssh', 'sudo', 'su ', 'passwd',
  ];
  for (const p of interactive) {
    if (trimmed.startsWith(p)) return false;
  }
  return true;
}

// --- Main ---

try {
  const stdin = fs.readFileSync('/dev/stdin', 'utf-8').trim();
  if (!stdin) process.exit(0);

  let parsed;
  try { parsed = JSON.parse(stdin); } catch { process.exit(0); }
  if (typeof parsed !== 'object' || parsed === null) process.exit(0);

  if (parsed.tool_name !== 'RunCommand') process.exit(0);

  const toolInput = parsed.tool_input;
  if (typeof toolInput !== 'object' || toolInput === null) process.exit(0);

  const command = toolInput.command;
  if (typeof command !== 'string') process.exit(0);

  if (!shouldRewrite(command)) process.exit(0);
  if (!hasRtk()) process.exit(0);
  if (!rtkSupportsCommand(command)) process.exit(0);

  // Rewrite
  const rewritten = { ...toolInput, command: `rtk ${command}`, _rtkRewritten: true };

  const output = JSON.stringify({
    continue: true,
    decision: 'allow',
    reason: 'rewritten through RTK',
    hookSpecificOutput: {
      updatedInput: rewritten,
    },
  });

  fs.writeFileSync('/dev/stdout', output + '\n', 'utf-8');
} catch (err) {
  // Fail open — never break the agent
  process.exit(0);
}
