/**
 * MCP tool: import-flow
 *
 * Imports a Node-RED flow JSON (array or { nodes: [...] } object) into the
 * running Node-RED instance. Supports two conflict strategies (regenerate /
 * overwrite) and an optional targetFlowId to inject nodes into an existing tab.
 *
 * All flows are redeployed on import (PUT /flows full deploy).
 */

import { randomUUID } from 'crypto';

import { findFreeGap, getItemRect, isInsideCanvas, uniteRects } from './layout-utils.js';
import { formatSuccess } from './response-utils.js';
import { ANN_MUTATION } from './constants.js';
import { ImportFlowResponseSchema } from '../schemas/responses.js';
/**
 * Parse and normalize a flowJson string to a flat node array.
 *
 * Accepts:
 *   - A JSON array string: `[ {...}, ... ]`
 *   - A JSON object string with a `nodes` property: `{ "nodes": [ {...}, ... ] }`
 *
 * @param {string} input - Raw JSON string from the caller
 * @returns {object[]} Flat array of Node-RED node objects
 * @throws {Error} On invalid JSON, wrong shape, or empty array
 */
export function normalizeFlowJson(input) {
  let parsed;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new Error('Invalid flowJson: not valid JSON. Provide a JSON string representing a Node-RED flow array or an object with a "nodes" array.');
  }

  let nodes;
  if (Array.isArray(parsed)) {
    nodes = parsed;
  } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.nodes)) {
    nodes = parsed.nodes;
  } else {
    throw new Error('Invalid flowJson: expected a JSON array or an object with a "nodes" array. Example: [{"id":"...","type":"debug"}] or {"nodes":[...]}');
  }

  if (nodes.length === 0) {
    throw new Error('flowJson is empty — nothing to import. Provide at least one node in the JSON array.');
  }

  return nodes;
}

/**
 * Remap all `id` fields in a node array to fresh UUIDs, preserving all
 * internal references: parent flow (`z`), group (`g`), wire targets, group
 * members (`nodes`), link ends (`links`) and catch/status/complete `scope`.
 * References to nodes outside the array are kept as they are.
 *
 * @param {object[]} nodes - Node array to remap (not mutated)
 * @returns {object[]} New array with remapped IDs
 */
export function regenerateIds(nodes) {
  // Build old-id → new-id map
  const idMap = new Map();
  for (const node of nodes) {
    if (node.id) {
      idMap.set(node.id, randomUUID());
    }
  }

  return nodes.map((node) => {
    const remapped = { ...node };

    // Remap own id
    if (node.id && idMap.has(node.id)) {
      remapped.id = idMap.get(node.id);
    }

    // Remap z (parent flow reference)
    if (node.z && idMap.has(node.z)) {
      remapped.z = idMap.get(node.z);
    }

    // Remap g (parent group reference)
    if (node.g && idMap.has(node.g)) {
      remapped.g = idMap.get(node.g);
    }

    // Remap lists of node IDs
    const idLists = node.type === 'group' ? ['nodes'] : ['links', 'scope'];
    for (const key of idLists) {
      if (Array.isArray(node[key])) {
        remapped[key] = node[key].map((id) => idMap.get(id) ?? id);
      }
    }

    // Remap wire targets
    if (Array.isArray(node.wires)) {
      remapped.wires = node.wires.map((port) =>
        Array.isArray(port)
          ? port.map((targetId) => idMap.get(targetId) ?? targetId)
          : port
      );
    }

    return remapped;
  });
}

/**
 * Merge imported nodes into the existing flows array using the given strategy.
 *
 * Strategies:
 *   - `regenerate`: imported nodes have already had IDs regenerated, so there
 *     are no collisions. Just append.
 *   - `overwrite`: replace any existing node whose ID matches an imported node,
 *     then append remaining new nodes.
 *
 * @param {object[]} existing - Current flows array from GET /flows
 * @param {object[]} imported - Imported nodes (already strategy-processed)
 * @param {'regenerate'|'overwrite'} strategy
 * @returns {{ updatedFlows: object[], conflicts: number }}
 */
