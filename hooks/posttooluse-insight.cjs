/**
 * RTK PostToolUse Hook — Reports token savings after RTK-compressed commands.
 *
 * Reads hook input from stdin, checks if the command was rewritten by RTK,
 * and optionally reports savings via `rtk gain`.
 *
 * Exports pure functions for testing: `wasRewrittenByRtk`, `getRtkSavings`,
 * `buildSavingsOutput`.
 */

'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

// --- Pure Functions (exported for testing) ---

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
    if (!wasRewrittenByRtk(toolInput)) process.exit(0);

    const savings = getRtkSavings();
    if (savings) {
      const output = buildSavingsOutput(savings);
      fs.writeFileSync('/dev/stdout', output + '\n', 'utf-8');
    }
  } catch (err) {
    // Fail open
    process.exit(0);
  }
}

// Export for testing
module.exports = { wasRewrittenByRtk, getRtkSavings, buildSavingsOutput, run };

// Execute when run as main
if (require.main === module) {
  run();
}
