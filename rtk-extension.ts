/**
 * RTK Extension for Qwen Code
 *
 * This module is the entry point for the RTK extension. It registers hooks
 * that intercept Qwen Code's tool execution and rewrite commands through RTK
 * (Rust Token Killer) for token compression.
 *
 * The extension uses Qwen Code's hook system:
 * - PreToolUse: Rewrites run_shell_command calls through RTK
 * - PostToolUse: Reports savings summaries
 *
 * Exports pure functions for unit testing:
 * - `isRtkAvailable`
 * - `rtkSupportsCommand`
 * - `shouldRewrite`
 * - `buildRewriteOutput`
 * - `wasRewrittenByRtk`
 * - `getRtkSavings`
 */

import type { HookDefinition } from '@qwen-code/qwen-code-core/hooks/types.js';
import { HookEventName, HookType } from '@qwen-code/qwen-code-core/hooks/types.js';
import { execSync } from 'node:child_process';

// --- Pure Functions (exported for testing) ---

/**
 * Check if RTK is available on PATH.
 */
export function isRtkAvailable(): boolean {
  try {
    execSync('rtk --help', { stdio: ['ignore', 'ignore', 'ignore'], timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if RTK supports rewriting the given command.
 */
export function rtkSupportsCommand(cmd: string): boolean {
  try {
    const parts = cmd.trim().split(/\s+/);
    const result = execSync(`rtk hook check ${parts.map(p => `'${p}'`).join(' ')}`, {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    });
    return result.trim().startsWith('rtk ');
  } catch {
    return false;
  }
}

/**
 * Determine if a command should be rewritten through RTK.
 */
export function shouldRewrite(cmd: string): boolean {
  const trimmed = cmd.trim();
  if (!trimmed || trimmed.startsWith('rtk ')) return false;

  const interactive = [
    'vim ', 'vi ', 'nano', 'emacs', 'less ', 'more ', 'top ', 'htop ',
    'ssh', 'sudo', 'su ', 'passwd', 'chsh',
    'python -i', 'node -e', 'node -i',
    'curl -', 'wget -',
  ];
  for (const pattern of interactive) {
    if (trimmed.startsWith(pattern)) return false;
  }
  return true;
}

/**
 * Build the rewritten command string.
 */
export function buildRewriteOutput(command: string): string {
  return `rtk ${command}`;
}

/**
 * Check if tool input was rewritten by RTK.
 */
export function wasRewrittenByRtk(toolInput: unknown): boolean {
  if (typeof toolInput !== 'object' || toolInput === null) return false;
  return (toolInput as Record<string, unknown>)._rtkRewritten === true;
}

/**
 * Get RTK savings info.
 */
export function getRtkSavings(): string | null {
  try {
    const result = execSync('rtk gain --history 2>/dev/null', {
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
 * Determine if a command should be rewritten (full check including RTK availability).
 */
export function shouldRewriteWithRtk(command: string): { rewrite: boolean; reason: string } {
  if (!shouldRewrite(command)) {
    return { rewrite: false, reason: 'command should not be rewritten' };
  }
  if (!isRtkAvailable()) {
    return { rewrite: false, reason: 'RTK not available' };
  }
  if (!rtkSupportsCommand(command)) {
    return { rewrite: false, reason: 'RTK does not support this command' };
  }
  return { rewrite: true, reason: 'rewritten through RTK' };
}

/**
 * Check if RTK is available on PATH.
 */
function isRtkAvailable(): boolean {
  try {
    const { execSync } = require('node:child_process');
    execSync('rtk --version', {
      stdio: ['ignore', 'ignore', 'ignore'],
      timeout: 5000,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get the list of commands RTK supports for rewriting.
 * Returns an empty array if RTK is not available.
 */
function getRtkSupportedCommands(): string[] {
  if (!isRtkAvailable()) {
    return [];
  }
  try {
    const { execSync } = require('node:child_process');
    const output = execSync('rtk discover --json 2>/dev/null', {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 10000,
    }).toString();
    const parsed = JSON.parse(output);
    if (Array.isArray(parsed)) {
      return parsed.map((item: { command?: string }) => item.command || '');
    }
  } catch {
    // Fallback to empty list
  }
  return [];
}

/**
 * Build the hook definitions for this extension.
 * These hooks will be registered with Qwen Code's HookSystem.
 */
export function getHooks(): Record<string, HookDefinition[]> {
  const hooks: Record<string, HookDefinition[]> = {};

  // PreToolUse hook: rewrite commands through RTK
  hooks[HookEventName.PreToolUse] = [
    {
      matcher: 'run_shell_command',
      sequential: false,
      hooks: [
        {
          type: HookType.Function,
          name: 'rtk-pretooluse-rewrite',
          description:
            'Rewrite shell commands through RTK for token compression',
          callback: async (input, context) => {
            // Only process run_shell_command tool calls
            if (
              typeof input.tool_name !== 'string' ||
              input.tool_name !== 'run_shell_command'
            ) {
              return { continue: true };
            }

            const toolInput = input.tool_input as Record<string, unknown>;
            const command = toolInput['command'] as string | undefined;

            if (!command || typeof command !== 'string') {
              return { continue: true };
            }

            // Skip if already rewritten by RTK
            if ((toolInput['_rtkRewritten'] as boolean) === true) {
              return { continue: true };
            }

            // Skip interactive or special commands
            const skipPatterns = [
              'vim', 'vi', 'nano', 'emacs', 'less', 'more', 'top',
              'ssh', 'sudo', 'su ', 'passwd',
              'rtk ',
            ];
            for (const pattern of skipPatterns) {
              if (command.trim().startsWith(pattern)) {
                return { continue: true };
              }
            }

            // Check if RTK supports this command
            if (!isRtkAvailable()) {
              return { continue: true };
            }

            // Delegate to RTK for the rewrite decision
            try {
              const { execSync } = require('node:child_process');
              const baseCmd = command.trim().split(/\s+/)[0]!;
              const result = execSync(
                `rtk hook check ${JSON.stringify(baseCmd)} 2>/dev/null`,
                { stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 },
              );

              // If RTK supports the command, rewrite it
              if (result.toString().trim() !== '') {
                toolInput['command'] = `rtk ${command}`;
                toolInput['_rtkRewritten'] = true;
                return {
                  continue: true,
                  decision: 'allow',
                  reason: `rewritten through RTK`,
                  hookSpecificOutput: {
                    updatedInput: toolInput,
                  },
                };
              }
            } catch {
              // RTK check failed — pass through unchanged
            }

            return { continue: true };
          },
          errorMessage: 'RTK hook failed — command passes through unchanged',
          timeout: 10000,
        },
      ],
    },
  ];

  // PostToolUse hook: optionally report savings
  hooks[HookEventName.PostToolUse] = [
    {
      matcher: 'run_shell_command',
      sequential: false,
      hooks: [
        {
          type: HookType.Function,
          name: 'rtk-posttooluse-insight',
          description: 'Report RTK token savings after compressed commands',
          callback: async (input, context) => {
            const toolInput = input.tool_input as Record<string, unknown>;
            if (
              typeof toolInput !== 'object' ||
              toolInput === null ||
              (toolInput['_rtkRewritten'] as boolean) !== true
            ) {
              return { continue: true };
            }

            // Command was rewritten through RTK — try to get savings info
            try {
              const { execSync } = require('node:child_process');
              const result = execSync('rtk gain --history --limit 1', {
                stdio: ['ignore', 'pipe', 'ignore'],
                timeout: 10000,
              }).toString();

              const savingsLine = result
                .trim()
                .split('\n')
                .pop();

              if (savingsLine && savingsLine.trim()) {
                return {
                  continue: true,
                  decision: 'allow',
                  reason: 'RTK compression active',
                  hookSpecificOutput: {
                    additionalContext: `💡 RTK saved tokens on this command. ${savingsLine.trim()}`,
                  },
                };
              }
            } catch {
              // RTK not available or failed — silently pass through
            }

            return { continue: true };
          },
          errorMessage: 'RTK savings report failed',
          timeout: 10000,
        },
      ],
    },
  ];

  return hooks;
}

/**
 * Extension configuration for RTK.
 * This is what Qwen Code's ExtensionManager reads to set up the extension.
 */
export function getExtensionConfig(): {
  name: string;
  version: string;
  hooks?: Record<string, HookDefinition[]>;
} {
  return {
    name: 'rtk',
    version: '1.0.0',
    hooks: getHooks(),
  };
}

// Default export for Qwen Code's extension loader
export default getExtensionConfig();
