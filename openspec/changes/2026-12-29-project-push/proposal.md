# Proposal

## Why

With `stage-project-files` and `commit-project` an MCP client can prepare and create a commit, but it stays in the instance. Sending it to the remote is the last step.

## What Changes

- **`push-project`** sends the local commits of the active project to the remote branch that it follows, after checking the remote. It is a project tool: listed only when projects are enabled.

## Capabilities

### New Capabilities

- `tool-push-project`: send local commits to the remote.

### Modified Capabilities

None.

## Impact

- New modules `src/tools/push-project.js` and `src/tools/project-remote.js`, the second with the checks shared with `commit-project`; changes in `src/nodered/project-git.js`, `src/server.js`, `src/schemas/responses.js` and `README.md`.
- It needs the `projects.write` permission and git access to the remote, as `commit-project` does.

**Out of scope**
- Pull, forced push, tags, and choosing or creating the remote branch.
