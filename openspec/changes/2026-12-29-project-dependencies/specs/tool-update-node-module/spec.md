## ADDED Requirements

### Requirement: Report project dependencies left out of sync
When projects are enabled and one is active, `update-node-module` SHALL return the dependencies of the project that no longer match the installed modules, and how to correct them with `update-project-dependencies`. It SHALL NOT change them.

#### Scenario: The project declares the old version
- **WHEN** a module is updated from 5.5.3 to 5.5.4 and the project declares 5.5.3
- **THEN** the response lists it with both versions, before Node-RED restarts, and names the next step

#### Scenario: Other dependencies were already outdated
- **WHEN** another dependency was outdated before the update
- **THEN** it is listed too

#### Scenario: Everything matches
- **WHEN** no dependency is out of sync
- **THEN** the list is empty and there is no next step

### Requirement: Only with projects enabled
When projects are not enabled, or none is active, the tool SHALL NOT mention dependencies or call the projects API.

#### Scenario: Instance without projects
- **WHEN** a module is updated and projects are disabled
- **THEN** the response has no information about dependencies

### Requirement: A failed check does not hide the update
When the dependencies cannot be checked, the tool SHALL still report the update, with a warning.

#### Scenario: Missing permission
- **WHEN** the module was updated and the project cannot be read
- **THEN** the response reports the update and includes the warning
