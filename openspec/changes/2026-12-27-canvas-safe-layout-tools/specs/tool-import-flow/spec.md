## ADDED Requirements

### Requirement: Regenerated IDs keep internal references
With the `regenerate` strategy, the tool SHALL remap `g`, group `nodes`, `links` and `scope`, as well as `z` and `wires`, to the new IDs. References to nodes that are not part of the import SHALL be kept.

#### Scenario: Import a group with link nodes
- **WHEN** the JSON contains a group, its members and a pair of link nodes that point to each other
- **THEN** the new group lists the new IDs, its members point to the new group, and the new link nodes point to each other

#### Scenario: Link to a node outside the import
- **WHEN** a link node lists an ID that is not in the JSON
- **THEN** that ID is kept in `links`

### Requirement: Imported nodes stay inside the canvas
When `targetFlowId` is provided, the tool SHALL place the imported nodes inside the 8000x8000 canvas and keep their relative positions. It SHALL place them to the right of the existing nodes and groups when they fit there, and in the first free gap otherwise.

#### Scenario: Right side has room
- **WHEN** the imported nodes fit to the right of the existing content
- **THEN** they are placed there

#### Scenario: Right side would leave the canvas
- **WHEN** the imported nodes do not fit to the right of the existing content
- **THEN** they are placed in a free gap that does not overlap any existing node or group

#### Scenario: No room in the flow
- **WHEN** there is no gap large enough
- **THEN** the tool returns an error with the size needed and suggests another flow, and nothing is staged
