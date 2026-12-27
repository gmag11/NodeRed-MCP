/**
 * MCP tool: delete-node
 *
 * Removes an existing node from a Node-RED flow by nodeId.
 * Node-RED automatically cleans up dangling wire references on deploy.
 * Refuses to delete nodes in locked flows.
 */

import { formatSuccess } from './response-utils.js';

import { ANN_DESTRUCTIVE } from './constants.js';
import { DeleteNodeResponseSchema } from '../schemas/responses.js';

/**
 * Remove a deleted node's ID from the lists Node-RED does not clean on deploy:
 * the members of a group (`nodes`) and the other ends of a link node (`links`).
 *
 * @param {object} node - Node to clean (not mutated)
 * @param {string} deletedId
 * @returns {object} The same object if it had no reference, a cleaned copy otherwise
 */
function dropReferences(node, deletedId) {
  const key = node.type === 'group' ? 'nodes' : 'links';
  if (!Array.isArray(node[key]) || !node[key].includes(deletedId)) return node;
  return { ...node, [key]: node[key].filter((id) => id !== deletedId) };
}

/**
 * Apply the delete-node operation to the flows array.
 *
 * @param {object} rawResponse - Raw GET /flows response (must contain `flows` array)
 * @param {string} nodeId - ID of the node to remove
 * @returns {{ updatedFlows: object[], previousState: object }}
 */
export function applyDeleteNode(rawResponse, nodeId) {
  const flows = rawResponse.flows ?? rawResponse;

  // Find the node to delete
  const nodeIndex = flows.findIndex((n) => n.id === nodeId);
  if (nodeIndex === -1) {
    throw new Error(`Node '${nodeId}' not found. Use search-nodes with the node name or get-flow-nodes to list nodes in the parent flow.`);
  }

  const node = flows[nodeIndex];

  // Check parent flow lock
  const parentFlowId = node.z;
  if (parentFlowId) {
    const parentFlow = flows.find(
      (n) => (n.type === 'tab' || n.type === 'subflow') && n.id === parentFlowId,
    );
    if (parentFlow?.locked) {
      throw new Error(`Flow '${parentFlowId}' is locked. This flow is locked (read-only). Use get-flow-nodes to inspect its nodes without modifying them.`);
    }
  }

  const previousState = { ...node };
  const updatedFlows = flows
    .filter((n) => n.id !== nodeId)
    .map((n) => dropReferences(n, nodeId));

  return { updatedFlows, previousState };
}

/**
 * Handler for the delete-node MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 * @param {object} params
 * @param {string} params.nodeId
 * @returns {Promise<{ content: Array<{ type: string, text: string }> }>}
 */

export async function handleDeleteNode(staging, client, params) {
  const { nodeId } = params;

  const { previousState } = await staging.applyMutation((rawResponse) => {
    return applyDeleteNode(rawResponse, nodeId);
  });

      const data = { nodeId, previousState, staging: staging.getStagingSummary() };
    return formatSuccess(data);
}

export const deleteNodeDefinition = {
  name: 'delete-node',
  annotations: ANN_DESTRUCTIVE,
  outputSchema: DeleteNodeResponseSchema,
  handler: handleDeleteNode,
};
