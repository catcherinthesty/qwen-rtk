/**
 * RTK PostToolUse Hook — reports token savings after RTK-compressed commands.
 *
 * Reads hook input JSON from stdin (fd 0); fires only for commands the
 * PreToolUse hook marked with `_rtkRewritten`. Uses file descriptors 0/1
 * instead of /dev/stdin|stdout so it works on Windows, Linux, and macOS.
 *
 * Env switches:
 * - QWEN_RTK_SAVINGS_REPORT=false  disable the savings hint (default: on)
 *
 * Fail-open: every error path exits 0 with no output.
 *
 * Exports pure functions for testing: wasRewrittenByRtk, isSavingsReportEnabled,
 * getRtkSavings, buildSavingsOutput, run.
 */

'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

// Qwen Code's shell tool name (the hooks docs match on ^run_shell_command$).
const TOOL_NAME = 'run_shell_command';

/**
 * Check if the tool input was rewritten by RTK.
 * @param {unknown} toolInput
 * @returns {boolean}
 */
function wasRewrittenByRtk(toolInput) {
  if (typeof toolInput !== 'object' || toolInput === null) return false;
  return toolInput._rtkRewritten === true;
}

/**
 * QWEN_RTK_SAVINGS_REPORT gate (default: enabled).
 * @returns {boolean}
 */
function isSavingsReportEnabled() {
  return String(process.env.QWEN_RTK_SAVINGS_REPORT ?? 'true').toLowerCase() !== 'false';
}

/**
 * Get RTK savings info from `rtk gain --history`.
 * @returns {string|null}
 */
function getRtkSavings() {
  try {
    const result = execFileSync('rtk', ['gain', '--history'], {
      encoding: 'utf-8',
      timeout: 10000,
    });
    const lines = result.trim().split('\n');
    for (const line of lines) {
      const l = line.toLowerCase();
      if (l.includes('saved') || l.includes('tokens') || l.includes('%')) {
        return line.trim();
      }
    }
    return lines[lines.length - 1]?.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Build the savings report JSON output.
 * @param {string} savings
 * @returns {string} JSON output for stdout
 */
function buildSavingsOutput(savings) {
  return JSON.stringify({
    continue: true,
    decision: 'allow',
    reason: 'RTK compression active',
    hookSpecificOutput: {
      additionalContext: `💡 RTK saved tokens on this command. ${savings}`,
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
    if (!wasRewrittenByRtk(toolInput)) process.exit(0);

    if (!isSavingsReportEnabled()) process.exit(0);

    const savings = getRtkSavings();
    if (savings) {
      process.stdout.write(buildSavingsOutput(savings) + '\n');
    }
  } catch {
    // Fail open — never break the agent
    process.exit(0);
  }
}

// Export for testing
module.exports = {
  wasRewrittenByRtk,
  isSavingsReportEnabled,
  getRtkSavings,
  buildSavingsOutput,
  run,
};

// Execute when run as main
if (require.main === module) {
  run();
}
