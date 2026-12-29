# Design

## Context

What the editor does, read from its source and measured on Node-RED 5.0.12 with a local project:

| View in the editor | Text diff | Old version of the flow | New version |
|---|---|---|---|
| Local changes | `GET /projects/:name/diff/tree/:file` | `:0` (or `@` if the index has no change) | `_` |
| Changes to commit | `GET /projects/:name/diff/index/:file` | `@` | `:0` |
| Commit | `GET /projects/:name/commits/:sha` | `<sha>~1` | `<sha>` |

Versions come from `GET /projects/:name/files/:revision/:file`, which returns `{ content }`. The editor parses both and compares nodes by ID in the browser. The server has no endpoint for the node comparison.

Other facts:
- The API only works on the active project; any other name returns 400.
- An untracked file and a file that does not exist both return an empty diff with status 200.
- A revision without the file returns 400. The editor treats every failure as an empty flow.
- `GET /projects/:name/commits?limit=1&before=<sha>` returns that commit, with its parents.
- The text diffs of files ignore whitespace (`git diff -w`).

## Decisions

### D1. One diff tool with a `source`

`working-tree`, `index` or `commit`, the three views of the editor. The word "staged" is avoided in the parameters because this server already uses it for edits that are not deployed.

### D2. Compare nodes in the MCP server

It follows the rules of the editor: match by ID, and separate nodes that only changed position. There are two differences:
- Properties are compared one by one, so a different key order in the file is not a change. The editor compares the whole serialized node.
- Position-only changes are counted, as in the editor, but not listed. `nodeId` still shows them.

### D3. A missing version is an empty flow only when git says so

The change type (added, deleted, renamed) decides whether the old or new version is read. Any other failure is an error. Copying the editor here would report every node as deleted after a network error.

### D4. Short answers first

The overview returns file names and the counts of each flow with changes, the same first view as the editor. `flowId` then limits the node list to one flow. Details need `file`, and are paginated. Long values are cut in the list and marked `truncated`; `nodeId` returns them complete.

### D5. The credentials file is hidden

It is encrypted by default, but Node-RED allows it in plain text. The tool reports that it changed and never requests or returns its content. Old names are covered by the `_cred.json` suffix. The `credentials` field of a node is removed too, as in the other tools.

### D6. Conflicts are reported, not compared

During a merge with conflicts the index has no single version of the file. The tool returns the text diff with `change: "conflict"`. Resolving stays in the editor.

### D7. Use the `diff` package

A correct and fast line diff is not trivial for functions of thousands of lines. The package is small, has no dependencies and runs on Node 18.

### D8. Tolerate characters damaged by Node-RED

Node-RED 5.0.12 appends the output of git chunk by chunk as text. A non-ASCII character cut between two chunks becomes several U+FFFD. On a real 5.0.12 instance with a large flow file it happened in about half of the reads, and the editor showed an unchanged node as changed. The tool reads such a version up to three times, and then treats a run of U+FFFD as equal to any single character.

## Risks / Trade-offs

- **Secrets written in function code** appear in the diff, as they already do in `get-node-detail`.
- **Merge commits**: like the editor, the flow is compared with the first parent. The response marks the commit as a merge.
- **Whitespace-only changes** in text files give an empty diff. The response says so.
