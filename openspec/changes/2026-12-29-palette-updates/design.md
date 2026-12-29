# Design

## Context

Measured on Node-RED 5.0.12 with a real module:

| Request to `POST /nodes` | Answer |
|---|---|
| Installed module, no version | 400 `module_already_loaded` |
| Same version as the running one | 400 `module_already_loaded` |
| Another version | 200, with `pending_version` |
| Version that does not exist | 400 `Install failed` |
| `version: "latest"` | 200, but `pending_version` is the text `latest` |

After an update, `version` is still the running one and `pending_version` is the one on disk, until Node-RED restarts.

The editor reads the newest versions from the catalogues in `editorTheme.palette.catalogues`, or from `https://catalogue.nodered.org/catalogue.json`.

## Decisions

### D1. Same source as the editor

The catalogues, not the npm registry: one request covers every module, and private catalogues work. When two catalogues have the same module, the higher version is used. Catalogue requests carry no Node-RED credentials.

### D2. Always send an exact version

Without `version`, the tool uses the one in the catalogue. Tags such as `latest` are rejected, because Node-RED would store the tag as the pending version.

### D3. Confirm updates that may break flows

An update may break when the major version changes or, below 1.0.0, when the minor changes. This is the rule npm uses for `^`. Those updates are refused unless `allowBreaking` is `true`. The same applies to going back to an older version across that limit.

### D4. Report what is not known

A catalogue that fails, a module in no catalogue and missing permissions are reported. They are never counted as "up to date". If every catalogue fails, the call fails.

### D5. Include modules that only have plugins

They are not in `GET /nodes`, so `GET /plugins` is read too. Versions of Node-RED without that endpoint return 404, which is ignored.

### D6. Register with `registerTool`

With `server.tool()` in the form used by the other tools, the SDK drops the annotations and the output schema. A tool that changes the instance must publish its annotations.

## Risks / Trade-offs

- **The catalogue can lag behind npm.** → `version` accepts any published version.
- **Back to the running version while an update is pending**: Node-RED refuses it. → The tool explains that a restart is needed first.
- **Long installations** keep the call open, as with `install-node`.