export function mergeFlows(existing, imported, strategy) {
  if (strategy === 'regenerate') {
    // IDs are all fresh — no possible conflicts, just append
    return { updatedFlows: [...existing, ...imported], conflicts: 0 };
  }

  if (strategy === 'overwrite') {
    const importedById = new Map(imported.map((n) => [n.id, n]));
    let conflicts = 0;

    // Replace existing nodes that are being overwritten
    const kept = existing.map((node) => {
      if (importedById.has(node.id)) {
        conflicts++;
        return importedById.get(node.id);
      }
      return node;
    });

    // Append imported nodes that were not replacements (new IDs)
    const existingIds = new Set(existing.map((n) => n.id));
    const brandNew = imported.filter((n) => !existingIds.has(n.id));

    return { updatedFlows: [...kept, ...brandNew], conflicts };
  }

  throw new Error(`Unknown conflictStrategy '${strategy}'. Use "regenerate" (new IDs, no collisions) or "overwrite" (replace existing nodes with matching IDs).`);
}

/**
 * Discard tab nodes from the imported array and remap all remaining nodes'
 * `z` field to the given targetFlowId.
 *
 * @param {object[]} nodes - Imported node array
 * @param {string} targetFlowId - ID of the existing flow tab to inject into
 * @returns {object[]} Non-tab nodes with `z` set to targetFlowId
 */
export function applyTargetFlow(nodes, targetFlowId) {
  return nodes
    .filter((n) => n.type !== 'tab' && n.type !== 'subflow')
    .map((n) => ({ ...n, z: targetFlowId }));
}

/**
 * Reposition imported nodes into a free area of the target flow, avoiding
 * overlap with existing nodes and preserving their relative layout.
 *
 * Strategy: place them to the right of the existing nodes. If that would leave
 * the canvas, use the first free gap that is large enough.
 *
 * @param {object[]} existingNodes - Nodes already in the target flow
 * @param {object[]} importedNodes - Nodes being imported (already remapped)
 * @returns {object[]} Imported nodes with adjusted x, y positions
 * @throws {Error} If the imported nodes do not fit in the canvas
 */
export function repositionNodes(existingNodes, importedNodes) {
  // Filter to only items on the canvas (not tabs/subflows/config nodes)
  const isPlaced = (n) => n.x !== undefined && n.y !== undefined;
  const placedExisting = existingNodes.filter(isPlaced);

  // A group takes up to its right border, a node is measured from its centre
  const rightX = (n) => (n.type === 'group' ? n.x + (n.w ?? 0) : n.x);
  const existingMaxX = Math.max(0, ...placedExisting.map(rightX));
  const existingMinY = placedExisting.length > 0
    ? Math.min(...placedExisting.map((n) => n.y))
    : 80;

  // Top-left position of the imported nodes, with defaults if they have none
  const placedImported = importedNodes.filter(isPlaced);
  const importedMinX = placedImported.length > 0 ? Math.min(...placedImported.map((n) => n.x)) : 120;
  const importedMinY = placedImported.length > 0 ? Math.min(...placedImported.map((n) => n.y)) : 80;

  const move = (offsetX, offsetY) => importedNodes.map((node) => ({
    ...node,
    x: (node.x ?? importedMinX) + offsetX,
    y: (node.y ?? importedMinY) + offsetY,
  }));

  // Gap between existing rightmost edge and imported leftmost edge
  const HORIZONTAL_GAP = 200;

  const toTheRight = move(
    existingMaxX - importedMinX + HORIZONTAL_GAP,
    existingMinY - importedMinY,
  );
  const rect = uniteRects(toTheRight.map(getItemRect));
  if (isInsideCanvas(rect)) return toTheRight;

  const width = rect.right - rect.left;
  const height = rect.bottom - rect.top;
  const gap = findFreeGap(placedExisting.map(getItemRect), width, height);
  if (!gap) {
    throw new Error(`The imported nodes need ${width}x${height}px and there is no free gap of that size in the target flow. Import them into another flow with targetFlowId, or omit it to keep their own tab.`);
  }
  return toTheRight.map((node) => ({
    ...node,
    x: node.x + gap.left - rect.left,
    y: node.y + gap.top - rect.top,
  }));
}

