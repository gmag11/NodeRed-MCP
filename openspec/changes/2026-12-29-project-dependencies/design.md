# Design

## Context

- The editor compares both versions as text, and saves with `PUT /projects/:name { dependencies }`, which replaces the whole list.
- `GET /projects/:name` reads `package.json` again, so it includes changes made outside Node-RED.
- Node-RED ignores a failed write of `package.json` and answers 200.
- With the `auto` git workflow Node-RED commits the change by itself; with `manual` it stays as a local change.
- Changing the dependencies does not reload the flows.

## Decisions

### D1. Only an older declared version is outdated

When the declared version is newer than the installed one, the module is the one behind, for example after pulling the project from git. Writing the installed version there would undo the work of someone else. It is reported as `installed-older` and changed only when the client names the module, for example after going back to an older version on purpose.

### D2. Ranges keep their meaning

`~1.2.0` and `^1.2.0` are correct while the installed version satisfies them, although the editor shows a warning. When they are outdated, the prefix is kept. Any other form (URL, tag, complex range) is reported as `not-comparable` and never changed.

### D3. The version on disk counts

When a module is updated but Node-RED has not restarted, the pending version is compared. It is the one that will run.

### D4. Check after writing

The file on disk is read after the change, and the tool fails if the new list is not there.

### D5. No credentials in the answer

A dependency can be a git URL with a token. The user and password of a URL are removed from the answer.

### D6. Report after an update, do not correct

`update-node-module` reports and the client decides, because writing changes a file of the project. It lists every outdated dependency, not only the updated module.

## Risks / Trade-offs

- **Two writers at the same time**: the API has no revision check. → The list is read again on every call, just before writing.
- **`auto` workflow**: the commit also includes files that were already in the git index. This is how Node-RED works; the response says that it was committed.
