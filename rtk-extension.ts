/**
 * RTK Extension for Qwen Code
 *
 * Reference implementation of the RTK extension's hook logic. The shipped
 * extension is manifest-driven (see qwen-extension.json and hooks/*.cjs);
 * this module exposes the same decision logic as pure, unit-testable
 * functions.
 *
 * The @qwen-code/qwen-code package ships as a private CLI bundle with no
 * importable module entry point, so the hook contract types below are
 * defined locally to mirror the manifest hook schema. Keep them in sync
 * with the schema documented in design.md.
 *
 * Exports pure functions for unit testing:
 * - `isRtkAvailable`
 * - `rtkSupportsCommand`
 * - `shouldRewrite`
 * - `buildRewriteOutput`
 * - `wasRewrittenByRtk`
 * - `getRtkSavings`
 * - `shouldRewriteWithRtk`
 * - `getHooks`
 * - `getExtensionConfig`
 */

import { execSync } from 'node:child_process';

// --- Hook contract types (local mirror of Qwen Code's manifest hook schema) ---

export const HookEventName = {
  PreToolUse: 'PreToolUse',
  PostToolUse: 'PostToolUse',
} as const;

export const HookType = {
  Command: 'command',
  Function: 'function',
} as const;

export interface HookResult {
  continue: boolean;
  decision?: 'allow' | 'deny' | 'ask';
  reason?: string;
  hookSpecificOutput?: Record<string, unknown>;
}

export interface FunctionHook {
  type: typeof HookType.Function;
  name: string;
  description?: string;
  callback: (
    input: Record<string, unknown>,
    context?: Record<string, unknown>,
  ) => HookResult | Promise<HookResult>;
  errorMessage?: string;
  timeout?: number;
}

export interface HookDefinition {
  matcher?: string;
  sequential?: boolean;
  hooks: FunctionHook[];
}

// --- Helpers ---

/** Normalize execSync output to a string (mocks may hand back a Buffer). */
function toText(result: unknown): string {
  if (typeof result === 'string') return result;
  if (Buffer.isBuffer(result)) return result.toString('utf-8');
  return String(result ?? '');
}

// --- Pure Functions (exported for testing) ---

/**
 * Check if RTK is available on PATH.
 */
export function isRtkAvailable(): boolean {
  try {
    execSync('rtk --help', {
      stdio: ['ignore', 'ignore', 'ignore'],
      timeout: 5000,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if RTK supports rewriting the given command.
 * Delegates to `rtk hook check`, which prints the rewritten command
 * (prefixed with `rtk `) when supported, or a "no rewrite" message otherwise.
 */
export function rtkSupportsCommand(cmd: string): boolean {
  try {
    const parts = cmd.trim().split(/\s+/);
    const result = execSync(`rtk hook check ${parts.map((p) => `'${p}'`).join(' ')}`, {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    });
    return toText(result).trim().startsWith('rtk ');
  } catch {
    return false;
  }
}

// Commands that must never be rewritten (interactive sessions, credential
// prompts, streaming flags). Bare entries match the command alone; prefix
// entries match when followed by more tokens.
const INTERACTIVE_PREFIXES = [
  'vim ', 'vi ', 'nano', 'emacs', 'less ', 'more ', 'top ', 'htop ',
  'ssh', 'sudo', 'su ', 'passwd',
  'python -i', 'node -e', 'node -i',
  'curl -', 'wget -',
];

const INTERACTIVE_BARE = [
  'vim', 'vi', 'nano', 'emacs', 'less', 'more', 'top', 'htop',
  'ssh', 'sudo', 'su', 'passwd',
];

/**
 * Determine if a command should be rewritten through RTK.
 */
export function shouldRewrite(cmd: string): boolean {
  const trimmed = cmd.trim();
  if (!trimmed || trimmed.startsWith('rtk ')) return false;
  if (INTERACTIVE_BARE.includes(trimmed)) return false;
  for (const pattern of INTERACTIVE_PREFIXES) {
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
    const result = execSync('rtk gain --history', {
      encoding: 'utf-8',
      timeout: 10000,
    });
    const lines = toText(result).trim().split('\n');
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
          callback: async (input) => {
            // Only process run_shell_command tool calls
            if (input.tool_name !== 'run_shell_command') {
              return { continue: true };
            }

            const toolInput = input.tool_input;
            if (typeof toolInput !== 'object' || toolInput === null) {
              return { continue: true };
            }

            const fields = toolInput as Record<string, unknown>;
            const command = fields['command'];
            if (typeof command !== 'string') {
              return { continue: true };
            }

            // Skip if already rewritten by RTK
            if (fields['_rtkRewritten'] === true) {
              return { continue: true };
            }

            const decision = shouldRewriteWithRtk(command);
            if (!decision.rewrite) {
              return { continue: true };
            }

            return {
              continue: true,
              decision: 'allow',
              reason: decision.reason,
              hookSpecificOutput: {
                updatedInput: {
                  ...fields,
                  command: buildRewriteOutput(command),
                  _rtkRewritten: true,
                },
              },
            };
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
          callback: async (input) => {
            const toolInput = input.tool_input;
            if (
              typeof toolInput !== 'object' ||
              toolInput === null ||
              (toolInput as Record<string, unknown>)._rtkRewritten !== true
            ) {
              return { continue: true };
            }

            // Command was rewritten through RTK — report savings if available
            const savings = getRtkSavings();
            if (savings) {
              return {
                continue: true,
                decision: 'allow',
                reason: 'RTK compression active',
                hookSpecificOutput: {
                  additionalContext: `💡 RTK saved tokens on this command. ${savings}`,
                },
              };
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
    version: '1.0.2',
    hooks: getHooks(),
  };
}

// Default export for Qwen Code's extension loader
export default getExtensionConfig();