/**
 * Build the import summary object.
 *
 * @param {object[]} importedNodes - The nodes that were merged into the instance
 * @param {number} conflicts - Number of ID collisions resolved
 * @param {string} strategy - The conflict strategy applied
 * @param {string|null} targetFlowId - The targetFlowId if used, else null
 * @returns {{ imported: { flows: number, nodes: number, configNodes: number }, conflicts: number, strategy: string, targetFlowId: string|null }}
 */
export function summarizeImport(importedNodes, conflicts, strategy, targetFlowId) {
  let flows = 0;
  let nodes = 0;
  let configNodes = 0;

  for (const node of importedNodes) {
    if (node.type === 'tab' || node.type === 'subflow') {
      flows++;
    } else if (node.z === undefined || node.z === null || node.z === '') {
      configNodes++;
    } else {
      nodes++;
    }
  }

  return {
    imported: { flows, nodes, configNodes },
    conflicts,
    strategy,
    targetFlowId: targetFlowId ?? null,
  };
}

/**
 * Handler for the import-flow MCP tool.
 *
 * Orchestration:
 *  1. Validate targetFlowId (if provided) — must exist and not be locked
 *  2. Fetch existing flows
 *  3. Normalize imported JSON
 *  4. Apply targetFlow remapping or standard conflict strategy
 *  5. PUT /flows with merged result
 *  6. Return summary
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 * @param {object} params
 * @param {string} params.flowJson - Raw Node-RED flow JSON string
 * @param {'regenerate'|'overwrite'} [params.conflictStrategy='regenerate']
 * @param {string} [params.targetFlowId]
 * @returns {Promise<{ content: Array<{ type: string, text: string }> }>}
 */
export async function handleImportFlow(staging, client, params) {
  const { flowJson, conflictStrategy = 'regenerate', targetFlowId } = params;

  // Step 1: validate conflictStrategy early (before any network calls)
  if (conflictStrategy !== 'regenerate' && conflictStrategy !== 'overwrite') {
    throw new Error(`Unknown conflictStrategy '${conflictStrategy}'. Use "regenerate" or "overwrite"`);
  }

  // Step 2: Normalize the incoming JSON (pure, no network)
  const importedNodes = normalizeFlowJson(flowJson);

  // Step 3: Compute the nodes to merge (deterministic, no network dependency)
  let nodesToMerge;
  if (targetFlowId) {
    const remapped = applyTargetFlow(importedNodes, targetFlowId);
    nodesToMerge = conflictStrategy === 'regenerate' ? regenerateIds(remapped) : remapped;
  } else if (conflictStrategy === 'regenerate') {
    nodesToMerge = regenerateIds(importedNodes);
  } else {
    nodesToMerge = importedNodes;
  }

  // Step 4: Merge and stage locally
  const mergeStrategy = (targetFlowId && conflictStrategy !== 'overwrite') ? 'regenerate' : conflictStrategy;

  const result = await staging.applyMutation((rawResponse) => {
    const existing = rawResponse.flows || [];

    // Validate targetFlowId if provided
    if (targetFlowId) {
      const targetTab = existing.find(
        (n) => n.id === targetFlowId && (n.type === 'tab' || n.type === 'subflow'),
      );
      if (!targetTab) {
        throw new Error(`Target flow '${targetFlowId}' not found. Use get-flows to list available flow tabs.`);
      }
      if (targetTab.locked) {
        throw new Error(`Target flow '${targetFlowId}' is locked. This flow is locked (read-only). Use get-flow-nodes to inspect its nodes without modifying them.`);
      }

      // Reposition imported nodes to avoid overlap with existing nodes in the target tab
      const existingInTarget = existing.filter((n) => n.z === targetFlowId);
      nodesToMerge = repositionNodes(existingInTarget, nodesToMerge);
    }

    return mergeFlows(existing, nodesToMerge, mergeStrategy);
  });

  const summary = summarizeImport(nodesToMerge, result.conflicts, conflictStrategy, targetFlowId ?? null);

      const data = { ...summary, staging: staging.getStagingSummary() };
    return formatSuccess(data);
}

export const importFlowDefinition = {
  name: 'import-flow',
  annotations: ANN_MUTATION,
  outputSchema: ImportFlowResponseSchema,
  handler: handleImportFlow,
};
