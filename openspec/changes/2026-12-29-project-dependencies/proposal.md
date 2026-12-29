# Proposal

## Why

A project lists the modules it needs, with their versions, in its `package.json`. Updating a module in the palette does not change that list, so it goes stale: another instance that opens the project is told to install the old version.

The editor marks such a dependency with a warning, but its only button installs the version in the list, which undoes the update. The list has to be corrected by hand as JSON.

## What Changes

- **`get-project-dependencies`** (read-only) compares the dependencies of the active project with the installed modules and says which are outdated, missing or not listed.
- **`update-project-dependencies`** writes the installed version in the outdated dependencies, all of them or the ones given.
- **`update-node-module`** says which dependencies of the project are out of sync after an update, when projects are enabled.

The first two are project tools: they are listed only when projects are enabled.

This change needs `2026-12-28-project-tools-gate`, `2026-12-29-project-diff-tools` and `2026-12-29-palette-updates`.

## Capabilities

### New Capabilities

- `tool-get-project-dependencies`: state of each dependency of the active project.
- `tool-update-project-dependencies`: correction of outdated version numbers.

### Modified Capabilities

- `tool-update-node-module`: reports the dependencies left out of sync.

## Impact

- New modules `src/tools/project-dependencies.js`, `src/tools/get-project-dependencies.js` and `src/tools/update-project-dependencies.js`; changes in `src/nodered/project-git.js`, `src/server.js`, `src/schemas/responses.js` and `README.md`. `src/tools/update-node-module.js` uses them.
- First project tool that writes. It needs the `projects.write` permission.

**Out of scope**
- Adding or removing dependencies. They are only reported.
- Installing modules, and committing the change.
