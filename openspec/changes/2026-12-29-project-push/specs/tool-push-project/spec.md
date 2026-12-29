## ADDED Requirements

### Requirement: push-project MCP tool
The system SHALL expose a project tool named `push-project` that sends the local commits of the active project to the remote branch that it follows. It SHALL return the commits sent and the remote branch. It SHALL NOT force the push.

#### Scenario: Two local commits
- **WHEN** there are 2 commits that are not in the remote, and none missing locally
- **THEN** both are sent, and the response lists them

#### Scenario: Nothing to send
- **WHEN** there are no local commits to send
- **THEN** the call succeeds with an empty list and no push is made

#### Scenario: Changes without a commit
- **WHEN** there are changes that are not committed
- **THEN** they are not sent and stay as they were

### Requirement: The remote is checked before the push
The tool SHALL check the remote as `commit-project` does, and SHALL NOT push when commits are missing locally, the remote cannot be checked, a merge is in progress or the branch does not follow a remote one.

#### Scenario: Remote with new commits
- **WHEN** the remote has commits that are missing locally
- **THEN** nothing is sent and the error says that they must be pulled first

#### Scenario: Access lost after a restart
- **WHEN** access to an SSH remote is denied and the saved key opens it
- **THEN** the access is recovered and the push goes on

#### Scenario: Branch without a remote
- **WHEN** the branch does not follow a remote one
- **THEN** nothing is sent and the error says that the user must choose it in the editor

### Requirement: The result is verified
The tool SHALL return an error when the remote rejects the push or when local commits are still not sent after it.

#### Scenario: Rejected by the remote
- **WHEN** the remote rejects the push, for example in a protected branch
- **THEN** the tool returns an error with the reason, and the commits stay in the project
