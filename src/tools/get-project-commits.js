/**
 * MCP tool: get-project-commits
 *
 * Lists the commits of the active project, newest first. It is a project tool:
 * offered only when projects are enabled.
 */

import { openActiveProject } from '../nodered/project-git.js';
import { formatSuccess } from './response-utils.js';
import { ANN_READONLY } from './constants.js';
import { GetProjectCommitsResponseSchema } from '../schemas/responses.js';

/**
 * Handler for the get-project-commits MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 * @param {{ limit?: number, before?: string }} [params]
 */
export async function handleGetProjectCommits(client, { limit = 20, before } = {}) {
  const project = await openActiveProject(client);
  // git includes the commit given in `before`, so ask for one more to know
  // where the next page starts
  const { commits, total } = await project.commits({ limit: limit + 1, before });

  return formatSuccess({
    project: project.name,
    commits: commits.slice(0, limit),
    total,
    nextBefore: commits[limit]?.sha ?? null,
  });
}

export const getProjectCommitsDefinition = {
  name: 'get-project-commits',
  description:
    'List the git commits of the active Node-RED project, newest first: sha, subject, author, date. ' +
    'Use the sha with get-project-diff to see what a commit changed. Read-only.',
  annotations: ANN_READONLY,
  outputSchema: GetProjectCommitsResponseSchema,
  handler: handleGetProjectCommits,
};
