# Proposal

## Why

Three editing tools leave flows in a state the user has to repair by hand in the editor:

- `add-nodes-to-group` computes the group box from the **centres** of the nodes plus 20px. A node is at least 100px wide, so the border cuts through its members. Adding one node to an existing group also resets the box, losing the size the user had chosen.
- `delete-node` leaves the deleted ID in the `nodes` list of its group and in the `links` of the link nodes that pointed to it.
- `import-flow` with `targetFlowId` always places the nodes to the right of the existing ones. In a wide flow they land outside the 8000x8000 canvas, where they cannot be reached. With the `regenerate` strategy, `g`, `nodes`, `links` and `scope` keep the old IDs, so groups lose their members and link nodes point to the originals.

## What Changes

- **Group boxes enclose their members.** The box is computed from the estimated size of each node plus the 25px margin the editor uses. An existing box can grow but never shrinks.
- **`delete-node` cleans the lists that name the deleted node**: `nodes` of groups and `links` of link nodes.
- **`import-flow` stays inside the canvas.** It still prefers the right side; if the nodes do not fit there, it uses the first free gap. If there is none, it fails with an actionable error instead of placing them out of reach.
- **`import-flow` remaps every internal reference** when it regenerates IDs. References to nodes outside the import are kept.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tool-add-nodes-to-group`: the box is computed from node sizes and never shrinks.
- `tool-delete-node`: group and link nodes that list the deleted node are updated.
- `tool-import-flow`: placement is limited to the canvas and all internal references are remapped.

## Impact

- New module `src/tools/layout-utils.js`; it replaces `computeBoundingBox` from `src/tools/flow-utils.js`, which had no other use.
- `src/tools/add-nodes-to-group.js`, `src/tools/delete-node.js`, `src/tools/import-flow.js`.
- No change in tool parameters or response shapes. `delete-node` can now mark group and link nodes as dirty.

**Out of scope**
- Remapping references to config nodes (for example `broker`) when IDs are regenerated.
- `delete-group` with its members does not clean `links` in other nodes.
