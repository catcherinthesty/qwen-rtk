/**
 * RTK PostToolUse hook — reports token savings after RTK-compressed commands.
 *
 * When Qwen Code's agent runs a command that was rewritten through RTK
 * (detected by the `_rtkRewritten` marker), this hook optionally reports
 * the savings using `rtk gain` analytics.
 *
 * Integration with Qwen Code's hook system:
 * - Fires on PostToolUse events
 * - Checks if the command was rewritten by RTK
 * - If so, optionally displays a savings summary
 */

import { readFileSync, writeFileSync } from 'node:fs';

/**
 * Check if the tool input was rewritten by RTK.
 */
function wasRewrittenByRtk(toolInput: unknown): boolean {
  if (typeof toolInput !== 'object' || toolInput === null) {
    return false;
  }
  const input = toolInput as Record<string, unknown>;
  return input['_rtkRewritten'] === true;
}

/**
 * Get RTK savings for a specific command using `rtk gain`.
 * Falls back gracefully if RTK is not installed.
 */
function getRtkSavings(): string | null {
  try {
    const { spawnSync } = require('node:child_process');
    const result = spawnSync('rtk', ['gain', '--history', '--limit', '1'], {
      encoding: 'utf-8',
      timeout: 10000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (result.status === 0 && result.stdout && result.stdout.trim()) {
      // Parse the savings line from rtk gain output
      const lines = result.stdout.trim().split('\n');
      // Look for lines with token savings info
      for (const line of lines) {
        if (line.toLowerCase().includes('saved') || line.includes('tokens')) {
          return line.trim();
        }
      }
      // Return last meaningful line if no specific savings line found
      const lastLine = lines[lines.length - 1]?.trim();
      if (lastLine && lastLine.length > 0) {
        return lastLine;
      }
    }
  } catch {
    // RTK not available — return null silently
  }
  return null;
}

/**
 * Main entry point.
 */
export async function run(): Promise<void> {
  try {
    const stdin = readFileSync('/dev/stdin', 'utf-8').trim();
    if (!stdin) {
      process.exit(0);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stdin);
    } catch {
      process.exit(0);
    }

    if (typeof parsed !== 'object' || parsed === null) {
      process.exit(0);
    }

    const input = parsed as Record<string, unknown>;
    const toolName = input['tool_name'];
    if (toolName !== 'RunCommand') {
      process.exit(0);
    }

    const toolInput = input['tool_input'];
    if (!wasRewrittenByRtk(toolInput)) {
      // Command was not rewritten by RTK — nothing to report
      process.exit(0);
    }

    // Command was rewritten — try to get savings info
    const savings = getRtkSavings();
    if (savings) {
      const output = JSON.stringify({
        continue: true,
        decision: 'allow',
        reason: 'RTK compression active',
        hookSpecificOutput: {
          additionalContext: `💡 RTK saved tokens on this command. ${savings}`,
        },
      });
      writeFileSync('/dev/stdout', output + '\n', 'utf-8');
    }
  } catch (err) {
    // Fail open — never break the agent
    process.exit(0);
  }
}

if (require.main === module) {
  run();
}
