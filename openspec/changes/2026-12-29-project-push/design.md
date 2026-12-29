# Design

## Context

`POST /projects/:name/push` runs `git push` to the branch that the project follows and answers 204. Node-RED never forces it. A push sends **every** local commit, not only the last one, and cannot be undone from here.

## Decisions

### D1. The same check as `commit-project`

The remote is asked first, with the same recovery of the SSH access and the same refusals: commits missing locally, a remote that cannot be checked, or a merge in progress. Git would reject the first case anyway, but its message does not say what to do.

### D2. Say what is sent

The response lists the commits. The description asks the client to show them to the user before, because a push reaches other people.

### D3. Nothing to send is not an error

The call succeeds with an empty list and does not push.

### D4. The branch must follow a remote one

Without it, choosing where to push is a decision of the user, which the editor offers.

### D5. Check the result

After the push the project must have no commits left to send. Otherwise the tool returns an error.

## Risks / Trade-offs

- **Someone pushes between the check and the push.** → Git rejects it and nothing is lost: the error says that it must be pulled first.
