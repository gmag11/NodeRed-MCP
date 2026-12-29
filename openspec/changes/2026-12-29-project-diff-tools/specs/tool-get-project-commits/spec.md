## ADDED Requirements

### Requirement: get-project-commits MCP tool
The system SHALL expose a read-only project tool named `get-project-commits` that lists the commits of the active project, newest first, with `sha`, `subject`, `author`, `date`, `refs` and `merge`. `limit` SHALL default to 20.

#### Scenario: Recent commits
- **WHEN** the client calls the tool without parameters
- **THEN** it receives up to 20 commits and the total number

#### Scenario: Next page
- **WHEN** the client passes the `nextBefore` value of the previous answer as `before`
- **THEN** it receives the following commits, without repeating any

#### Scenario: Project without commits
- **WHEN** the project has no commits
- **THEN** the list is empty and the call succeeds
