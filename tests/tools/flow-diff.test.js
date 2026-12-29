import { describe, it, expect } from 'vitest';
import { diffFlows, describeEntry, sameText } from '../../src/tools/flow-diff.js';

const tab = { id: 't1', type: 'tab', label: 'One' };
const node = (id, extra = {}) => ({ id, type: 'function', z: 't1', name: id, func: 'a\nb\nc', x: 1, y: 1, wires: [], ...extra });

describe('diffFlows', () => {
  it('counts changes by flow', () => {
    const { summary, flows } = diffFlows(
      [tab, node('same'), node('gone'), node('moved'), node('edited'), { id: 'b', type: 'mqtt-broker', port: 1 }],
      [tab, node('same'), node('moved', { x: 9 }), node('edited', { func: 'z' }), node('new'), { id: 'b', type: 'mqtt-broker', port: 2 }],
    );

    expect(summary).toEqual({ added: 1, deleted: 1, changed: 2, positionOnly: 1 });
    expect(flows).toContainEqual({ id: 't1', label: 'One', type: 'tab', added: 1, deleted: 1, changed: 1, positionOnly: 1 });
    expect(flows).toContainEqual({ id: 'global', label: 'Global nodes', type: 'global', added: 0, deleted: 0, changed: 1, positionOnly: 0 });
  });

  it('marks added, deleted and changed flows', () => {
    const { flows } = diffFlows(
      [tab, { id: 't2', type: 'tab', label: 'Two' }],
      [{ ...tab, label: 'Renamed' }, { id: 's', type: 'subflow', name: 'Sub' }],
    );

    expect(flows.map((f) => [f.id, f.label, f.flowChange])).toEqual([
      ['t1', 'Renamed', 'changed'], ['s', 'Sub', 'added'], ['t2', 'Two', 'deleted'],
    ]);
  });

  it('ignores the order of the keys and the credentials', () => {
    const { entries } = diffFlows(
      [{ id: 'n', type: 'x', a: 1, credentials: { password: 'one' } }],
      [{ a: 1, credentials: { password: 'two' }, type: 'x', id: 'n' }],
    );

    expect(entries).toEqual([]);
  });

  it('is a change when position and another property change', () => {
    const { summary } = diffFlows([node('n')], [node('n', { x: 5, name: 'other' })]);
    expect(summary).toMatchObject({ changed: 1, positionOnly: 0 });
  });
});

describe('describeEntry', () => {
  const describeOnly = (before, after, full) => describeEntry(diffFlows(before, after).entries[0], full);

  it('gives a line diff of the code', () => {
    const { properties } = describeOnly([tab, node('n')], [tab, node('n', { func: 'a\nB\nc' })]);

    expect(properties).toHaveLength(1);
    expect(properties[0].property).toBe('func');
    expect(properties[0].diff).toContain('@@ -1,3 +1,3 @@\n a\n-b\n+B\n c');
  });

  it('gives old and new values, also when a property appears', () => {
    const { properties } = describeOnly([node('n')], [node('n', { d: true, wires: [['x']] })]);

    expect(properties).toEqual([{ property: 'wires', old: [], new: [['x']] }, { property: 'd', new: true }]);
  });

  it('cuts long values unless full', () => {
    const before = [node('n', { info: 'a'.repeat(1000), func: '' })];
    const after = [node('n', { info: 'b'.repeat(1000), func: 'line\n'.repeat(200) })];
    const cut = describeOnly(before, after).properties;
    const full = describeOnly(before, after, true).properties;

    expect(cut.every((p) => p.truncated)).toBe(true);
    expect(full.some((p) => p.truncated)).toBe(false);
    expect(full.find((p) => p.property === 'info').new).toHaveLength(1000);
  });

  it('includes an added node in full, without credentials', () => {
    const added = { ...node('n'), credentials: { password: 'SECRET' } };

    expect(describeOnly([], [added])).not.toHaveProperty('node');
    const full = describeOnly([], [added], true);
    expect(full.node.func).toBe('a\nb\nc');
    expect(JSON.stringify(full)).not.toContain('SECRET');
  });
});

describe('sameText', () => {
  it.each([
    ['a ñ b', 'a \uFFFD\uFFFD b', true],
    ['a 😀 b', 'a \uFFFD\uFFFD\uFFFD b', true],
    ['\uFFFD\uFFFDb é', 'ñb \uFFFD\uFFFD', true],
    ['a \uFFFD\uFFFD b', 'a ñ c', false],
    ['a \uFFFD\uFFFD', 'a ñ more', false],
    ['a \uFFFD\uFFFD b', 'a  b', false],
    ['same', 'other', false],
    [undefined, '1', false],
  ])('%j and %j: %s', (a, b, same) => {
    expect(sameText(a, b)).toBe(same);
    expect(sameText(b, a)).toBe(same);
  });
});
