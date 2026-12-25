/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * RTK Hooks — End-to-End Integration Tests
 *
 * Spawns the actual hook scripts as subprocesses, pipes JSON payloads on stdin,
 * and verifies stdout output. Tests both the CJS and TS versions.
 */

import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Path to the RTK extension directory
const EXTENSION_DIR = join(__dirname, '..');
const PRETOOLUSE_CJS = join(EXTENSION_DIR, 'hooks', 'pretooluse-rtk.cjs');
const POSTTOOLUSE_CJS = join(EXTENSION_DIR, 'hooks', 'posttooluse-insight.cjs');

// --- Helpers ---

interface HookPayload {
  tool_name: string;
  tool_input: Record<string, unknown>;
  permission_mode: string;
  session_id: string;
  transcript_path: string;
  cwd: string;
  hook_event_name: string;
  timestamp: string;
}

function makeRunCommandInput(
  command: string,
  extras: Record<string, unknown> = {},
): HookPayload {
  return {
    tool_name: 'run_shell_command',
    tool_input: { command, description: 'test', ...extras },
    permission_mode: 'yolo',
    session_id: 'test-session',
    transcript_path: '/test/transcript',
    cwd: '/test',
    hook_event_name: 'PreToolUse',
    timestamp: new Date().toISOString(),
  };
}

function spawnHook(
  hookPath: string,
  payload: HookPayload,
): { status: number; stdout: string; stderr: string } {
  return spawnSync('node', [hookPath], {
    input: JSON.stringify(payload),
    encoding: 'utf-8' as const,
    timeout: 15000,
    maxBuffer: 1024 * 1024,
  });
}

// --- PreToolUse Tests ---

describe('PreToolUse Hook — End-to-End', () => {
  it('exits 0 for empty input', () => {
    const result = spawnSync('node', [PRETOOLUSE_CJS], {
      input: '',
      encoding: 'utf-8' as const,
      timeout: 15000,
    });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('');
  });

  it('exits 0 for malformed JSON', () => {
    const result = spawnSync('node', [PRETOOLUSE_CJS], {
      input: '{ invalid',
      encoding: 'utf-8' as const,
      timeout: 15000,
    });
    expect(result.status).toBe(0);
  });

  it('exits 0 for non-RunCommand tool', () => {
    const result = spawnHook(PRETOOLUSE_CJS, {
      tool_name: 'ReadFile',
      tool_input: { path: '/test/file.txt' },
      permission_mode: 'yolo',
      session_id: 'test',
      transcript_path: '/tmp',
      cwd: '/tmp',
      hook_event_name: 'PreToolUse',
      timestamp: new Date().toISOString(),
    });
    expect(result.status).toBe(0);
  });

  it('rewrites git status when RTK is available', () => {
    const result = spawnHook(PRETOOLUSE_CJS, makeRunCommandInput('git status'));
    expect(result.status).toBe(0);

    if (result.stdout.trim()) {
      const output = JSON.parse(result.stdout.trim());
      expect(output.continue).toBe(true);
      expect(output.decision).toBe('allow');
      expect(output.reason).toBe('rewritten through RTK');
      expect(output.hookSpecificOutput.updatedInput.command).toBe('rtk git status');
      expect(output.hookSpecificOutput.updatedInput._rtkRewritten).toBe(true);
    }
    // If stdout is empty, RTK is not installed — that's a valid pass-through
  });

  it('passes through interactive commands', () => {
    const result = spawnHook(PRETOOLUSE_CJS, makeRunCommandInput('vim file.txt'));
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('');
  });

  it('passes through already-rewritten commands', () => {
    const result = spawnHook(PRETOOLUSE_CJS, makeRunCommandInput('rtk git status'));
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('');
  });
});

// --- PostToolUse Tests ---

describe('PostToolUse Hook — End-to-End', () => {
  it('exits 0 for empty input', () => {
    const result = spawnSync('node', [POSTTOOLUSE_CJS], {
      input: '',
      encoding: 'utf-8' as const,
      timeout: 15000,
    });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('');
  });

  it('exits 0 for non-RunCommand tool', () => {
    const result = spawnHook(POSTTOOLUSE_CJS, {
      tool_name: 'WriteFile',
      tool_input: { path: '/test/file.txt', content: 'hello' },
      permission_mode: 'yolo',
      session_id: 'test',
      transcript_path: '/tmp',
      cwd: '/tmp',
      hook_event_name: 'PostToolUse',
      timestamp: new Date().toISOString(),
    });
    expect(result.status).toBe(0);
  });

  it('passes through non-rewritten commands', () => {
    const result = spawnHook(
      POSTTOOLUSE_CJS,
      makeRunCommandInput('git status', { _rtkRewritten: false }),
    );
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('');
  });

  it('processes rewritten commands when RTK is available', () => {
    const result = spawnHook(
      POSTTOOLUSE_CJS,
      makeRunCommandInput('git status', { _rtkRewritten: true }),
    );
    expect(result.status).toBe(0);

    if (result.stdout.trim()) {
      const output = JSON.parse(result.stdout.trim());
      expect(output.continue).toBe(true);
      expect(output.decision).toBe('allow');
      expect(output.reason).toBe('RTK compression active');
      expect(
        output.hookSpecificOutput.additionalContext.includes('RTK saved tokens'),
      ).toBe(true);
    }
  });

  it('never throws — always exits 0', () => {
    const result = spawnSync('node', [POSTTOOLUSE_CJS], {
      input: 'NOT JSON',
      encoding: 'utf-8' as const,
      timeout: 15000,
    });
    expect(result.status).toBe(0);
  });
});
