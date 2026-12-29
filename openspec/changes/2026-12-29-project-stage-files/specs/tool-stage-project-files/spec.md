## ADDED Requirements

### Requirement: stage-project-files MCP tool
The system SHALL expose a project tool named `stage-project-files` that adds the given changed files of the active project to the git index. It SHALL return the files in the index and the ones that still have changes outside it. It SHALL NOT commit.

#### Scenario: One modified file
- **WHEN** `package.json` and `flows.json` changed and the client stages `package.json`
- **THEN** the index has only `package.json`, and `flows.json` is still among the other changes

#### Scenario: New or deleted file
- **WHEN** the file is untracked or was deleted
- **THEN** its creation or deletion is added to the index

#### Scenario: Already in the index
- **WHEN** the file has no changes outside the index
- **THEN** the call succeeds and the index does not change

### Requirement: Only changed files are accepted
Every name SHALL be a file with changes. Otherwise the tool SHALL return an error with the changed files, and add nothing.

#### Scenario: One name is wrong
- **WHEN** one of two names has no changes
- **THEN** the tool returns an error and neither file is added

#### Scenario: Pattern or folder
- **WHEN** the name is `*` or a folder
- **THEN** the tool returns an error

#### Scenario: File with a conflict
- **WHEN** the file has an unresolved merge conflict
- **THEN** the tool returns an error that says it must be resolved in the editor

### Requirement: Warnings
The tool SHALL warn when the flow file is added and this server has edits that are not deployed, and when the credentials file is added and the project does not encrypt it.

#### Scenario: Edits not deployed
- **WHEN** the flow file is staged with edits pending in this server
- **THEN** the response warns that they are not included until `deploy`

#### Scenario: Credentials in plain text
- **WHEN** the credentials file is staged in a project without encryption
- **THEN** the response warns that the commit would contain them in plain text

### Requirement: The remote is checked before staging
The tool SHALL ask the remote for its state before adding files, with the same rules as `commit-project`. It SHALL NOT add any file when the remote has commits that are missing locally or cannot be checked.

#### Scenario: Remote with new commits
- **WHEN** the remote has commits that are missing locally
- **THEN** nothing is added and the error says that they must be pulled first

#### Scenario: Remote that cannot be checked
- **WHEN** the access to the remote is denied and cannot be recovered
- **THEN** nothing is added and the error gives the reason

#### Scenario: Branch without a remote
- **WHEN** the branch does not follow a remote one
- **THEN** the files are added
