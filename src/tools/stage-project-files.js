/**
 * MCP tool: stage-project-files
 *
 * Adds changed files of the active project to the git index, which is what the
 * next commit includes. It has nothing to do with the staged flow edits of
 * this server. It is a project tool: offered only when projects are enabled.
 */

import { openActiveProject } from '../nodered/project-git.js';
import { requireNothingMissing } from './project-remote.js';
import { formatSuccess } from './response-utils.js';
import { ANN_MUTATION } from './constants.js';
import { StageProjectFilesResponseSchema } from '../schemas/responses.js';

/**
 * Handler for the stage-project-files MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 * @param {import('../staging-store.js').StagingStore} staging
 * @param {{ files: string[], sshKey?: string }} params
 */
export async function handleStageProjectFiles(client, staging, { files, sshKey }) {
  const project = await openActiveProject(client);
  const before = await project.checkRemote(sshKey);
  const { workingTree, index, sshKeyUsed } = before;

  // git also accepts folders and patterns, so check every name first
  const isIn = (list, file) => list.some((f) => f.file === file);
  const unknown = files.filter((file) => !isIn(workingTree, file) && !isIn(index, file));
  if (unknown.length > 0) {
    const names = workingTree.map((f) => f.file).join(', ') || 'none';
    throw new Error(`No changes in: ${unknown.join(', ')}. Nothing was staged. Changed files: ${names}`);
  }
  // For git, adding a file with a conflict means that it is solved
  const conflicts = workingTree.filter((f) => f.change === 'conflict' && files.includes(f.file));
  if (conflicts.length > 0) {
    throw new Error(
      `Unresolved merge conflict in: ${conflicts.map((f) => f.file).join(', ')}. ` +
      'Resolve it in the editor. Nothing was staged.',
    );
  }

  requireNothingMissing(before, 'Nothing was staged.');

  const toStage = [...new Set(files)].filter((file) => isIn(workingTree, file));
  const after = toStage.length > 0 ? await project.stage(toStage) : { workingTree, index };

  const warnings = [];
  if (files.includes(project.flowFile) && staging.hasPendingChanges()) {
    warnings.push('This server has flow edits that are not deployed: they are not in the flow file. Call deploy and stage it again to include them.');
  }
  if (files.includes(project.credentialsFile) && project.credentialsEncrypted === false) {
    warnings.push('This project does not encrypt its credentials: the commit would contain them in plain text.');
  }

  return formatSuccess({
    project: project.name,
    staged: toStage,
    toCommit: after.index,
    notStaged: after.workingTree,
    ...(sshKeyUsed && { sshKeyUsed }),
    warnings,
  });
}

export const stageProjectFilesDefinition = {
  name: 'stage-project-files',
  description:
    'Add changed files of the active Node-RED project to the git index, to include them in the next commit. ' +
    'It asks the remote first and refuses if commits are missing locally or the remote cannot be checked. ' +
    'It does not commit. See the changed files with get-project-diff. Not related to the staged flow edits of ' +
    'this server, which need deploy first.',
  annotations: ANN_MUTATION,
  outputSchema: StageProjectFilesResponseSchema,
  handler: handleStageProjectFiles,
};
