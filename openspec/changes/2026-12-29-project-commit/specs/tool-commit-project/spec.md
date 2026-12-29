## ADDED Requirements

### Requirement: commit-project MCP tool
The system SHALL expose a project tool named `commit-project` that commits the files in the git index of the active project with the given `message`. It SHALL return the commit, its files and the changes left out. It SHALL NOT push.

#### Scenario: One file in the index
- **WHEN** only `package.json` is in the index and the remote has nothing new
- **THEN** a commit with only that file is created, and the response has its sha

#### Scenario: Empty index
- **WHEN** no file is in the index
- **THEN** the tool returns an error that points to `stage-project-files`

#### Scenario: Merge in progress
- **WHEN** the project has a merge in progress
- **THEN** the tool returns an error that says it must be finished in the editor

### Requirement: The remote is checked before the commit
The tool SHALL ask the remote for its state before committing, and SHALL NOT commit when the remote has commits that are missing locally.

#### Scenario: Remote with new commits
- **WHEN** the remote branch has 2 commits that are missing locally
- **THEN** nothing is committed and the error says that 2 commits must be pulled first

#### Scenario: Local commits not pushed
- **WHEN** there are local commits that are not in the remote, and none missing
- **THEN** the commit is created and the response has the number of commits to push

#### Scenario: Branch without a remote
- **WHEN** the project has no remote, or its branch does not follow a remote one
- **THEN** the commit is created and the response says that there was nothing to compare

### Requirement: An unknown remote state stops the commit
When the remote cannot be checked, the tool SHALL return an error with the reason and SHALL NOT commit.

#### Scenario: Access denied with old numbers
- **WHEN** Node-RED reports `git_auth_failed` together with 0 commits behind
- **THEN** nothing is committed, and the error says how to give Node-RED access to the remote, unless the access can be recovered

### Requirement: Passwords are left to the user
The tool SHALL NOT accept, ask for or send a passphrase or password. When one is needed it SHALL stop and say that the user must enter it in the editor.

#### Scenario: SSH key with a passphrase
- **WHEN** the saved key has a passphrase
- **THEN** nothing is committed and the error asks for the user to act in the editor

### Requirement: Recover the access with a saved SSH key
When access to an SSH remote is denied, the tool SHALL tell Node-RED to use the SSH key saved for its user, and check the remote once more before deciding. The response SHALL name the key used.

#### Scenario: After a restart of Node-RED
- **WHEN** access is denied and the user has one saved key that opens the remote
- **THEN** the remote is checked with that key, and the commit goes on if nothing is missing locally

#### Scenario: Several keys
- **WHEN** there are several saved keys and `sshKey` is not given
- **THEN** nothing is committed and the error lists their names

#### Scenario: The key does not work
- **WHEN** access is still denied with the key
- **THEN** nothing is committed and the error says that it may have a passphrase and what the user must do in the editor

#### Scenario: HTTPS remote
- **WHEN** the remote uses HTTPS
- **THEN** nothing is committed and the error asks the user to enter the access in the editor
