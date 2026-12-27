## MODIFIED Requirements

### Requirement: delete-node MCP tool
The system SHALL expose an MCP tool named `delete-node` that accepts `nodeId` (required string). It SHALL remove the matching node from the flows array and deploy with `Node-RED-Deployment-Type: flows`. Dangling wire references to the deleted node in other nodes' `wires` arrays are handled automatically by Node-RED on deploy. The tool SHALL remove the deleted ID from the `nodes` list of groups and the `links` list of link nodes, which Node-RED does not clean.

#### Scenario: Delete an existing node
- **WHEN** `delete-node` is invoked with a valid `nodeId`
- **THEN** the node is removed from the flows and the result is deployed

#### Scenario: Node not found
- **WHEN** `nodeId` does not match any node
- **THEN** the tool returns an error: `Node '<nodeId>' not found`

#### Scenario: Node's parent flow is locked
- **WHEN** the node exists but its parent flow has `locked: true`
- **THEN** the tool returns an error: `Flow '<flowId>' is locked` without making any API write call

#### Scenario: Other nodes are unaffected
- **WHEN** a node is deleted
- **THEN** all nodes that do not list the deleted ID in `nodes` or `links` remain unchanged

#### Scenario: Deleted node belongs to a group
- **WHEN** the deleted node is a member of a group
- **THEN** its ID is removed from the `nodes` list of the group

#### Scenario: Deleted node is a link node
- **WHEN** other link nodes have the deleted ID in `links`
- **THEN** the ID is removed from their `links` and the remaining links are kept
