/**
 * MCP tool: update-project-dependencies
 *
 * Writes the installed version in the outdated dependencies of the active
 * project. It does not install anything. It is a project tool: offered only
 * when projects are enabled.
 */

import { openActiveProject } from '../nodered/project-git.js';
import { checkDependencies, withVersion } from './project-dependencies.js';
import { requireNoMerge, requireNothingMissing } from './project-remote.js';
import { formatSuccess } from './response-utils.js';
import { ANN_MUTATION } from './constants.js';
import { UpdateProjectDependenciesResponseSchema } from '../schemas/responses.js';

/** Going back to an older version must be asked for, by naming the module. */
const UPDATABLE = ['outdated', 'installed-older'];

async function dependenciesOnDisk(project) {
  const content = await project.fileAt('_', project.packageFile);
  try {
    return JSON.parse(content).dependencies ?? {};
  } catch {
    throw new Error(`${project.packageFile} is not valid JSON`);
  }
}

const sameList = (a, b) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

/**
 * Handler for the update-project-dependencies MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 * @param {{ modules?: string[], sshKey?: string }} [params]
 */
export async function handleUpdateProjectDependencies(client, { modules, sshKey } = {}) {
  const project = await openActiveProject(client);
  const { checked } = await checkDependencies(client, project.dependencies);

  for (const module of modules ?? []) {
    const found = checked.find((d) => d.module === module);
    if (!UPDATABLE.includes(found?.state)) {
      throw new Error(`"${module}" cannot be updated: ${found ? `its state is "${found.state}"` : 'it is not a dependency of the project'}. Nothing was changed.`);
    }
  }

  const updated = checked
    .filter((d) => (modules ? modules.includes(d.module) : d.state === 'outdated'))
    .map(({ module, declared, installed }) => ({ module, from: declared, to: withVersion(declared, installed) }));
  if (updated.length === 0) {
    return formatSuccess({
      project: project.name, updated, committed: false, message: 'No outdated dependencies. Nothing was changed.',
    });
  }

  // With the "auto" git workflow, saving also commits
  if (await project.commitsByItself()) {
    const state = await project.checkRemote(sshKey);
    requireNoMerge(state, 'Nothing was changed.');
    requireNothingMissing(state, 'Nothing was changed.');
  }

  // The list is current: Node-RED reads package.json again when the project is requested
  const list = { ...project.dependencies };
  for (const { module, to } of updated) list[module] = to;
  await project.saveDependencies(list);

  // Node-RED answers 200 even if it could not write the file
  if (!sameList(await dependenciesOnDisk(project), list)) {
    throw new Error(`Node-RED accepted the change but did not write it to ${project.packageFile}. Check the file permissions.`);
  }

  const pending = await Promise.all(['working-tree', 'index'].map((source) => project.changedFiles(source)));
  const committed = !pending.flat().some((f) => f.file === project.packageFile);
  return formatSuccess({
    project: project.name,
    updated,
    committed,
    message: committed
      ? `${project.packageFile} was updated and Node-RED committed it.`
      : `${project.packageFile} was updated. The change is not committed.`,
  });
}

export const updateProjectDependenciesDefinition = {
  name: 'update-project-dependencies',
  description:
    'Write the installed version in the outdated dependencies of the active Node-RED project. Changes only ' +
    'version numbers in its package.json, immediately (no deploy needed): it does not install modules, and ' +
    'does not add or remove dependencies. A module installed in an older version than declared is changed only ' +
    'if it is named in modules. Check them first with get-project-dependencies.',
  annotations: ANN_MUTATION,
  outputSchema: UpdateProjectDependenciesResponseSchema,
  handler: handleUpdateProjectDependencies,
};
