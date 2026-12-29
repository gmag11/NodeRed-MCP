/**
 * MCP tool: update-node-module
 *
 * Updates one installed palette module. Node-RED installs the new version on
 * disk and keeps running the old one until it restarts.
 */

import { getInstalledModules, getCatalogueVersions, isExactVersion, mayBreak } from '../nodered/palette.js';
import { detectProjects } from '../nodered/projects.js';
import { openActiveProject } from '../nodered/project-git.js';
import { checkDependencies, hideCredentials } from './project-dependencies.js';
import { formatSuccess } from './response-utils.js';
import { ANN_INSTALL } from './constants.js';
import { UpdateNodeModuleResponseSchema } from '../schemas/responses.js';

async function newestVersion(client, module) {
  const { latest, warnings } = await getCatalogueVersions(client);
  const available = latest.get(module);
  if (!available) {
    throw new Error([`"${module}" is not in the catalogue. Give the version to install.`, ...warnings].join(' '));
  }
  return available.version;
}

/**
 * Dependencies of the active project that no longer match the installed
 * modules. Returns nothing when projects are not enabled or none is active.
 *
 * It never throws: the module is already updated at this point.
 */
async function checkProject(client, module) {
  const { state, reason, activeProject } = await detectProjects(client);
  if (state === 'unknown') {
    return { warning: `The project dependencies were not checked. ${reason}` };
  }
  if (state !== 'enabled' || !activeProject) return {};

  try {
    const project = await openActiveProject(client);
    const { checked } = await checkDependencies(client, project.dependencies);
    const outOfSync = checked
      // The updated module is behind the project after going back to an older version
      .filter((d) => d.state === 'outdated' || (d.module === module && d.state === 'installed-older'))
      .map((d) => ({ module: d.module, declared: hideCredentials(d.declared), installed: d.installed, state: d.state }));
    return {
      projectDependencies: {
        project: project.name,
        outOfSync,
        ...(outOfSync.length > 0 && {
          nextStep: 'The project still declares other versions of these modules. To match the installed ones, call ' +
            `update-project-dependencies with modules: ${JSON.stringify(outOfSync.map((d) => d.module))}`,
        }),
      },
    };
  } catch (err) {
    return { warning: `The project dependencies could not be checked: ${err.message}` };
  }
}

/**
 * Handler for the update-node-module MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 * @param {{ module: string, version?: string, allowBreaking?: boolean }} params
 */
export async function handleUpdateNodeModule(client, { module, version, allowBreaking = false }) {
  if (version !== undefined && !isExactVersion(version)) {
    // Node-RED accepts tags, but then stores the tag as the pending version
    throw new Error(`"${version}" is not an exact version such as 1.2.3. Omit it to use the newest one.`);
  }
  if (module === 'node-red') {
    throw new Error('Node-RED itself cannot be updated with this tool');
  }

  const { modules } = await getInstalledModules(client);
  const current = modules.get(module);
  if (!current) {
    throw new Error(`"${module}" is not installed. Use install-node to install it.`);
  }

  const { installed, pending } = current;
  const target = version ?? await newestVersion(client, module);

  if (target === pending) {
    throw new Error(`${module} ${target} is already installed. The user must restart Node-RED to load it.`);
  }
  if (target === installed) {
    throw new Error(pending
      ? `Node-RED cannot go back to ${installed} while ${pending} is waiting for a restart. The user must restart it first.`
      : `${module} already runs ${installed}`);
  }
  if (mayBreak(installed, target) && !allowBreaking) {
    throw new Error(
      `Changing ${module} from ${installed} to ${target} may break flows that use it. ` +
      'Check its release notes and, if the user agrees, call again with allowBreaking: true.',
    );
  }

  let result;
  try {
    result = await client.request('POST', '/nodes', { module, version: target });
  } catch (err) {
    throw new Error(`${module} could not be updated to ${target}. The Node-RED log has the details. ${err.message}`);
  }

  return formatSuccess({
    module,
    running: installed,
    pending: result?.pending_version ?? target,
    restartRequired: true,
    message: `${module} ${target} is installed. Node-RED keeps running ${installed} until the user restarts it.`,
    ...(await checkProject(client, module)),
  });
}

export const updateNodeModuleDefinition = {
  name: 'update-node-module',
  description:
    'Update one installed palette module to the newest version, or to the one given. The new version is loaded ' +
    'only after the user restarts Node-RED: this server cannot do it, so tell them. May take 10-30+ seconds. ' +
    'If projects are enabled, the answer lists the project dependencies left out of sync: tell the user and offer to fix them.',
  annotations: ANN_INSTALL,
  outputSchema: UpdateNodeModuleResponseSchema,
  handler: handleUpdateNodeModule,
};
