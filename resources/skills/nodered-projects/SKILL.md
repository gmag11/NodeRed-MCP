---
name: nodered-projects
description: >-
  How to work with Node-RED projects (git) and keep palette modules up to date: review changes,
  commit, push, update a module and correct the project dependencies. Covers the order of the
  steps, when to stop and ask the user, and what to do when a tool refuses. Use it before
  reviewing project changes, committing, pushing or updating a module.
tools:
  - get-projects
  - get-project-diff
  - get-project-commits
  - get-project-dependencies
  - update-project-dependencies
  - stage-project-files
  - commit-project
  - push-project
  - get-palette-updates
  - update-node-module
  - get-staging-status
  - deploy
  - refresh-staging
---

# Node-RED Projects and Palette Updates

A **project** keeps the flows of an instance in a git repository. It is an optional feature. The project tools are listed only when the instance has it enabled; the palette tools are always listed.

If the project tools are missing, call `refresh-staging` and read `projects.state`. **It discards edits that are not deployed**, so check `get-staging-status` first. `disabled` means that the instance does not use projects: do not offer git actions.

---

## Where a change can be

"Staging" has two meanings here. Do not mix them.

| Place | How it gets there | Seen with |
|---|---|---|
| 1. **Edits of this server**, not live | `create-node`, `update-node`… | `get-staging-status` |
| 2. **Working tree**: live and on disk | `deploy` | `get-project-diff` |
| 3. **Git index**: chosen for the next commit | `stage-project-files` | `get-project-diff`, `source: "index"` |
| 4. **Local commit** | `commit-project` | `get-project-commits` |
| 5. **Remote** | `push-project` | `commitsToPush` of `commit-project` |

An edit that is not deployed is not in the project. Deploying does not commit, unless Node-RED uses the `auto` git workflow (`workflowMode` in `get-projects`): there, every deploy also commits.

---

## Save changes in git

**Commit or push only when the user asks for it.** A request to commit is not a request to push.

1. `deploy`, if there are pending edits. Test the flows.
2. `get-project-diff` to review what changed.
3. Tell the user which files would go in. If there are changes that you did not make, say so and ask.
4. `stage-project-files` with the names of the files.
5. `get-project-diff` with `source: "index"`: this is exactly what will be committed. Look for passwords or tokens written in function code.
6. `commit-project` with a message in the style of the previous ones (`get-project-commits`).
7. **Show the user the commits that would be sent** and wait for their approval. A push sends every local commit, reaches other people and cannot be undone from here.
8. `push-project`.

**The flow file is staged as a whole.** You cannot commit one flow and leave another out. Suggest a commit after each finished piece of work, before starting the next.

---

## Review a large diff

A flow file can have thousands of nodes. Go from the summary to the detail:

1. No parameters: changed files, and counts for each flow.
2. `flowId`: the nodes of one flow. Use `"global"` for config nodes.
3. `nodeId`: one node in full. Use it when a value has `truncated: true`.

For a past commit, add `source: "commit"` and its `sha`. `positionOnly` nodes were only moved on the canvas: mention the number, do not list them.

---

## Update a palette module

1. `get-palette-updates`.
2. With `mayBreak: true`, tell the user what may stop working and ask. Only then use `allowBreaking: true`.
3. `update-node-module`, one module at a time.
4. If the answer has `projectDependencies.nextStep`, the project still declares the old version. Tell the user and offer `update-project-dependencies`.
5. **Ask the user to restart Node-RED.** You cannot do it, and the old version keeps running until then.
6. After the restart, call `get-palette-updates` again: the module must not be in `pendingRestart`.

`update-project-dependencies` changes `package.json`, which has to be committed like any other file. Without it, another instance that opens the project is told to install the old version.

States in `get-project-dependencies`:

| State | Meaning | What to do |
|---|---|---|
| `outdated` | The project declares an older version | `update-project-dependencies` |
| `installed-older` | The installed module is behind the project | Usually `update-node-module` with the declared version. Do not lower the project unless the user wants the older one |
| `not-installed` | Declared, but missing | Ask, then `install-node` |
| `not-comparable` | A URL, a tag or a complex range | Leave it |

---

## When a tool refuses

Staging, committing and pushing always check the remote first. A refusal protects the work of the user: **explain it and stop. Do not look for a way around it.**

| Message | What to do |
|---|---|
| Commits are missing locally | The user pulls in the editor. Then try again |
| The remote could not be checked | Pass on the explanation of the message. Usually Node-RED was restarted and needs the access again |
| The SSH key may have a passphrase, or a user and password are needed | The user enters it in the editor. **Never ask for a password or passphrase in the conversation** |
| Several SSH keys | Ask the user which one, and pass its name in `sshKey` |
| A merge is in progress, or a file has a conflict | The user finishes it in the editor |
| No files in the git index | `stage-project-files` first |

After the user changes anything in the editor, call `refresh-staging` before editing flows again.

---

## What these tools cannot do

Tell the user to use the editor for: pull, solving conflicts, taking a file out of the index, discarding local changes, changing branch, and creating or opening projects. Restarting Node-RED is also up to the user.
