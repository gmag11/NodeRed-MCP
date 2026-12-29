/**
 * Node by node comparison of two versions of a flow file.
 *
 * It follows the rules of the diff in the Node-RED editor: nodes are matched
 * by ID, and nodes that only changed position are kept apart.
 */

import { structuredPatch } from 'diff';

const POSITION = new Set(['x', 'y', 'w', 'h']);

/** Limits for lists; a single node is returned in full. */
const MAX_VALUE_CHARS = 300;
const MAX_DIFF_LINES = 40;

const GLOBAL = 'global';

const isFlow = (node) => node.type === 'tab' || node.type === 'subflow';

/** Properties to compare. Credentials are never returned. */
function propertiesOf(node) {
  const { credentials, ...rest } = node;
  return rest;
}

const DAMAGED = '\uFFFD';

/**
 * Compare two serialized values, ignoring characters that Node-RED damaged
 * when it read them from git (see getGitText in project-git.js). A run of
 * U+FFFD stands for any single character.
 */
export function sameText(a, b) {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  if (!a.includes(DAMAGED) && !b.includes(DAMAGED)) return false;

  const skipRun = (text, i) => {
    while (text[i] === DAMAGED) i++;
    return i;
  };
  const skipChar = (text, i) => i + (text.codePointAt(i) > 0xffff ? 2 : 1);

  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === DAMAGED || b[j] === DAMAGED) {
      const [nextI, nextJ] = [
        a[i] === DAMAGED ? skipRun(a, i) : skipChar(a, i),
        b[j] === DAMAGED ? skipRun(b, j) : skipChar(b, j),
      ];
      i = nextI;
      j = nextJ;
    } else if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      return false;
    }
  }
  return i === a.length && j === b.length;
}

function changedProperties(oldNode, newNode) {
  const before = propertiesOf(oldNode);
  const after = propertiesOf(newNode);
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !sameText(JSON.stringify(before[key]), JSON.stringify(after[key])));
}

/**
 * Compare two lists of nodes.
 *
 * @param {object[]} oldNodes
 * @param {object[]} newNodes
 * @returns {{ summary: object, flows: object[], entries: object[] }} `entries`
 *   has one item per changed node, including the position-only ones
 */
export function diffFlows(oldNodes, newNodes) {
  const oldById = new Map(oldNodes.map((n) => [n.id, n]));
  const newById = new Map(newNodes.map((n) => [n.id, n]));

  const flowOf = (node, byId) => {
    if (isFlow(node)) return node.id;
    const parent = byId.get(node.z);
    return parent && isFlow(parent) ? parent.id : GLOBAL;
  };

  const entries = [];
  const add = (change, oldNode, newNode, properties = []) => {
    const node = newNode ?? oldNode;
    entries.push({
      change,
      node,
      oldNode,
      newNode,
      properties,
      flowId: flowOf(node, newNode ? newById : oldById),
    });
  };

  for (const node of newNodes) {
    const oldNode = oldById.get(node.id);
    if (!oldNode) {
      add('added', undefined, node);
      continue;
    }
    const properties = changedProperties(oldNode, node);
    if (properties.length > 0) {
      add(properties.every((p) => POSITION.has(p)) ? 'position' : 'changed', oldNode, node, properties);
    }
  }
  for (const node of oldNodes) {
    if (!newById.has(node.id)) add('deleted', node, undefined);
  }

  const counts = () => ({ added: 0, deleted: 0, changed: 0, positionOnly: 0 });
  const counter = { added: 'added', deleted: 'deleted', changed: 'changed', position: 'positionOnly' };
  const summary = counts();
  const flows = new Map();

  for (const entry of entries) {
    if (!flows.has(entry.flowId)) {
      const flow = newById.get(entry.flowId) ?? oldById.get(entry.flowId);
      flows.set(entry.flowId, {
        id: entry.flowId,
        label: flow ? flow.label ?? flow.name ?? '' : 'Global nodes',
        type: flow ? flow.type : GLOBAL,
        ...counts(),
      });
    }
    const flow = flows.get(entry.flowId);
    // A tab or subflow is not one of its own nodes: its change is told apart
    if (isFlow(entry.node)) {
      flow.flowChange = entry.change;
    } else {
      flow[counter[entry.change]] += 1;
    }
    summary[counter[entry.change]] += 1;
  }

  return { summary, flows: [...flows.values()], entries };
}

/** Line diff of two texts, or null when it takes too long. */
function lineDiff(before, after) {
  const patch = structuredPatch('', '', before, after, '', '', { context: 3, timeout: 2000 });
  if (!patch) return null;
  return patch.hunks.flatMap((h) => [
    `@@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@`,
    ...h.lines,
  ]);
}

const isMultiline = (value) => typeof value === 'string' && value.includes('\n');

function cut(value, full) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (full || text === undefined || text.length <= MAX_VALUE_CHARS) return { value };
  return { value: `${text.slice(0, MAX_VALUE_CHARS)}…`, truncated: true };
}

function describeProperty(property, before, after, full) {
  if (typeof before === 'string' && typeof after === 'string'
    && (isMultiline(before) || isMultiline(after))) {
    const lines = lineDiff(before, after);
    if (lines) {
      const truncated = !full && lines.length > MAX_DIFF_LINES;
      return {
        property,
        diff: (truncated ? lines.slice(0, MAX_DIFF_LINES) : lines).join('\n'),
        ...(truncated && { truncated }),
      };
    }
  }
  const old = cut(before, full);
  const now = cut(after, full);
  return {
    property,
    ...(old.value !== undefined && { old: old.value }),
    ...(now.value !== undefined && { new: now.value }),
    ...((old.truncated || now.truncated) && { truncated: true }),
  };
}

/**
 * Shape an entry of diffFlows for the response.
 *
 * @param {object} entry
 * @param {boolean} [full=false] - Nothing is cut, and added or deleted nodes
 *   include all their properties
 */
export function describeEntry(entry, full = false) {
  const { change, node, oldNode, newNode, properties, flowId } = entry;
  const result = {
    id: node.id,
    type: node.type,
    name: node.name || node.label || '',
    flowId,
    change,
  };
  if (properties.length > 0) {
    result.properties = properties.map((p) => describeProperty(p, oldNode[p], newNode[p], full));
  } else if (full) {
    result.node = propertiesOf(node);
  }
  return result;
}
