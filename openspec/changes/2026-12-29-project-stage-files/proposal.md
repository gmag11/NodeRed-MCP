# Proposal

## Why

An MCP client can see the changes of a project but cannot prepare a commit. The first step is to choose which files it will include, which the editor does with the **+** button of each file.

## What Changes

- **`stage-project-files`** adds changed files of the active project to the git index. It is a project tool: listed only when projects are enabled.

Commit and push come in later changes.

## Capabilities

### New Capabilities

- `tool-stage-project-files`: add changed files to the git index.

### Modified Capabilities

None.

## Impact

- New module `src/tools/stage-project-files.js`; changes in `src/nodered/project-git.js`, `src/server.js`, `src/schemas/responses.js` and `README.md`.
- It needs the `projects.write` permission.

**Out of scope**
- Taking files out of the index, committing, pushing and resolving conflicts.
- Staging part of a file. Node-RED does not offer it.
