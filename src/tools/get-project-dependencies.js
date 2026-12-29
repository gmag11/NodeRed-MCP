/**
 * MCP tool: get-project-dependencies
 *
 * Compares the dependencies that the active project declares with the modules
 * installed in Node-RED. It is a project tool: offered only when projects are
 * enabled.
 */

import { openActiveProject } from '../nodered/project-git.js';
import { checkDependencies, hideCredentials } from './project-dependencies.js';
import { formatSuccess } from './response-utils.js';
import { ANN_READONLY } from './constants.js';
import { GetProjectDependenciesResponseSchema } from '../schemas/responses.js';

/**
 * Handler for the get-project-dependencies MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 */
export async function handleGetProjectDependencies(client) {
  const project = await openActiveProject(client);
  const [{ checked, installed, moduleOfType }, { flows }] = await Promise.all([
    checkDependencies(client, project.dependencies),
    client.request('GET', '/flows'),
  ]);

  const used = new Set(flows.map((node) => moduleOfType.get(node.type)).filter(Boolean));
  const unlisted = [...used]
    .filter((module) => !Object.hasOwn(project.dependencies, module))
    .sort()
    .map((module) => ({ module, installed: installed.get(module).version }));

  return formatSuccess({
    project: project.name,
    dependencies: checked.map((d) => ({ ...d, declared: hideCredentials(d.declared) })),
    unlisted,
    outdatedCount: checked.filter((d) => d.state === 'outdated').length,
  });
}

export const getProjectDependenciesDefinition = {
  name: 'get-project-dependencies',
  description:
    'Compare the dependencies declared in the active Node-RED project with the installed modules. States: ok, ' +
    'outdated (the declared version is older: fix it with update-project-dependencies), installed-older, ' +
    'not-installed, not-comparable. Also lists modules in use that the project does not declare. Read-only.',
  annotations: ANN_READONLY,
  outputSchema: GetProjectDependenciesResponseSchema,
  handler: handleGetProjectDependencies,
};
