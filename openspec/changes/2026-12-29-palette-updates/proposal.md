# Proposal

## Why

The server can install and remove palette modules, but not update them. `install-node` sends only the module name, and Node-RED rejects it when the module is already installed. Removing and installing again is not a safe workaround: the flows that use the module stop working in between.

There is also no way to know which modules have a newer version, which the editor shows in its palette manager.

## What Changes

- **`get-palette-updates`** (read-only) lists the installed modules that have a newer version, the updates waiting for a restart and the modules that no catalogue knows.
- **`update-node-module`** updates one module, to the newest version in the catalogue or to a given one. An update that may break flows needs an explicit confirmation parameter.

## Capabilities

### New Capabilities

- `tool-get-palette-updates`: installed modules compared with the catalogues.
- `tool-update-node-module`: update of one installed module.

### Modified Capabilities

None.

## Impact

- New modules `src/nodered/palette.js`, `src/tools/get-palette-updates.js` and `src/tools/update-node-module.js`; changes in `src/server.js`, `src/schemas/responses.js` and `README.md`. No new dependencies.
- The MCP server makes requests to the catalogue configured in Node-RED, `https://catalogue.nodered.org` by default. Until now it only contacted Node-RED.

**Out of scope**
- Restarting Node-RED. The Admin API cannot do it; the user does it.
- Updating every module at once: one by one, a failure can be traced to its module.
- Updating Node-RED itself.
