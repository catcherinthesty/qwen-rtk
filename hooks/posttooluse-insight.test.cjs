/**
 * RTK PostToolUse Hook — Comprehensive Test Suite
 *
 * Tests for posttooluse-insight.cjs using spawnSync to run the hook as a
 * subprocess, piping JSON payloads on stdin and checking stdout output.
 */

'use strict';

const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const { strict: assert } = require('node:assert');
const { describe, it } = require('node:test');

const HOOK_PATH = join(__dirname, 'posttooluse-insight.cjs');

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
    maxBuffer: 1024 * 1024,
  });
  const stdout = result.stdout?.trim();
  if (!stdout) return null;
  return JSON.parse(stdout);
}

/**
 * Create a minimal PostToolUse hook input.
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
    hook_event_name: 'PostToolUse',
    timestamp: '2026-11-26T00:00:00Z',
  };
}

/**
 * Create a minimal non-RunCommand hook input.
 */
function makeNonRunCommandInput() {
  return {
    tool_name: 'WriteFile',
    tool_input: { path: '/test/file.txt', content: 'hello' },
    permission_mode: 'yolo',
    session_id: 'test-session',
    transcript_path: '/test/transcript',
    cwd: '/test',
    hook_event_name: 'PostToolUse',
    timestamp: '2026-11-26T00:00:00Z',
  };
}

// --- Tests ---

describe('PostToolUse Hook — input validation', () => {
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
      input: '{ invalid json }',
      encoding: 'utf-8',
      timeout: 15000,
    });
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout.trim(), '');
  });

  it('passes through for non-RunCommand tool', () => {
    const output = runHook(makeNonRunCommandInput());
    assert.strictEqual(output, null);
  });

  it('passes through when tool_input is null', () => {
    const output = runHook({
      tool_name: 'run_shell_command',
      tool_input: null,
      permission_mode: 'yolo',
      session_id: 'test',
      transcript_path: '/tmp',
      cwd: '/tmp',
      hook_event_name: 'PostToolUse',
      timestamp: new Date().toISOString(),
    });
    assert.strictEqual(output, null);
  });
});

describe('PostToolUse Hook — _rtkRewritten detection', () => {
  it('skips when _rtkRewritten is false', () => {
    const output = runHook(
      makeRunCommandInput('git status', { _rtkRewritten: false }),
    );
    assert.strictEqual(output, null);
  });

  it('skips when _rtkRewritten is absent', () => {
    const output = runHook(makeRunCommandInput('git status'));
    assert.strictEqual(output, null);
  });

  it('skips when _rtkRewritten is null', () => {
    const output = runHook(
      makeRunCommandInput('git status', { _rtkRewritten: null }),
    );
    assert.strictEqual(output, null);
  });

  it('processes when _rtkRewritten is true', () => {
    const output = runHook(
      makeRunCommandInput('git status', { _rtkRewritten: true }),
    );
    if (output === null) {
      // RTK not installed — savings check is the next step
      return;
    }
    assert.strictEqual(output.decision, 'allow');
    assert.strictEqual(output.reason, 'RTK compression active');
  });
});

describe('PostToolUse Hook — savings output structure', () => {
  it('produces valid JSON with savings', () => {
    const output = runHook(
      makeRunCommandInput('git status', { _rtkRewritten: true }),
    );
    if (output === null) return;
    assert.ok(typeof output.continue === 'boolean');
    assert.ok(typeof output.decision === 'string');
    assert.ok(typeof output.reason === 'string');
    assert.ok(typeof output.hookSpecificOutput === 'object');
    assert.ok(
      typeof output.hookSpecificOutput.additionalContext === 'string',
    );
    assert.ok(
      output.hookSpecificOutput.additionalContext.includes('RTK saved tokens'),
    );
  });

  it('includes savings data in additionalContext', () => {
    const output = runHook(
      makeRunCommandInput('git status', { _rtkRewritten: true }),
    );
    if (output === null) return;
    const ctx = output.hookSpecificOutput.additionalContext;
    assert.ok(ctx.startsWith('💡 RTK saved tokens'));
  });

  it('handles RTK not installed gracefully', () => {
    // The hook itself calls `rtk gain --history` which may fail if RTK is not available.
    // But the hook should never throw — it should silently exit.
    const result = spawnSync('node', [HOOK_PATH], {
      input: JSON.stringify({
        tool_name: 'run_shell_command',
        tool_input: { _rtkRewritten: true, command: 'git status' },
        permission_mode: 'yolo',
        session_id: 'test',
        transcript_path: '/tmp',
        cwd: '/tmp',
        hook_event_name: 'PostToolUse',
        timestamp: new Date().toISOString(),
      }),
      encoding: 'utf-8',
      timeout: 15000,
    });
    assert.strictEqual(result.status, 0, 'hook must always exit 0');
  });
});

describe('PostToolUse Hook — edge cases', () => {
  it('handles commands with special characters', () => {
    const output = runHook(
      makeRunCommandInput("git log --oneline --all | grep 'FEATURE'", {
        _rtkRewritten: true,
      }),
    );
    if (output === null) return;
    assert.strictEqual(output.decision, 'allow');
  });

  it('handles very long commands', () => {
    const longCmd = 'echo ' + 'a'.repeat(5000);
    const output = runHook(makeRunCommandInput(longCmd, { _rtkRewritten: true }));
    // Even if RTK doesn't support echo, the hook should not crash
    if (output !== null) {
      assert.strictEqual(output.decision, 'allow');
    }
  });

  it('handles command with null tool_input', () => {
    const output = runHook({
      tool_name: 'run_shell_command',
      tool_input: null,
      permission_mode: 'yolo',
      session_id: 'test',
      transcript_path: '/tmp',
      cwd: '/tmp',
      hook_event_name: 'PostToolUse',
      timestamp: new Date().toISOString(),
    });
    assert.strictEqual(output, null);
  });
});
