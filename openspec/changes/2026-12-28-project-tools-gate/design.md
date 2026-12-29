# Design

## Context

`createMcpServer` in `src/server.js` registers every tool and loads the staging. It runs once in stdio mode and once per session in HTTP mode, so a check made there covers both transports.

The Admin API behavior was measured on Node-RED 5.0.12:

| Instance | `editorTheme.projects.enabled` | `git` key in `/settings` | `GET /projects` |
|---|---|---|---|
| Enabled, with an active project | `true` | yes | 200 |
| Enabled, no projects yet | `true` | yes | 200 |
| Disabled | `false` | no | 404 |
| Not configured | absent | no | 404 |
| Enabled in `settings.js`, git not installed | `false` | yes | 400 |
| Editor disabled | absent | no | 404 |

`/settings` needs the `settings.read` permission and `/projects` needs `projects.read`. The field is also present in the source of versions 0.20.0, 1.3.0, 2.2.0, 3.1.0 and 4.0.0; those were not run.

## Goals / Non-Goals

**Goals**
- Offer project tools only where they can work.
- Never report "disabled" when the truth is "could not find out".
- Let later changes add a project tool without repeating the check.

**Non-Goals**
- Following changes in real time. Enabling projects requires a Node-RED restart.

## Decisions

### D1. Use `editorTheme.projects.enabled` from `GET /settings`

It is the only signal that is right in every measured case. The `git` key and a non-404 answer from `/projects` both give a false positive when git is not installed. The presence of `project` was rejected too: it is missing when projects are enabled but none is active.

### D2. "Enabled" decides, not "has an active project"

With projects enabled and none active, listing projects and later creating or opening one are precisely the useful actions. A tool that needs an active project must check it when called and say so in its error.

### D3. Three states

- `enabled`: the field is `true`.
- `disabled`: `/settings` returned a JSON object and the field is not `true`.
- `unknown`: the request failed, was rejected (401/403), timed out, or did not return a JSON object.

`unknown` hides the tools, like `disabled`, but the server log gives the reason, so a missing permission is not mistaken for a disabled feature.

### D4. Register always, enable on demand

Project tools are registered at start-up and disabled with the handle returned by the SDK, then enabled when the state is `enabled`. This was checked with the installed SDK (1.29.0): a disabled tool is not listed, calling it returns an error, and enabling it sends `notifications/tools/list_changed`.

Registering tools only after detection was rejected: a later re-check would need a second registration path and could not hide tools again.

A single helper in `src/server.js` registers a project tool and adds its handle to the group. Later changes only call that helper.

### D5. Detection never blocks the server

It runs in parallel with the staging load and has a 5-second limit. Any failure becomes `unknown`.

### D6. Return and log named fields only

`/settings` holds data that must not reach the client or the log. Some Node-RED versions may include sensitive project details, such as the credential secret or remotes with credentials in the URL. The code reads `enabled`, `workflow.mode` and `project.name`, and discards the rest.

### D7. Re-check in `refresh-staging`

It is the existing action for "re-read the instance". If the re-check gives `unknown`, the previous visibility is kept: a momentary failure must not remove tools in the middle of a task.

## Risks / Trade-offs

- **Clients that ignore `list_changed`** keep the old list until they reconnect. → A new session always detects again.
- **Users without `settings.read`** never see the project tools, even if they could use them. → The log names the missing permission.
- **A project tool is not in the list and the model does not know why.** → `refresh-staging` returns the state and its reason, and the README explains the condition.
