import { describe, it, expect } from 'vitest';
import {
  computeGroupBox,
  estimateNodeSize,
  findFreeGap,
  getItemRect,
  isInsideCanvas,
} from '../../src/tools/layout-utils.js';

describe('estimateNodeSize', () => {
  it('uses the minimum size for short labels', () => {
    expect(estimateNodeSize({ type: 'debug', name: 'msg', wires: [] })).toEqual({ w: 100, h: 30 });
  });

  it('widens with the label, in grid steps', () => {
    const { w } = estimateNodeSize({ type: 'function', name: 'find user pending station' });
    expect(w).toBeGreaterThan(200);
    expect(w % 20).toBe(0);
  });

  it('uses the type when there is no name', () => {
    expect(estimateNodeSize({ type: 'a-very-long-node-type-name', name: '' }).w).toBeGreaterThan(200);
  });

  it('grows in height with the number of outputs', () => {
    expect(estimateNodeSize({ type: 'switch', wires: [[], []] }).h).toBe(30);
    expect(estimateNodeSize({ type: 'switch', wires: [[], [], [], []] }).h).toBe(60);
  });

  it('treats link nodes as collapsed unless their label is shown', () => {
    const link = { type: 'link out', name: 'a long name for a link node' };
    expect(estimateNodeSize(link).w).toBe(30);
    expect(estimateNodeSize({ ...link, l: true }).w).toBeGreaterThan(200);
  });
});

describe('getItemRect', () => {
  it('measures nodes from their centre and groups from their corner', () => {
    expect(getItemRect({ type: 'debug', x: 200, y: 100 }))
      .toEqual({ left: 150, top: 85, right: 250, bottom: 115 });
    expect(getItemRect({ type: 'group', x: 200, y: 100, w: 300, h: 80 }))
      .toEqual({ left: 200, top: 100, right: 500, bottom: 180 });
  });
});

describe('computeGroupBox', () => {
  const node = { type: 'debug', x: 200, y: 100 };

  it('encloses the whole node plus the margin', () => {
    expect(computeGroupBox([node])).toEqual({ x: 125, y: 60, w: 150, h: 80 });
  });

  it('never makes an existing box smaller', () => {
    const box = { x: 0, y: 0, w: 900, h: 400 };
    expect(computeGroupBox([node], box)).toEqual(box);
  });

  it('grows an existing box to reach a new member', () => {
    const box = { x: 100, y: 50, w: 200, h: 100 };
    expect(computeGroupBox([node, { type: 'debug', x: 500, y: 100 }], box))
      .toEqual({ x: 100, y: 50, w: 475, h: 100 });
  });

  it('encloses nested groups', () => {
    const inner = { type: 'group', x: 100, y: 100, w: 400, h: 200 };
    expect(computeGroupBox([inner])).toEqual({ x: 75, y: 75, w: 450, h: 250 });
  });

  it('returns an empty box when there are no members', () => {
    expect(computeGroupBox([])).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  });
});

describe('isInsideCanvas', () => {
  it('accepts the canvas limits and rejects anything beyond', () => {
    expect(isInsideCanvas({ left: 0, top: 0, right: 8000, bottom: 8000 })).toBe(true);
    expect(isInsideCanvas({ left: -1, top: 0, right: 100, bottom: 100 })).toBe(false);
    expect(isInsideCanvas({ left: 0, top: 0, right: 100, bottom: 8001 })).toBe(false);
  });
});

describe('findFreeGap', () => {
  it('starts at the top-left corner of an empty canvas', () => {
    expect(findFreeGap([], 500, 100)).toEqual({ left: 40, top: 40 });
  });

  it('skips occupied areas without touching them', () => {
    const occupied = [{ left: 0, top: 0, right: 7000, bottom: 1000 }];
    const { left, top } = findFreeGap(occupied, 2000, 100);
    expect(left).toBe(40);
    expect(top).toBeGreaterThanOrEqual(1040);
  });

  it('uses the space next to an obstacle when it fits', () => {
    const occupied = [{ left: 0, top: 0, right: 1000, bottom: 8000 }];
    expect(findFreeGap(occupied, 500, 100)).toEqual({ left: 1040, top: 40 });
  });

  it('returns null when nothing fits', () => {
    expect(findFreeGap([], 9000, 100)).toBeNull();
    expect(findFreeGap([{ left: 0, top: 0, right: 8000, bottom: 8000 }], 100, 30)).toBeNull();
  });
});
