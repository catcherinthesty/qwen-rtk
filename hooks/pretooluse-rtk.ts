/**
 * RTK PreToolUse hook — rewrites run_shell_command tool calls through Rust Token Killer.
 *
 * When Qwen Code's agent issues a run_shell_command tool call, this hook intercepts it,
 * checks if RTK is installed and supports the command, and rewrites the command
 * to `rtk <original-command>` if so. This compresses the command output before
 * it reaches the agent's context window.
 *
 * Integration with Qwen Code's hook system:
 * - Fires on PreToolUse events for the run_shell_command tool
 * - Reads the command from tool_input.command
 * - If RTK supports the command, returns the rewritten command via updatedInput
 * - If RTK is unavailable or the command is not supported, passes through unchanged
 *
 * Env switches: QWEN_RTK_ENABLED=false, QWEN_RTK_SKIP_COMMANDS="a b",
 * QWEN_RTK_FORCE_BYPASS=true (same semantics as the .cjs hooks, which the
 * manifest actually wires up). Uses fd 0/1 for stdin/stdout — cross-platform.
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

// Qwen Code's shell tool name (the hooks docs match on ^run_shell_command$).
const TOOL_NAME = 'run_shell_command';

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
 * `rtk hook check <tokens...>` prints the rewritten command (starting with
 * "rtk ") when supported; a missing rtk binary throws, so this single check
 * also covers availability.
 */
function rtkSupportsCommand(cmd: string): boolean {
  try {
    const result = execFileSync('rtk', ['hook', 'check', ...cmd.trim().split(/\s+/)], {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    });
    return result.toString().trim().startsWith('rtk ');
  } catch {
    // If rtk is missing or the check fails, assume no rewrite — safe fallback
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
  return true;
}

/**
 * Env gates (same semantics as pretooluse-rtk.cjs).
 */
function isRtkEnabled(): boolean {
  return String(process.env.QWEN_RTK_ENABLED ?? 'true').toLowerCase() !== 'false';
}

function isSkippedCommand(cmd: string): boolean {
  const skip = String(process.env.QWEN_RTK_SKIP_COMMANDS ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const first = cmd.trim().split(/\s+/)[0] ?? '';
  return skip.includes(first);
}

function isForceBypass(): boolean {
  return String(process.env.QWEN_RTK_FORCE_BYPASS ?? 'false').toLowerCase() === 'true';
}

/**
 * Main entry point — invoked by Qwen Code's hook runner.
 * Reads stdin as JSON with the hook input, returns the rewritten output.
 */
export async function run(): Promise<void> {
  // Read the hook input from stdin via fd 0 (cross-platform, unlike /dev/stdin)
  const stdin = require('node:fs').readFileSync(0, 'utf-8').trim();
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
  if (toolName !== TOOL_NAME) {
    // Not a shell command execution — skip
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

  // Env gates
  if (!isRtkEnabled()) process.exit(0);
  if (isSkippedCommand(command)) process.exit(0);

  // Check if we should rewrite
  if (!shouldRewrite(command)) {
    process.exit(0);
  }

  const rewritten = { ...(toolInput as Record<string, unknown>), _rtkRewritten: true };

  if (isForceBypass()) {
    rewritten['command'] = `rtk bypass ${command}`;
    const bypassOutput = JSON.stringify({
      continue: true,
      decision: 'allow',
      reason: 'rewritten through RTK',
      hookSpecificOutput: { updatedInput: rewritten },
    });
    process.stdout.write(bypassOutput + '\n');
    process.exit(0);
  }

  // Check if RTK supports this command (also covers rtk availability)
  if (!rtkSupportsCommand(command)) {
    process.exit(0);
  }

  // Rewrite the command through RTK
  rewritten['command'] = `rtk ${command}`;

  // Output the rewritten command as JSON — Qwen Code's hook runner consumes stdout
  const output = JSON.stringify({
    continue: true,
    decision: 'allow',
    reason: 'rewritten through RTK',
    hookSpecificOutput: {
      updatedInput: rewritten,
    },
  });

  process.stdout.write(output + '\n');
  process.exit(0);
}

// Run when executed directly (command hook)
if (require.main === module) {
  run().catch(err => {
    console.error('RTK hook error:', err);
    process.exit(0); // Fail open — never break the agent
  });
}
