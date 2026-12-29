# Proposal

## Why

The Node-RED editor shows what changed in a project: local changes, changes in the git index, and each commit. An MCP client cannot see any of it, so it cannot review work before a commit or explain what a past commit did.

The plain git diff is not enough for flows. A function node is stored as one long JSON line, so changing one line of code shows the whole function as replaced. The editor solves this by comparing the flow file node by node.

## What Changes

- **`get-project-diff`** (read-only) shows the changes of the active project in the working tree, in the git index or in one commit:
  - without `file`, the list of changed files and, like the editor, the number of changed nodes in each flow;
  - for the flow file, the added, deleted and changed nodes with their changed properties, and a line diff for code and other long text;
  - for any other file, the git diff.
- **`get-project-commits`** (read-only) lists the commits, which gives the `sha` that `get-project-diff` needs.
- The content of the credentials file is never returned.

Both are project tools: they are listed only when projects are enabled.

## Capabilities

### New Capabilities

- `tool-get-project-diff`: changes of the active project by source, file and node.
- `tool-get-project-commits`: paginated commit list.

### Modified Capabilities

None.

## Impact

- New modules `src/nodered/project-git.js`, `src/tools/flow-diff.js`, `src/tools/get-project-diff.js` and `src/tools/get-project-commits.js`; changes in `src/server.js`, `src/schemas/responses.js` and `README.md`.
- New dependency: `diff` (BSD-3-Clause, no dependencies of its own), for the line diff of long text.
- Requires the `projects.read` permission.

**Out of scope**
- Anything that writes: stage, commit, revert, resolve conflicts, push, pull.
- Comparing two arbitrary commits or branches. The editor does not offer it either.
- Staged edits of the MCP that are not deployed. They are not in the project until `deploy`.
