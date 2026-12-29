# Proposal

## Why

An MCP client can choose the files of a commit with `stage-project-files`, but cannot create it. A commit made on top of an old copy of the branch leads to a merge later, and a merge of a flow file is hard to solve. The state of the remote has to be known before committing, not when pushing.

## What Changes

- **`commit-project`** commits the files in the git index of the active project, after checking with the remote that no commits are missing locally. It is a project tool: listed only when projects are enabled.

Push comes in a later change.

## Capabilities

### New Capabilities

- `tool-commit-project`: commit the git index after checking the remote.

### Modified Capabilities

None.

## Impact

- New module `src/tools/commit-project.js`; changes in `src/nodered/project-git.js`, `src/server.js`, `src/schemas/responses.js` and `README.md`.
- It needs the `projects.write` permission, and git access to the remote for the Node-RED user of the MCP server.

**Out of scope**
- Push, pull, solving conflicts and changing the last commit.
- Receiving passwords or passphrases. The tool only uses SSH keys that are already saved in Node-RED.
