# Design

## Context

`GET /projects/:name/status?remote=true` makes Node-RED run `git fetch` and return `commits.ahead` and `commits.behind`. Measured on 5.0.12:

- When the fetch fails, the answer is still 200, with the **old** numbers and `branches.remoteError`. An instance showed 0 and 0 with `git_auth_failed`.
- The access to a remote is kept in memory, for each Node-RED user. They are lost on restart, and the ones given in the editor by one user do not serve another.
- `POST /projects/:name/commit { message }` commits everything in the index.

## Decisions

### D1. Being behind stops the commit

If the remote has commits that are missing locally, nothing is committed and the client is told to pull first. Local commits that are not pushed are normal and only reported.

### D2. An unknown state also stops it

Any `remoteError` is a refusal, whatever the numbers say. There is no parameter to skip the check: whoever wants to commit without it can do it in the editor.

### D3. Projects with nothing to compare can commit

Without a remote, or in a branch that does not follow a remote one, there is nothing to be behind of. The response says that nothing was compared.

### D4. Merges end in the editor

With a merge in progress the commit closes it. It needs somebody to have checked the conflicts.

### D5. Check that the commit exists

The newest commit is read before and after. The response has the commit and its files.

### D6. Recover the SSH access after a restart

Node-RED saves the SSH keys of each user, but forgets which one opens a remote when it restarts. The editor asks for it and sends `PUT /projects/:name/remotes/:remote { auth: { keyFile, passphrase } }`. The tool does the same when access is denied: it sends the name of the key, never its content, and tries once.

- One saved key: it is used, and the response names it.
- Several: the error lists the names and `sshKey` chooses.
- A passphrase, or an HTTPS remote: the user gives it in the editor. The tool has no parameter for secrets, because they would go through the conversation.

## Risks / Trade-offs

- **Someone pushes between the check and the commit.** → It is seen when pushing.
- **The MCP server uses another Node-RED user than the editor.** → The error explains that the keys belong to each user.
