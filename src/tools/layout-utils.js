/**
 * Canvas geometry helpers shared by the tools that place nodes and groups.
 *
 * Node-RED stores a node's `x`/`y` as its CENTRE, while a group's `x`/`y` is
 * its TOP-LEFT corner. Node sizes are not part of the flow JSON: the editor
 * works them out from the label, so here they can only be estimated.
 */

import { CANVAS_WIDTH, CANVAS_HEIGHT } from '../renderer/layout.js';

/** Distance the editor leaves between a group border and its members. */
export const GROUP_MARGIN = 25;

/** Free space left around imported nodes when looking for a gap. */
const PLACEMENT_GAP = 40;

/** Step of the gap search: two cells of the editor's 20px grid. */
const SEARCH_STEP = 40;

const GRID = 20;
const MIN_NODE_WIDTH = 100;
const MIN_NODE_HEIGHT = 30;
const COLLAPSED_NODE_SIZE = 30;
const JUNCTION_SIZE = 10;
const CHAR_WIDTH = 7;
const LABEL_PADDING = 50;
const PORT_HEIGHT = 15;

/**
 * Estimate the size the editor gives to a node. Rounds up, so that boxes
 * computed from it enclose the node.
 *
 * @param {object} node - Node-RED node
 * @returns {{ w: number, h: number }}
 */
export function estimateNodeSize(node) {
  if (node.type === 'junction') return { w: JUNCTION_SIZE, h: JUNCTION_SIZE };

  const outputs = Array.isArray(node.wires) ? node.wires.length : 0;
  const h = Math.max(MIN_NODE_HEIGHT, outputs * PORT_HEIGHT);

  // `l` is the "show label" flag. Link in/out nodes hide it unless told otherwise.
  const hiddenByDefault = node.type === 'link in' || node.type === 'link out';
  if (node.l === false || (hiddenByDefault && !node.l)) {
    return { w: COLLAPSED_NODE_SIZE, h };
  }

  const label = String(node.name || node.type || '');
  const w = Math.ceil((label.length * CHAR_WIDTH + LABEL_PADDING) / GRID) * GRID;
  return { w: Math.max(MIN_NODE_WIDTH, w), h };
}

/**
 * Rectangle taken by a node or a group on the canvas.
 *
 * @param {object} item - Node or group
 * @returns {{ left: number, top: number, right: number, bottom: number }}
 */
export function getItemRect(item) {
  const x = item.x ?? 0;
  const y = item.y ?? 0;
  if (item.type === 'group') {
    return { left: x, top: y, right: x + (item.w ?? 0), bottom: y + (item.h ?? 0) };
  }
  const { w, h } = estimateNodeSize(item);
  return { left: x - w / 2, top: y - h / 2, right: x + w / 2, bottom: y + h / 2 };
}

/**
 * Smallest rectangle that encloses all the given rectangles.
 *
 * @param {Array<{ left: number, top: number, right: number, bottom: number }>} rects - Not empty
 * @returns {{ left: number, top: number, right: number, bottom: number }}
 */
export function uniteRects(rects) {
  return rects.reduce((a, b) => ({
    left: Math.min(a.left, b.left),
    top: Math.min(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom),
  }));
}

/**
 * Compute the box of a group so that it encloses its members, margin included.
 *
 * @param {object[]} members - Member nodes and nested groups
 * @param {object} [currentBox] - Box the group already has. It is never made smaller.
 * @returns {{ x: number, y: number, w: number, h: number }}
 */
export function computeGroupBox(members, currentBox) {
  const rects = members.map(getItemRect).map((r) => ({
    left: r.left - GROUP_MARGIN,
    top: r.top - GROUP_MARGIN,
    right: r.right + GROUP_MARGIN,
    bottom: r.bottom + GROUP_MARGIN,
  }));
  if (currentBox?.w > 0 && currentBox?.h > 0) {
    rects.push(getItemRect({ ...currentBox, type: 'group' }));
  }
  if (rects.length === 0) return { x: 0, y: 0, w: 0, h: 0 };

  const { left, top, right, bottom } = uniteRects(rects);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/**
 * Whether a rectangle lies completely inside the canvas.
 *
 * @param {{ left: number, top: number, right: number, bottom: number }} rect
 * @returns {boolean}
 */
export function isInsideCanvas(rect) {
  return rect.left >= 0 && rect.top >= 0
    && rect.right <= CANVAS_WIDTH && rect.bottom <= CANVAS_HEIGHT;
}

/**
 * Find a free gap of the given size, scanning from the top-left corner.
 *
 * @param {Array<{ left: number, top: number, right: number, bottom: number }>} occupied
 * @param {number} width
 * @param {number} height
 * @returns {{ left: number, top: number } | null} Top-left corner of the gap, or null
 */
export function findFreeGap(occupied, width, height) {
  for (let top = PLACEMENT_GAP; top + height <= CANVAS_HEIGHT; top += SEARCH_STEP) {
    const inBand = occupied.filter(
      (r) => r.top < top + height + PLACEMENT_GAP && r.bottom > top - PLACEMENT_GAP,
    );
    let left = PLACEMENT_GAP;
    while (left + width <= CANVAS_WIDTH) {
      const from = left;
      const blocker = inBand.find(
        (r) => r.left < from + width + PLACEMENT_GAP && r.right > from - PLACEMENT_GAP,
      );
      if (!blocker) return { left, top };
      // Jump past the blocker, staying on the grid
      left = Math.ceil((blocker.right + PLACEMENT_GAP) / GRID) * GRID;
    }
  }
  return null;
}
