/**
 * MCP tool: get-palette-updates
 *
 * Lists the installed palette modules that have a newer version, using the
 * same catalogues as the palette manager of the editor.
 */

import { getInstalledModules, getCatalogueVersions, compareVersions, mayBreak } from '../nodered/palette.js';
import { formatSuccess } from './response-utils.js';
import { ANN_READONLY } from './constants.js';
import { PaletteUpdatesResponseSchema } from '../schemas/responses.js';

/**
 * Handler for the get-palette-updates MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 */
export async function handleGetPaletteUpdates(client) {
  const [{ modules, warnings }, catalogue] = await Promise.all([
    getInstalledModules(client),
    getCatalogueVersions(client),
  ]);

  const result = { updates: [], pendingRestart: [], notInCatalogue: [], upToDate: 0 };
  for (const [module, { installed, pending }] of [...modules].sort(([a], [b]) => a.localeCompare(b))) {
    const available = catalogue.latest.get(module);
    const order = available && compareVersions(available.version, installed);
    if (pending) {
      result.pendingRestart.push({ module, installed, pending });
    } else if (!available) {
      result.notInCatalogue.push({ module, installed });
    } else if (order === null) {
      warnings.push(`${module}: versions ${installed} and ${available.version} cannot be compared`);
    } else if (order > 0) {
      result.updates.push({
        module,
        installed,
        latest: available.version,
        mayBreak: mayBreak(installed, available.version),
        ...(available.url && { url: available.url }),
      });
    } else {
      result.upToDate += 1;
    }
  }

  return formatSuccess({
    ...result,
    updatesAllowed: catalogue.updatesAllowed,
    warnings: [...warnings, ...catalogue.warnings],
  });
}

export const getPaletteUpdatesDefinition = {
  name: 'get-palette-updates',
  description:
    'List the installed palette modules that have a newer version: installed and latest version, and whether ' +
    'the update may break flows. Also lists updates waiting for a Node-RED restart. Read-only.',
  annotations: ANN_READONLY,
  outputSchema: PaletteUpdatesResponseSchema,
  handler: handleGetPaletteUpdates,
};
