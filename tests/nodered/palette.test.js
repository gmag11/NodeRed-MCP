import { describe, it, expect } from 'vitest';
import { compareVersions, isExactVersion, mayBreak } from '../../src/nodered/palette.js';

describe('compareVersions', () => {
  it('follows the order of semver', () => {
    const sorted = ['0.9.9', '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta.2',
      '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0', '1.2.0', '1.10.0', '2.0.0'];
    for (let i = 0; i < sorted.length - 1; i++) {
      expect(compareVersions(sorted[i + 1], sorted[i]), sorted[i + 1]).toBeGreaterThan(0);
      expect(compareVersions(sorted[i], sorted[i + 1]), sorted[i]).toBeLessThan(0);
    }
  });

  it('ignores build data and rejects other text', () => {
    expect(compareVersions('1.0.0+a', '1.0.0+b')).toBe(0);
    expect(compareVersions('latest', '1.0.0')).toBeNull();
  });
});

describe('isExactVersion', () => {
  it.each([['1.2.3', true], ['1.2.3-beta.1', true], ['latest', false], ['^1.2.3', false], ['1.2', false], ['1.2.3 || 2', false]])(
    '%s: %s', (version, exact) => expect(isExactVersion(version)).toBe(exact),
  );
});

describe('mayBreak', () => {
  it.each([
    ['1.2.0', '1.9.0', false], ['1.2.0', '2.0.0', true], ['2.0.0', '1.9.0', true],
    ['0.3.1', '0.3.2', false], ['0.3.1', '0.4.0', true], ['0.0.1', '0.0.2', true], ['1.0.0', 'odd', true],
  ])('%s to %s: %s', (from, to, expected) => expect(mayBreak(from, to)).toBe(expected));
});
