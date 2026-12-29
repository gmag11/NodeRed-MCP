# Proposal

## Why

Node-RED can keep its flows in projects backed by git, but the feature is optional and off by default. The next changes will add MCP tools for projects. On an instance without projects those tools can only fail, and they take up space in the tool list that every client loads.

The server needs to know whether the connected instance has projects enabled, and offer the project tools only in that case.

## What Changes

- **Detection.** When a session starts, the server reads `GET /settings` and classifies projects as `enabled`, `disabled` or `unknown`. The signal is `editorTheme.projects.enabled`, the one the Node-RED editor uses.
- **Conditional tool list.** Project tools are listed only when the state is `enabled`. In the other states they are hidden and cannot be called. All other tools are unaffected.
- **Re-check on `refresh-staging`.** If the state changed, the tool list is updated and the client is notified.
- **First project tool: `get-projects`** (read-only). It returns the project names, the active project and the git workflow mode. It makes the conditional list usable and testable; the remaining tools come in later changes.

## Capabilities

### New Capabilities

- `project-tools-visibility`: detection of the projects state and the rule that shows or hides project tools.
- `tool-get-projects`: read-only list of projects with the active one.

### Modified Capabilities

- `mcp-server-core`: the tool list no longer is the same for every instance; it depends on the projects state.
- `tool-refresh-staging`: also re-checks the projects state.

## Impact

- New modules `src/nodered/projects.js` and `src/tools/get-projects.js`; changes in `src/server.js`, `src/tools/refresh-staging.js` and `src/schemas/responses.js`.
- One more request (`GET /settings`) per session. No new dependencies and no new configuration.
- Instances without projects see no change in their tool list.

**Out of scope**
- Tools that change projects or git state: switch, commit, push, pull, branches.
- What happens to staged edits when the active project changes. The change that adds project switching must solve it.
- Enabling projects in an instance; that is done in the Node-RED `settings.js`.
