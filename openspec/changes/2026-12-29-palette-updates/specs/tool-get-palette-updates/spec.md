## ADDED Requirements

### Requirement: get-palette-updates MCP tool
The system SHALL expose a read-only tool named `get-palette-updates` that compares the installed palette modules with the catalogues of the instance. It SHALL return each module with a newer version, with the installed version, the newest one and whether the update may break flows.

#### Scenario: Module with a newer version
- **WHEN** a module is installed in 0.3.1 and the catalogue has 0.4.1
- **THEN** it is listed with both versions and `mayBreak: true`

#### Scenario: Module up to date
- **WHEN** the installed version is equal to or newer than the one in the catalogue
- **THEN** the module only counts in `upToDate`

#### Scenario: Core nodes
- **WHEN** the palette includes the nodes of Node-RED itself
- **THEN** they are not listed or counted

### Requirement: Updates waiting for a restart
Modules already updated but not loaded SHALL be returned apart, with the running and the pending version.

#### Scenario: Update not loaded yet
- **WHEN** a module has a pending version
- **THEN** it is in `pendingRestart` and not in the list of updates

### Requirement: Unknown results are reported
Modules in no catalogue SHALL be listed apart. A catalogue that cannot be read SHALL be reported as a warning; if none can be read, the tool SHALL return an error.

#### Scenario: Private module
- **WHEN** an installed module is in no catalogue
- **THEN** it is in `notInCatalogue` and not counted as up to date

#### Scenario: One of two catalogues fails
- **WHEN** one catalogue cannot be read
- **THEN** the result uses the other one and includes a warning

#### Scenario: No catalogue available
- **WHEN** every catalogue fails
- **THEN** the tool returns an error

### Requirement: Credentials stay in Node-RED
Requests to catalogues SHALL NOT include the Node-RED credentials.

#### Scenario: Catalogue request
- **WHEN** the tool reads a catalogue
- **THEN** the request has no `Authorization` header
