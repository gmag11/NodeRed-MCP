## ADDED Requirements

### Requirement: refresh-staging re-checks the projects state
After reloading the flows, `refresh-staging` SHALL detect the projects state again, update the visibility of the project tools, and include `projects: { state, reason }` in its response. `reason` SHALL be present only when the state is `unknown`.

#### Scenario: Projects were enabled after the session started
- **WHEN** the project tools are hidden, Node-RED now has projects enabled, and the client calls `refresh-staging`
- **THEN** the project tools become available
- **AND** the response includes `projects: { state: "enabled" }`

#### Scenario: Projects were disabled after the session started
- **WHEN** the project tools are visible, Node-RED now has projects disabled, and the client calls `refresh-staging`
- **THEN** the project tools are hidden

#### Scenario: The new check fails
- **WHEN** the new detection gives `unknown`
- **THEN** the refresh succeeds and the project tools keep their previous visibility
- **AND** the response includes the reason
