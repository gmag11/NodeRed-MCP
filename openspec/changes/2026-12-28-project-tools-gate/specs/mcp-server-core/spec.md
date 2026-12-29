## MODIFIED Requirements

### Requirement: MCP tool registration
The server SHALL register all available MCP tools centrally and independently of the active transport. For the same Node-RED instance, the tools offered SHALL be identical in both transport modes. Project tools SHALL be offered only under the conditions defined in `project-tools-visibility`; all other tools SHALL always be offered.

#### Scenario: Tools available in stdio
- **WHEN** an MCP client connects via stdio
- **THEN** it can invoke all offered tools (e.g., `get-flows`, `get-flow-nodes`, `get-flow-diagram`, `get-config-nodes`, `get-node-detail`, `get-palette-nodes`, `get-node-type-detail`)

#### Scenario: Tools available in HTTP
- **WHEN** an MCP client connects via Streamable HTTP
- **THEN** it can invoke the same offered tools

#### Scenario: Same instance with projects in both transports
- **WHEN** the instance has projects enabled and one client connects via stdio and another via HTTP
- **THEN** both are offered the project tools
