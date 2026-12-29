## ADDED Requirements

### Requirement: update-project-dependencies MCP tool
The system SHALL expose a project tool named `update-project-dependencies` that writes the installed version in the `outdated` dependencies. With `modules` it SHALL change only those, including `installed-older` ones. Every other dependency SHALL stay as it was.

#### Scenario: All the outdated ones
- **WHEN** the client calls the tool without parameters
- **THEN** every outdated dependency has the installed version, and the response lists the old and new values

#### Scenario: Range
- **WHEN** an outdated dependency is `~1.2.0` and 1.3.1 is installed
- **THEN** it becomes `~1.3.1`

#### Scenario: Nothing outdated
- **WHEN** no dependency is outdated
- **THEN** nothing is written and `updated` is empty

#### Scenario: Module that is not outdated
- **WHEN** `modules` includes a module whose state is not `outdated` or `installed-older`
- **THEN** the tool returns an error with its state, and nothing is written

### Requirement: The change is verified
The tool SHALL read `package.json` after writing and return an error if the change is not there. It SHALL say whether the change was committed.

#### Scenario: Node-RED could not write the file
- **WHEN** Node-RED answers 200 but the file did not change
- **THEN** the tool returns an error

#### Scenario: Manual git workflow
- **WHEN** the change is saved and not committed
- **THEN** the response has `committed: false`

### Requirement: Changes made outside Node-RED are kept
The tool SHALL start from the dependencies in the file on disk, so a change made outside Node-RED is not lost.

#### Scenario: File edited by hand
- **WHEN** someone changed the dependencies in `package.json` outside Node-RED
- **THEN** the tool updates the outdated versions and that change is still in the file

### Requirement: The remote is checked before an automatic commit
When Node-RED uses the `auto` git workflow, saving the dependencies also commits them. In that case the tool SHALL check the remote before writing, with the same rules as `commit-project`. When the workflow cannot be read, it SHALL be treated as `auto`.

#### Scenario: Auto workflow and new remote commits
- **WHEN** the workflow is `auto` and the remote has commits that are missing locally
- **THEN** nothing is changed and the error says that they must be pulled first

#### Scenario: Manual workflow
- **WHEN** the workflow is `manual`
- **THEN** the dependencies are saved without asking the remote, because nothing is committed
