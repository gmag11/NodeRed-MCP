## ADDED Requirements

### Requirement: get-projects MCP tool
The system SHALL expose a read-only project tool named `get-projects`, without input parameters. It SHALL return `projects` (list of names), `activeProject` (name or `null`) and `workflowMode` (`manual`, `auto` or `null`).

#### Scenario: Several projects, one active
- **WHEN** the instance has projects `a` and `b`, `a` is active and the workflow is manual
- **THEN** the response is `{ projects: ["a", "b"], activeProject: "a", workflowMode: "manual" }`

#### Scenario: No projects yet
- **WHEN** projects are enabled and none exists
- **THEN** the response has an empty `projects` list and `activeProject: null`

### Requirement: get-projects reads the current state
Each call SHALL query Node-RED, because the active project can be changed from the editor.

#### Scenario: Active project changed in the editor
- **WHEN** a user opens another project in the editor and the client calls `get-projects` again
- **THEN** `activeProject` is the new project

### Requirement: get-projects error for missing permission
When Node-RED rejects the request, the tool SHALL return an error that names the required permission.

#### Scenario: User without projects.read
- **WHEN** `GET /projects` is rejected with 401 or 403
- **THEN** the error mentions the `projects.read` permission
