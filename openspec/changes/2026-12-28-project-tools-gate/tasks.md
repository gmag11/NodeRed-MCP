# Tasks

## 1. Detection

- [x] 1.1 Add `src/nodered/projects.js`: read `GET /settings` with a 5-second limit and return `{ state, reason, activeProject, workflowMode }`, keeping only those fields
- [x] 1.2 Test every row of the table in `design.md`, plus 401, 403, timeout, network error and a non-JSON answer
- [x] 1.3 Test that a credential secret in the settings never reaches the result or the log

## 2. Tool visibility

- [x] 2.1 Add the helper in `src/server.js` that registers a project tool, disabled, and adds it to the group
- [x] 2.2 Run the detection in parallel with the staging load and apply the state
- [x] 2.3 Test with an in-memory MCP client: tool list in the three states, call to a hidden tool, start-up with a failed detection

## 3. Tools

- [x] 3.1 Add `src/tools/get-projects.js` and its response schema, registered with the helper
- [x] 3.2 Test `get-projects`: several projects, none, active project changed, missing permission
- [x] 3.3 `refresh-staging`: detect again, update visibility, return `projects`; keep visibility on `unknown`
- [x] 3.4 Test the change of state in both directions and the `list_changed` notification

## 4. Documentation and verification

- [x] 4.1 README: `get-projects`, when project tools appear, and the permissions they need
- [x] 4.2 Run the full test suite
- [x] 4.3 Check against local Node-RED instances with projects enabled, disabled and without git, over stdio and HTTP
