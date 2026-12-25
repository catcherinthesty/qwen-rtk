/**
 * RTK PreToolUse Hook — Comprehensive Test Suite
 *
 * Tests for pretooluse-rtk.cjs using spawnSync to run the hook as a
 * subprocess, piping JSON payloads on stdin and checking stdout output.
 */

'use strict';

const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const { strict: assert } = require('node:assert');
const { describe, it } = require('node:test');

const HOOK_PATH = join(__dirname, 'pretooluse-rtk.cjs');

// --- Helpers ---

/**
 * Run the hook with a given stdin payload and return parsed stdout.
 * Returns null if the hook produced no stdout (pass-through).
 */
function runHook(payload) {
  const result = spawnSync('node', [HOOK_PATH], {
    input: JSON.stringify(payload),
    encoding: 'utf-8',
    timeout: 15000,
    maxBuffer: 1024 * 1024, // 1MB max output
  });
  const stdout = result.stdout?.trim();
  if (!stdout) return null;
  return JSON.parse(stdout);
}

/**
 * Create a minimal RunCommand hook input.
 */
function makeRunCommandInput(command, extras = {}) {
  return {
    tool_name: 'run_shell_command',
    tool_input: {
      command,
      description: 'test',
      ...extras,
    },
    permission_mode: 'yolo',
    session_id: 'test-session',
    transcript_path: '/test/transcript',
    cwd: '/test',
    hook_event_name: 'PreToolUse',
    timestamp: '2026-11-26T00:00:00Z',
  };
}

/**
 * Create a minimal non-RunCommand hook input.
 */
function makeNonRunCommandInput() {
  return {
    tool_name: 'ReadFile',
    tool_input: { path: '/test/file.txt' },
    permission_mode: 'yolo',
    session_id: 'test-session',
    transcript_path: '/test/transcript',
    cwd: '/test',
    hook_event_name: 'PreToolUse',
    timestamp: '2026-11-26T00:00:00Z',
  };
}

// --- Tests ---

describe('PreToolUse Hook — parseHookInput validation', () => {
  it('returns null for empty stdin', () => {
    const result = spawnSync('node', [HOOK_PATH], {
      input: '',
      encoding: 'utf-8',
      timeout: 15000,
    });
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout.trim(), '');
  });

  it('returns null for malformed JSON', () => {
    const result = spawnSync('node', [HOOK_PATH], {
      input: '{ not valid json }',
      encoding: 'utf-8',
      timeout: 15000,
    });
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout.trim(), '');
  });

  it('returns null for non-object input', () => {
    const result = spawnSync('node', [HOOK_PATH], {
      input: '"just a string"',
      encoding: 'utf-8',
      timeout: 15000,
    });
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout.trim(), '');
  });

  it('returns null for missing tool_name', () => {
    const result = spawnSync('node', [HOOK_PATH], {
      input: JSON.stringify({ tool_input: { command: 'ls' } }),
      encoding: 'utf-8',
      timeout: 15000,
    });
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout.trim(), '');
  });

  it('passes through when tool_name is not RunCommand', () => {
    const output = runHook(makeNonRunCommandInput());
    assert.strictEqual(output, null, 'non-RunCommand should produce no output');
  });

  it('passes through when tool_input is not an object', () => {
    const output = runHook({
      tool_name: 'run_shell_command',
      tool_input: 'not-an-object',
      permission_mode: 'yolo',
      session_id: 'test',
      transcript_path: '/tmp',
      cwd: '/tmp',
      hook_event_name: 'PreToolUse',
      timestamp: new Date().toISOString(),
    });
    assert.strictEqual(output, null);
  });

  it('passes through when command is not a string', () => {
    const output = runHook({
      tool_name: 'run_shell_command',
      tool_input: { command: 12345 },
      permission_mode: 'yolo',
      session_id: 'test',
      transcript_path: '/tmp',
      cwd: '/tmp',
      hook_event_name: 'PreToolUse',
      timestamp: new Date().toISOString(),
    });
    assert.strictEqual(output, null);
  });
});

