## ADDED Requirements

### Requirement: get-project-dependencies MCP tool
The system SHALL expose a read-only project tool named `get-project-dependencies` that returns each dependency of the active project with its declared version, the installed one and its state: `ok`, `outdated`, `installed-older`, `not-installed` or `not-comparable`.

#### Scenario: Module updated in the palette
- **WHEN** the project declares 5.5.3 and 5.5.4 is installed
- **THEN** the state is `outdated`

#### Scenario: Installed module is behind
- **WHEN** the project declares 5.5.4 and 5.5.3 is installed
- **THEN** the state is `installed-older`

#### Scenario: Range
- **WHEN** the project declares `~1.2.0` and 1.2.5 is installed
- **THEN** the state is `ok`

#### Scenario: Update waiting for a restart
- **WHEN** a module has a pending version
- **THEN** the pending version is compared and `pendingRestart` is `true`

### Requirement: Modules missing in the list
The tool SHALL return the modules used by the flows that the project does not declare.

#### Scenario: Module used but not declared
- **WHEN** a flow uses a node of a module that is not among the dependencies
- **THEN** the module is in `unlisted` with its installed version

### Requirement: Credentials in dependencies are hidden
The response SHALL NOT include the user or password of a dependency URL.

#### Scenario: Git URL with a token
- **WHEN** a dependency is `git+https://token@host/repo.git`
- **THEN** the response shows it without the token
