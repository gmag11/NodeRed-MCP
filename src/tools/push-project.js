/**
 * MCP tool: push-project
 *
 * Sends the local commits of the active project to the remote branch that it
 * follows. It is a project tool: offered only when projects are enabled.
 */

import { openActiveProject } from '../nodered/project-git.js';
import { requireNoMerge, requireNothingMissing } from './project-remote.js';
import { formatSuccess } from './response-utils.js';
import { ANN_INSTALL } from './constants.js';
import { PushProjectResponseSchema } from '../schemas/responses.js';

const NOT_PUSHED = 'Nothing was pushed.';

/**
 * Handler for the push-project MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 * @param {{ sshKey?: string }} [params]
 */
export async function handlePushProject(client, { sshKey } = {}) {
  const project = await openActiveProject(client);
  const before = await project.checkRemote(sshKey);

  requireNoMerge(before, NOT_PUSHED);
  requireNothingMissing(before, NOT_PUSHED);
  const { remoteBranch, ahead, sshKeyUsed } = before;
  if (!remoteBranch) {
    throw new Error(`This branch does not follow a remote one. The user must choose it in the editor. ${NOT_PUSHED}`);
  }

  const answer = (pushed, message) => formatSuccess({
    project: project.name, remoteBranch, pushed, ...(sshKeyUsed && { sshKeyUsed }), message,
  });
  if (ahead === 0) return answer([], `${remoteBranch} already has every local commit.`);

  const { commits } = await project.commits({ limit: ahead });
  try {
    await project.push();
  } catch (err) {
    throw new Error(`The push to ${remoteBranch} failed. The commits are still in the project. ${err.message}`);
  }

  const { ahead: left } = await project.changes();
  if (left > 0) {
    throw new Error(`Node-RED accepted the push, but ${left} commit(s) are still not in ${remoteBranch}`);
  }
  return answer(commits, `${commits.length} commit(s) sent to ${remoteBranch}.`);
}

export const pushProjectDefinition = {
  name: 'push-project',
  description:
    'Send the local commits of the active Node-RED project to its remote branch. It sends every commit that is ' +
    'not in the remote, reaches other people and cannot be undone: show them to the user first (get-project-commits). ' +
    'It refuses if commits are missing locally or the remote cannot be checked. It never forces the push.',
  annotations: ANN_INSTALL,
  outputSchema: PushProjectResponseSchema,
  handler: handlePushProject,
};
