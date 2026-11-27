/**
 * RTK PreToolUse hook — rewrites RunCommand tool calls through Rust Token Killer.
 *
 * When Qwen Code's agent issues a RunCommand tool call, this hook intercepts it,
 * checks if RTK is installed and supports the command, and rewrites the command
 * to `rtk <original-command>` if so. This compresses the command output before
 * it reaches the agent's context window.
 *
 * Integration with Qwen Code's hook system:
 * - Fires on PreToolUse events for the RunCommand tool
 * - Reads the command from tool_input.command
 * - If RTK supports the command, returns the rewritten command via updatedInput
 * - If RTK is unavailable or the command is not supported, passes through unchanged
 */

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

// Built-in command categories RTK supports — the full list lives in rtk/src/hooks/
// but this subset covers the most common agent commands. If rtk is available we
// delegate the real check to `rtk hook check <cmd>` which consults every filter.
const SUPPORTED_PREFIXES = [
  // Git family
  'git ',
  // Build / test
  'npm ', 'pnpm ', 'yarn ', 'bun ',
  'cargo ', 'make ', 'cmake ', 'gradle ',
  'go test', 'go build', 'go run',
  'pytest', 'python', 'pip ', 'uv ',
  'tsc', 'nx ', 'ng ',
  // Infrastructure
  'docker ', 'kubectl ', 'terraform ',
  // Search / file ops
  'grep', 'rg ', 'find ', 'ls ', 'tree ',
  // Status / info
  'git ', 'ssh ', 'curl ', 'wget ',
];

/**
 * Check if rtk is available on PATH.
 */
function hasRtk(): boolean {
  try {
    execFileSync('rtk', ['--help'], {
      stdio: ['ignore', 'ignore', 'ignore'],
      timeout: 5000,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Ask RTK whether it has a filter for the given command.
 * `rtk hook check <cmd>` exits 0 if the command is rewritten, 1 otherwise.
 */
function rtkSupportsCommand(cmd: string): boolean {
  try {
    // Extract the base command (first word) for the check
    const baseCmd = cmd.trim().split(/\s+/)[0]!;
    const result = execFileSync('rtk', ['hook', 'check', baseCmd], {
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5000,
    });
    // rtk hook check returns 0 when it will rewrite the command
    return result.status === 0;
  } catch {
    // If rtk check fails, assume no rewrite — safe fallback
    return false;
  }
}

/**
 * Check if the command should be rewritten through RTK.
 * We skip commands that are clearly internal, interactive, or already wrapped.
 */
function shouldRewrite(cmd: string): boolean {
  const trimmed = cmd.trim();
  // Skip empty or already-rtk commands
  if (!trimmed || trimmed.startsWith('rtk ') || trimmed.startsWith('rtk\t')) {
    return false;
  }
  // Skip interactive commands, prompts, editors, anything that needs a TTY
  const interactive = [
    'vim', 'vi', 'nano', 'emacs', 'less', 'more', 'top', 'htop',
    'ssh', 'sudo', 'su ', 'passwd', 'chsh',
    'python -i', 'node -e', 'node -i',
    'curl -', 'wget -',
  ];
  for (const pattern of interactive) {
    if (trimmed.startsWith(pattern)) {
      return false;
    }
  }
  // Skip commands with explicit output redirection (RTK compresses stdout anyway)
  if (trimmed.includes('2>&1') || trimmed.includes('> /dev/null')) {
    // Still rewrite — RTK handles these fine
  }
  return true;
}

/**
 * Main entry point — invoked by Qwen Code's hook runner.
 * Reads stdin as JSON with the hook input, returns the rewritten output.
 */
export async function run(): Promise<void> {
  // Read the hook input from stdin (Qwen Code's command hook convention)
  const stdin = require('node:fs').readFileSync('/dev/stdin', 'utf-8').trim();
  if (!stdin) {
    // No input — nothing to do
    process.exit(0);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stdin);
  } catch {
    // Malformed input — pass through
    process.exit(0);
  }

  if (typeof parsed !== 'object' || parsed === null) {
    process.exit(0);
  }

  const input = parsed as Record<string, unknown>;
  const toolName = input['tool_name'];
  if (toolName !== 'RunCommand') {
    // Not a command execution — skip
    process.exit(0);
  }

  const toolInput = input['tool_input'];
  if (typeof toolInput !== 'object' || toolInput === null) {
    process.exit(0);
  }

  const command = (toolInput as Record<string, unknown>)['command'];
  if (typeof command !== 'string') {
    process.exit(0);
  }

  // Check if we should rewrite
  if (!shouldRewrite(command)) {
    process.exit(0);
  }

  // Check if RTK is available
  if (!hasRtk()) {
    // RTK not installed — pass through unchanged
    process.exit(0);
  }

  // Check if RTK supports this command
  if (!rtkSupportsCommand(command)) {
    process.exit(0);
  }

  // Rewrite the command through RTK
  const rewritten = `rtk ${command}`;

  // Output the rewritten command as JSON
  const output = JSON.stringify({
    continue: true,
    decision: 'allow',
    reason: 'rewritten through RTK',
    hookSpecificOutput: {
      updatedInput: {
        ...(toolInput as Record<string, unknown>),
        command: rewritten,
        _rtkRewritten: true,
      },
    },
  });

  // Write to stdout — Qwen Code's hook runner will consume this
  require('node:fs').writeFileSync('/dev/stdout', output + '\n', 'utf-8');
  process.exit(0);
}

// Run when executed directly (command hook)
if (require.main === module) {
  run().catch(err => {
    console.error('RTK hook error:', err);
    process.exit(0); // Fail open — never break the agent
  });
}
