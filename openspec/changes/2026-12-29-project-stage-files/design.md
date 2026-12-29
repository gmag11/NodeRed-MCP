# Design

## Context

`POST /projects/:name/stage { files }` runs `git add` on the list and returns the new status. The files in the index are the ones the next commit includes.

This server already uses the word "staging" for flow edits that are not deployed. They are different things.

## Decisions

### D1. The files are always named

There is no "stage everything" option. The client has to say what goes into the commit, so an unrelated local change does not get in unnoticed.

### D2. Check the names before asking

Git accepts folders and patterns such as `*`. Every name must be one of the changed files, or nothing is added. A file that is already in the index is not an error.

### D3. Refuse files with a conflict

For git, adding such a file means that the conflict is solved, even with the conflict marks still inside.

### D4. Warn about two mistakes that are hard to see

- The flow file is added while this server has edits that are not deployed: they are not in the file.
- The credentials file is added and the project does not encrypt it.

### D5. Explain both meanings of "staging"

The name has "project files" and the description says "git index", to tell it apart from the staged flow edits.

### D6. Check the remote before staging too

A change prepared on an old copy ends in a merge, and it is easier to pull before anything is in the index. The check, its refusals and the recovery of the SSH access are the ones of `commit-project`.