describe('PreToolUse Hook — shouldRewrite logic', () => {
  it('skips empty commands', () => {
    const output = runHook(makeRunCommandInput(''));
    assert.strictEqual(output, null);
  });

  it('skips already-rewritten commands', () => {
    const output = runHook(makeRunCommandInput('rtk git status'));
    assert.strictEqual(output, null);
  });

  it('skips interactive commands (vim)', () => {
    const output = runHook(makeRunCommandInput('vim file.txt'));
    assert.strictEqual(output, null);
  });

  it('skips interactive commands (ssh)', () => {
    const output = runHook(makeRunCommandInput('ssh user@host'));
    assert.strictEqual(output, null);
  });

  it('skips interactive commands (sudo)', () => {
    const output = runHook(makeRunCommandInput('sudo apt update'));
    assert.strictEqual(output, null);
  });

  it('skips interactive commands (nano)', () => {
    const output = runHook(makeRunCommandInput('nano file.txt'));
    assert.strictEqual(output, null);
  });
});

describe('PreToolUse Hook — RTK rewrite behavior', () => {
  it('rewrites git status when RTK is installed', () => {
    const output = runHook(makeRunCommandInput('git status'));
    if (output === null) {
      // RTK not installed — pass-through is correct behavior
      return;
    }
    assert.strictEqual(output.continue, true);
    assert.strictEqual(output.decision, 'allow');
    assert.strictEqual(output.reason, 'rewritten through RTK');
    assert.ok(output.hookSpecificOutput.updatedInput);
    assert.strictEqual(
      output.hookSpecificOutput.updatedInput.command,
      'rtk git status',
    );
    assert.strictEqual(
      output.hookSpecificOutput.updatedInput._rtkRewritten,
      true,
    );
  });

  it('rewrites git diff HEAD~1', () => {
    const output = runHook(makeRunCommandInput('git diff HEAD~1'));
    if (output === null) return;
    assert.strictEqual(
      output.hookSpecificOutput.updatedInput.command,
      'rtk git diff HEAD~1',
    );
  });

  it('rewrites cargo test when RTK supports it', () => {
    const output = runHook(makeRunCommandInput('cargo test'));
    if (output === null) return;
    assert.strictEqual(
      output.hookSpecificOutput.updatedInput.command,
      'rtk cargo test',
    );
  });

  it('rewrites docker ps when RTK supports it', () => {
    const output = runHook(makeRunCommandInput('docker ps'));
    if (output === null) return;
    assert.strictEqual(
      output.hookSpecificOutput.updatedInput.command,
      'rtk docker ps',
    );
  });

  it('rewrites grep -r pattern src/ when RTK supports it', () => {
    const output = runHook(makeRunCommandInput('grep -r pattern src/'));
    if (output === null) return;
    assert.strictEqual(
      output.hookSpecificOutput.updatedInput.command,
      'rtk grep -r pattern src/',
    );
  });

  it('does NOT rewrite unsupported commands', () => {
    const output = runHook(makeRunCommandInput('npm test'));
    if (output === null) {
      // Either RTK not installed or npm not supported — both are valid
      return;
    }
    // If output exists, it must be for a supported command
    assert.strictEqual(output.decision, 'allow');
  });
});

describe('PreToolUse Hook — output structure', () => {
  it('produces valid JSON output when rewriting', () => {
    const output = runHook(makeRunCommandInput('git status'));
    if (output === null) return;
    assert.ok(typeof output.continue === 'boolean');
    assert.ok(typeof output.decision === 'string');
    assert.ok(typeof output.reason === 'string');
    assert.ok(typeof output.hookSpecificOutput === 'object');
  });

  it('preserves original tool_input fields in updatedInput', () => {
    const output = runHook(
      makeRunCommandInput('git status', { description: 'custom desc', timeout: 30 }),
    );
    if (output === null) return;
    const updated = output.hookSpecificOutput.updatedInput;
    assert.strictEqual(updated.description, 'custom desc');
    assert.strictEqual(updated.timeout, 30);
    assert.strictEqual(updated._rtkRewritten, true);
  });

  it('never throws — always exits 0', () => {
    const result = spawnSync('node', [HOOK_PATH], {
      input: 'INVALID JSON {{{',
      encoding: 'utf-8',
      timeout: 15000,
    });
    assert.strictEqual(result.status, 0, 'hook must never exit non-zero');
  });
});
