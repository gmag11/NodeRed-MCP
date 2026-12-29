## ADDED Requirements

### Requirement: get-project-diff MCP tool
The system SHALL expose a read-only project tool named `get-project-diff` that returns the changes of the active project. `source` SHALL be `working-tree` (default), `index` or `commit`; `sha` SHALL be required for `commit`.

#### Scenario: Changes not in the index
- **WHEN** the client calls the tool without parameters
- **THEN** it receives the changes between the git index and the files on disk

#### Scenario: Changes to be committed
- **WHEN** `source` is `index`
- **THEN** it receives the changes between the last commit and the git index

#### Scenario: Changes of a commit
- **WHEN** `source` is `commit` and `sha` names a commit
- **THEN** it receives the changes between its first parent and that commit

#### Scenario: Missing sha
- **WHEN** `source` is `commit` and `sha` is missing
- **THEN** the tool returns an error that points to `get-project-commits`

#### Scenario: No active project
- **WHEN** no project is active
- **THEN** the tool returns an error that says so

### Requirement: Overview without a file
Without `file`, the tool SHALL return the changed files with their type of change, and, when the flow file is among them, the number of added, deleted, changed and position-only nodes in total and for each flow with changes. Nodes outside a flow SHALL be counted as `global`.

#### Scenario: Flow file and other files changed
- **WHEN** the flow file and `README.md` changed
- **THEN** both are listed and the node counts of each changed flow are included

#### Scenario: New flow
- **WHEN** a flow tab was added
- **THEN** its entry says that the flow itself was added

#### Scenario: Nothing changed
- **WHEN** there are no changes in the source
- **THEN** the file list is empty and the call succeeds

### Requirement: Node diff of the flow file
When `file` is the flow file, the tool SHALL return the added, deleted and changed nodes, paginated, with the changed properties of each changed node. Nodes that only changed position SHALL be counted but not listed.

#### Scenario: Code of a function changed
- **WHEN** one line of a function node changed
- **THEN** the property `func` includes a line diff with that line

#### Scenario: Node only moved on the canvas
- **WHEN** only `x`, `y`, `w` or `h` changed
- **THEN** the node counts as position-only and is not in the list

#### Scenario: Keys in a different order
- **WHEN** a node has the same properties in a different order
- **THEN** it is not reported as changed

#### Scenario: One flow
- **WHEN** `flowId` is given
- **THEN** only the changes of that flow are listed

#### Scenario: One node in full
- **WHEN** `nodeId` is given
- **THEN** only that node is returned, with nothing cut

#### Scenario: Flow file added by the commit
- **WHEN** the flow file did not exist in the previous revision
- **THEN** every node is reported as added

### Requirement: Text diff of other files
When `file` is not the flow file, the tool SHALL return the git diff, paginated by lines.

#### Scenario: Text file changed
- **WHEN** `file` is `README.md` and it changed
- **THEN** the response includes its git diff

#### Scenario: Untracked file
- **WHEN** the file is not tracked by git
- **THEN** the response has `change: "untracked"` and no diff

#### Scenario: File without changes
- **WHEN** the file is not among the changes of the source
- **THEN** the tool returns an error that lists the changed files

### Requirement: Credentials are not exposed
The tool SHALL NOT return the content of the credentials file or the `credentials` field of a node.

#### Scenario: Credentials file changed
- **WHEN** the credentials file changed, with any source
- **THEN** it is listed as changed and its content is never returned

### Requirement: Failures are not reported as changes
When a version of the flow file cannot be read, the tool SHALL return an error, unless git reports that the file was added or deleted.

#### Scenario: Request fails
- **WHEN** reading the old version of a modified flow file fails
- **THEN** the tool returns an error and no node is reported as added or deleted

### Requirement: Merge conflicts
A file with an unresolved conflict SHALL be reported with `change: "conflict"` and its text diff, without a node comparison.

#### Scenario: Conflict in the flow file
- **WHEN** the flow file has an unresolved conflict
- **THEN** the response has the text diff and says that it must be resolved in the editor

### Requirement: Damaged characters are not changes
A node SHALL NOT be reported as changed when the only difference is a character that Node-RED damaged while reading the file from git.

#### Scenario: Large flow file with accents
- **WHEN** Node-RED returns the old version with a non-ASCII character replaced by U+FFFD, and nothing else differs
- **THEN** the node is not reported as changed
