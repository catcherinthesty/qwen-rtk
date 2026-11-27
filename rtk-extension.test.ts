/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * RTK Extension — Comprehensive Test Suite
 *
 * Tests for the pure functions exported by rtk-extension.ts:
 * - isRtkAvailable
 * - rtkSupportsCommand
 * - shouldRewrite
 * - buildRewriteOutput
 * - wasRewrittenByRtk
 * - getRtkSavings
 * - shouldRewriteWithRtk
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  isRtkAvailable,
  rtkSupportsCommand,
  shouldRewrite,
  buildRewriteOutput,
  wasRewrittenByRtk,
  getRtkSavings,
  shouldRewriteWithRtk,
  getHooks,
  getExtensionConfig,
} from './rtk-extension.js';

// Mock execSync for functions that call RTK
const mockExecSync = vi.fn();
vi.mock('node:child_process', () => ({
  execSync: (...args: unknown[]) => mockExecSync(...args),
}));

describe('RTK Extension — Pure Functions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // -------------------------------------------------------------------------
  // shouldRewrite — pure function, no mocks needed
  // -------------------------------------------------------------------------

  describe('shouldRewrite', () => {
    it('rejects empty strings', () => {
      expect(shouldRewrite('')).toBe(false);
      expect(shouldRewrite('   ')).toBe(false);
    });

    it('rejects already-rewritten commands', () => {
      expect(shouldRewrite('rtk git status')).toBe(false);
      expect(shouldRewrite('rtk  git status')).toBe(false);
    });

    it('rejects interactive commands', () => {
      expect(shouldRewrite('vim file.txt')).toBe(false);
      expect(shouldRewrite('vi file.txt')).toBe(false);
      expect(shouldRewrite('nano file.txt')).toBe(false);
      expect(shouldRewrite('emacs file.txt')).toBe(false);
      expect(shouldRewrite('less file.txt')).toBe(false);
      expect(shouldRewrite('more file.txt')).toBe(false);
      expect(shouldRewrite('top')).toBe(false);
      expect(shouldRewrite('htop')).toBe(false);
      expect(shouldRewrite('ssh user@host')).toBe(false);
      expect(shouldRewrite('sudo apt update')).toBe(false);
      expect(shouldRewrite('su -')).toBe(false);
      expect(shouldRewrite('passwd')).toBe(false);
    });

    it('rejects python interactive modes', () => {
      expect(shouldRewrite('python -i script.py')).toBe(false);
      expect(shouldRewrite('node -i')).toBe(false);
    });

    it('accepts normal commands', () => {
      expect(shouldRewrite('git status')).toBe(true);
      expect(shouldRewrite('git diff HEAD~1')).toBe(true);
      expect(shouldRewrite('cargo test')).toBe(true);
      expect(shouldRewrite('docker ps')).toBe(true);
      expect(shouldRewrite('ls -la')).toBe(true);
      expect(shouldRewrite('grep -r pattern src/')).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // buildRewriteOutput — pure function
  // -------------------------------------------------------------------------

  describe('buildRewriteOutput', () => {
    it('prepends rtk to the command', () => {
      expect(buildRewriteOutput('git status')).toBe('rtk git status');
    });

    it('handles commands with arguments', () => {
      expect(buildRewriteOutput('git diff HEAD~1 --stat')).toBe(
        'rtk git diff HEAD~1 --stat',
      );
    });

    it('handles commands with pipes', () => {
      expect(buildRewriteOutput('git log --oneline | head -20')).toBe(
        'rtk git log --oneline | head -20',
      );
    });
  });

  // -------------------------------------------------------------------------
  // wasRewrittenByRtk — pure function
  // -------------------------------------------------------------------------

  describe('wasRewrittenByRtk', () => {
    it('detects _rtkRewritten: true', () => {
      expect(wasRewrittenByRtk({ _rtkRewritten: true })).toBe(true);
    });

    it('rejects _rtkRewritten: false', () => {
      expect(wasRewrittenByRtk({ _rtkRewritten: false })).toBe(false);
    });

    it('rejects missing _rtkRewritten', () => {
      expect(wasRewrittenByRtk({ command: 'git status' })).toBe(false);
    });

    it('rejects null/undefined', () => {
      expect(wasRewrittenByRtk(null)).toBe(false);
      expect(wasRewrittenByRtk(undefined)).toBe(false);
      expect(wasRewrittenByRtk('string')).toBe(false);
      expect(wasRewrittenByRtk(42)).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // isRtkAvailable — mocked execSync
  // -------------------------------------------------------------------------

  describe('isRtkAvailable', () => {
    it('returns true when rtk --help succeeds', () => {
      mockExecSync.mockReturnValue(Buffer.from('rtk 0.49.0'));
      expect(isRtkAvailable()).toBe(true);
    });

    it('returns false when rtk --help throws', () => {
      mockExecSync.mockImplementation(() => {
        throw new Error('ENOENT: rtk not found');
      });
      expect(isRtkAvailable()).toBe(false);
    });

    it('returns false on timeout', () => {
      mockExecSync.mockImplementation(() => {
        throw new Error('ETIMEDOUT');
      });
      expect(isRtkAvailable()).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // rtkSupportsCommand — mocked execSync
  // -------------------------------------------------------------------------

  describe('rtkSupportsCommand', () => {
    it('returns true when RTK returns a rewritten command', () => {
      mockExecSync.mockReturnValue(Buffer.from('rtk git status'));
      expect(rtkSupportsCommand('git status')).toBe(true);
    });

    it('returns false when RTK returns no rewrite', () => {
      mockExecSync.mockReturnValue(Buffer.from('No rewrite for: npm test'));
      expect(rtkSupportsCommand('npm test')).toBe(false);
    });

    it('returns false when RTK throws', () => {
      mockExecSync.mockImplementation(() => {
        throw new Error('ENOENT');
      });
      expect(rtkSupportsCommand('git status')).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // getRtkSavings — mocked execSync
  // -------------------------------------------------------------------------

  describe('getRtkSavings', () => {
    it('extracts line with "saved" keyword', () => {
      mockExecSync.mockReturnValue(
        Buffer.from('Total commands: 50\nRTK saved tokens: 12500'),
      );
      expect(getRtkSavings()).toBe('RTK saved tokens: 12500');
    });

    it('extracts line with "%" keyword', () => {
      mockExecSync.mockReturnValue(
        Buffer.from('rtk git status — 87.3% reduction'),
      );
      expect(getRtkSavings()).toBe('rtk git status — 87.3% reduction');
    });

    it('extracts line with "tokens" keyword', () => {
      mockExecSync.mockReturnValue(
        Buffer.from('Commands: 5 | Tokens saved: 12500'),
      );
      expect(getRtkSavings()).toBe('Commands: 5 | Tokens saved: 12500');
    });

    it('returns last line when no keywords found', () => {
      mockExecSync.mockReturnValue(Buffer.from('Line 1\nLine 2'));
      expect(getRtkSavings()).toBe('Line 2');
    });

    it('returns null when RTK is not available', () => {
      mockExecSync.mockImplementation(() => {
        throw new Error('ENOENT');
      });
      expect(getRtkSavings()).toBeNull();
    });
  });

  // -------------------------------------------------------------------------
  // shouldRewriteWithRtk — full decision logic
  // -------------------------------------------------------------------------

  describe('shouldRewriteWithRtk', () => {
    it('rejects interactive commands', () => {
      const result = shouldRewriteWithRtk('vim file.txt');
      expect(result.rewrite).toBe(false);
      expect(result.reason).toBe('command should not be rewritten');
    });

    it('rejects already-rewritten commands', () => {
      const result = shouldRewriteWithRtk('rtk git status');
      expect(result.rewrite).toBe(false);
    });

    it('rejects when RTK is not available', () => {
      mockExecSync.mockImplementation(() => {
        throw new Error('ENOENT');
      });
      const result = shouldRewriteWithRtk('git status');
      expect(result.rewrite).toBe(false);
      expect(result.reason).toBe('RTK not available');
    });

    it('rejects when RTK does not support the command', () => {
      mockExecSync.mockReturnValue(Buffer.from(''));
      // First call (isRtkAvailable) succeeds, second (rtkSupportsCommand) also "succeeds"
      // but we need to simulate RTK saying "no rewrite"
      mockExecSync.mockReturnValue(Buffer.from('No rewrite for: npm test'));
      const result = shouldRewriteWithRtk('npm test');
      expect(result.rewrite).toBe(false);
      expect(result.reason).toBe('RTK does not support this command');
    });

    it('approves when all checks pass', () => {
      mockExecSync.mockReturnValue(Buffer.from('rtk git status'));
      const result = shouldRewriteWithRtk('git status');
      expect(result.rewrite).toBe(true);
      expect(result.reason).toBe('rewritten through RTK');
    });
  });

  // -------------------------------------------------------------------------
  // getExtensionConfig
  // -------------------------------------------------------------------------

  describe('getExtensionConfig', () => {
    it('returns correct extension metadata', () => {
      const config = getExtensionConfig();
      expect(config.name).toBe('rtk');
      expect(config.version).toBe('1.0.0');
    });

    it('includes hooks', () => {
      const config = getExtensionConfig();
      expect(config.hooks).toBeDefined();
    });
  });

  // -------------------------------------------------------------------------
  // getHooks
  // -------------------------------------------------------------------------

  describe('getHooks', () => {
    it('returns hooks keyed by event name', () => {
      const hooks = getHooks();
      expect(hooks).toBeDefined();
      expect(typeof hooks).toBe('object');
    });
  });
});

describe('RTK Extension — Integration', () => {
  it('shouldRewrite and buildRewriteOutput are consistent', () => {
    const commands = ['git status', 'cargo test', 'docker ps', 'ls -la'];
    for (const cmd of commands) {
      if (shouldRewrite(cmd)) {
        const output = buildRewriteOutput(cmd);
        expect(output).toEqual(`rtk ${cmd}`);
      }
    }
  });

  it('wasRewrittenByRtk correctly identifies rewritten input', () => {
    const original = { command: 'git status', description: 'test' };
    const rewritten = { ...original, command: 'rtk git status', _rtkRewritten: true };

    expect(wasRewrittenByRtk(original)).toBe(false);
    expect(wasRewrittenByRtk(rewritten)).toBe(true);
  });
});
