/**
 * MCP tool: get-projects
 *
 * Lists the Node-RED projects, the active one and the git workflow mode.
 * It queries Node-RED on every call, because the active project can be changed
 * from the editor. It is a project tool: offered only when projects are enabled.
 */

import { detectProjects } from '../nodered/projects.js';
import { formatSuccess, formatError } from './response-utils.js';
import { ANN_READONLY } from './constants.js';
import { GetProjectsResponseSchema } from '../schemas/responses.js';

/**
 * Handler for the get-projects MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 */
export async function handleGetProjects(client) {
  let response;
  let settings;
  try {
    [response, settings] = await Promise.all([
      client.request('GET', '/projects'),
      detectProjects(client),
    ]);
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      return formatError(
        `GET /projects was rejected (${err.status}): the Node-RED user needs the projects.read permission`,
      );
    }
    throw err;
  }

  if (!Array.isArray(response?.projects)) {
    return formatError('GET /projects did not return a list of projects');
  }

  return formatSuccess({
    projects: response.projects,
    activeProject: response.active ?? null,
    workflowMode: settings.workflowMode,
  });
}

export const getProjectsDefinition = {
  name: 'get-projects',
  description:
    'List the Node-RED projects, the active project and the git workflow mode (manual or auto). Read-only.',
  annotations: ANN_READONLY,
  outputSchema: GetProjectsResponseSchema,
  handler: handleGetProjects,
};
