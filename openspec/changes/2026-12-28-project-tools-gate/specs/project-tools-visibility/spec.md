## ADDED Requirements

### Requirement: Projects state detection
The server SHALL determine, for each session, whether the connected Node-RED instance has projects `enabled`, `disabled` or `unknown`. It SHALL be `enabled` only when `GET /settings` returns `editorTheme.projects.enabled` equal to `true`.

#### Scenario: Projects enabled
- **WHEN** `GET /settings` returns `editorTheme.projects.enabled: true`
- **THEN** the state is `enabled`

#### Scenario: Projects enabled without an active project
- **WHEN** `editorTheme.projects.enabled` is `true` and the response has no `project`
- **THEN** the state is `enabled`

#### Scenario: Projects disabled or not configured
- **WHEN** `GET /settings` returns a JSON object where `editorTheme.projects.enabled` is `false` or absent
- **THEN** the state is `disabled`

#### Scenario: Git not installed in the instance
- **WHEN** `editorTheme.projects.enabled` is `false` and the response includes a `git` key
- **THEN** the state is `disabled`

### Requirement: Failed detection is reported as unknown
When the state cannot be determined, it SHALL be `unknown`, never `disabled`, and the server log SHALL include the reason.

#### Scenario: Missing permission
- **WHEN** `GET /settings` is rejected with 401 or 403
- **THEN** the state is `unknown`
- **AND** the log mentions the `settings.read` permission

#### Scenario: Unexpected answer
- **WHEN** `GET /settings` fails, takes longer than 5 seconds, or does not return a JSON object
- **THEN** the state is `unknown`

### Requirement: Detection does not prevent start-up
A failure in the detection SHALL NOT prevent the session from starting or affect tools unrelated to projects.

#### Scenario: Detection fails
- **WHEN** the detection fails and the flows can be loaded
- **THEN** the session starts and lists every tool that is not a project tool

### Requirement: Project tools are offered only when projects are enabled
The server SHALL list project tools only when the state is `enabled`. While they are hidden, a call to one of them SHALL return an error and SHALL NOT send any request to Node-RED.

#### Scenario: Instance with projects
- **WHEN** a client lists the tools and the state is `enabled`
- **THEN** the list includes the project tools

#### Scenario: Instance without projects
- **WHEN** a client lists the tools and the state is `disabled` or `unknown`
- **THEN** the list does not include any project tool

#### Scenario: Call to a hidden tool
- **WHEN** a client calls a project tool while it is hidden
- **THEN** it receives an error and Node-RED receives no request

### Requirement: Clients are notified of visibility changes
When project tools are shown or hidden during a session, the server SHALL send the MCP notification that the tool list changed.

#### Scenario: Projects become available
- **WHEN** the state changes from `disabled` to `enabled` during a session
- **THEN** the client receives the notification and the next list includes the project tools

### Requirement: Settings data is not exposed
The server SHALL NOT return or log the content of `GET /settings`, except the projects state, the workflow mode and the name of the active project.

#### Scenario: Settings with sensitive project data
- **WHEN** the settings include a credential secret or a remote URL with credentials
- **THEN** neither appears in a tool response or in the server log
