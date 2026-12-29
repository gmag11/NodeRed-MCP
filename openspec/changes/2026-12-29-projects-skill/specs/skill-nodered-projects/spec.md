## ADDED Requirements

### Requirement: nodered-projects skill
The system SHALL include a skill named `nodered-projects` that explains how to review, commit and push the changes of a project, and how to update palette modules.

#### Scenario: Skill is available
- **WHEN** a client calls `list-skills`
- **THEN** `nodered-projects` is in the list, and `get-skill` returns its content

### Requirement: The skill separates both meanings of staging
The skill SHALL tell the edits of the server that are not deployed apart from the files in the git index.

#### Scenario: Edit not deployed
- **WHEN** the model wants to commit an edit that is not deployed
- **THEN** the skill tells it to call `deploy` first

### Requirement: The skill keeps the user in control
The skill SHALL tell the model to commit and push only when asked, to show the commits before a push, to leave restarts to the user, and never to ask for passwords in the conversation.

#### Scenario: Push
- **WHEN** the user asked only for a commit
- **THEN** the skill tells the model not to push

#### Scenario: Tool refuses
- **WHEN** a tool refuses because of the state of the remote
- **THEN** the skill tells the model to explain it and stop

### Requirement: The skill matches the tools
Every tool named in the skill SHALL exist, and every project tool SHALL be named in it.

#### Scenario: New project tool
- **WHEN** a project tool is added and the skill does not name it
- **THEN** a test fails
