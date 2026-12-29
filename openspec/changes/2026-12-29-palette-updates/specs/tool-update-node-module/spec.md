## ADDED Requirements

### Requirement: update-node-module MCP tool
The system SHALL expose a tool named `update-node-module` that updates one installed module. Without `version` it SHALL use the newest version in the catalogues. The response SHALL say that the user must restart Node-RED.

#### Scenario: Update to the newest version
- **WHEN** the client gives only the module and there is a newer version
- **THEN** that exact version is installed
- **AND** the response has the running version, the pending one and `restartRequired: true`

#### Scenario: Update to a given version
- **WHEN** the client gives `version`
- **THEN** that version is installed, also when it is older than the running one

#### Scenario: Version is a tag
- **WHEN** `version` is `latest`
- **THEN** the call is rejected and nothing is installed

### Requirement: Updates that may break flows need confirmation
When the major version changes, or the minor one below 1.0.0, the tool SHALL refuse unless `allowBreaking` is `true`.

#### Scenario: Major update without confirmation
- **WHEN** the update goes from 1.2.0 to 2.0.0 and `allowBreaking` is not given
- **THEN** the tool returns an error that explains it, and nothing is installed

### Requirement: Nothing is sent when there is nothing to do
The tool SHALL return an error, without asking Node-RED to install, when the module is not installed, belongs to Node-RED itself, already runs that version or already has it pending.

#### Scenario: Module not installed
- **WHEN** the module is not installed
- **THEN** the error points to `install-node`

#### Scenario: Already waiting for a restart
- **WHEN** the requested version is already pending
- **THEN** the error says that only the restart is missing

#### Scenario: Module not in the catalogue
- **WHEN** no `version` is given and no catalogue has the module
- **THEN** the error asks for a `version`
