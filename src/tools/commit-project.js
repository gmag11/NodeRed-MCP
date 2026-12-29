/**
 * MCP tool: commit-project
 *
 * Commits the files in the git index of the active project, after checking
 * that the remote has no commits missing locally. It is a project tool:
 * offered only when projects are enabled.
 */

import { openActiveProject } from '../nodered/project-git.js';
import { requireNoMerge, requireNothingMissing } from './project-remote.js';
import { formatSuccess } from './response-utils.js';
import { ANN_MUTATION } from './constants.js';
import { CommitProjectResponseSchema } from '../schemas/responses.js';

const NOT_COMMITTED = 'Nothing was committed.';

/**
 * Handler for the commit-project MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 * @param {{ message: string, sshKey?: string }} params
 */
export async function handleCommitProject(client, { message, sshKey }) {
  const text = message.trim();
  if (!text) throw new Error('The commit message is empty');
  // Node-RED takes it as an option of git and rejects it
  if (text.startsWith('-')) throw new Error('The commit message cannot start with "-"');

  const project = await openActiveProject(client);
  const before = await project.checkRemote(sshKey);

  requireNoMerge(before, NOT_COMMITTED);
  if (before.index.length === 0) {
    throw new Error('No files in the git index. Add them first with stage-project-files.');
  }
  requireNothingMissing(before, NOT_COMMITTED);

  const newest = async () => (await project.commits({ limit: 1 })).commits[0];
  const previous = await newest();
  const after = await project.commit(text);
  const commit = await newest();
  if (!commit || commit.sha === previous?.sha) {
    throw new Error('Node-RED accepted the commit, but it is not in the project');
  }

  const compared = Boolean(before.remoteBranch);
  return formatSuccess({
    project: project.name,
    commit,
    files: before.index,
    notCommitted: [...after.index, ...after.workingTree],
    remoteBranch: before.remoteBranch,
    commitsToPush: compared ? after.ahead : null,
    ...(before.sshKeyUsed && { sshKeyUsed: before.sshKeyUsed }),
    message: compared
      ? `Committed. ${before.remoteBranch} had no commits missing locally. ${after.ahead} commit(s) to push.`
      : 'Committed. This branch does not follow a remote one, so there was nothing to compare.',
  });
}

export const commitProjectDefinition = {
  name: 'commit-project',
  description:
    'Commit the files in the git index of the active Node-RED project. It asks the remote first and refuses if ' +
    'commits are missing locally or the remote cannot be checked. It commits everything in the index: review it ' +
    'with get-project-diff (source "index") and add files with stage-project-files. It does not push: use push-project.',
  annotations: ANN_MUTATION,
  outputSchema: CommitProjectResponseSchema,
  handler: handleCommitProject,
};
