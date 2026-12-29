/**
 * MCP tool: get-project-diff
 *
 * Shows the changes of the active project, as the editor does: files not in
 * the git index, files to be committed, or one commit. The flow file is
 * compared node by node. It is a project tool: offered only when projects are
 * enabled.
 */

import { openActiveProject, parseGitDiff } from '../nodered/project-git.js';
import { diffFlows, describeEntry } from './flow-diff.js';
import { paginate } from './flow-utils.js';
import { formatSuccess } from './response-utils.js';
import { ANN_READONLY } from './constants.js';
import { GetProjectDiffResponseSchema } from '../schemas/responses.js';

const DEFAULT_NODES = 50;
const DEFAULT_LINES = 300;

/** Revisions compared for each source. */
function revisionsOf(source, sha) {
  if (source === 'commit') return { before: `${sha}~1`, after: sha };
  if (source === 'index') return { before: '@', after: ':0' };
  return { before: ':0', after: '_' };
}

function isCredentials(project, { file, oldFile }) {
  return [file, oldFile].some((f) => f && (f === project.credentialsFile || f.endsWith('_cred.json')));
}

function parseNodes(content, revision, file) {
  let nodes;
  try {
    nodes = JSON.parse(content || '[]');
  } catch {
    nodes = null;
  }
  if (!Array.isArray(nodes)) {
    throw new Error(`${file} is not a valid flow file in revision "${revision}"`);
  }
  return nodes;
}

/**
 * Read both versions of the flow file and compare them. A version is taken as
 * empty only when git says that the file was added or deleted.
 */
async function compareFlowFile(project, changed, { before, after }) {
  const read = async (revision, file) =>
    parseNodes(await project.fileAt(revision, file), revision, file);
  const isNew = changed.change === 'added' || changed.change === 'untracked';

  const [oldNodes, newNodes] = await Promise.all([
    isNew ? [] : read(before, changed.oldFile ?? changed.file),
    changed.change === 'deleted' ? [] : read(after, changed.file),
  ]);
  return diffFlows(oldNodes, newNodes);
}

function flowDetail(comparison, { flowId, nodeId, offset, limit = DEFAULT_NODES }) {
  const { summary, flows, entries } = comparison;

  if (nodeId) {
    const entry = entries.find((e) => e.node.id === nodeId);
    if (!entry) throw new Error(`Node "${nodeId}" has no changes here`);
    return { nodes: [describeEntry(entry, true)] };
  }
  if (flowId && !flows.some((f) => f.id === flowId)) {
    const ids = flows.map((f) => `${f.id} (${f.label})`).join(', ') || 'none';
    throw new Error(`Flow "${flowId}" has no changes here. Flows with changes: ${ids}`);
  }

  const listed = entries.filter((e) => e.change !== 'position' && (!flowId || e.flowId === flowId));
  const { items, ...page } = paginate(listed, offset, limit);
  return { summary, flows, nodes: items.map((e) => describeEntry(e)), ...page };
}

/**
 * Handler for the get-project-diff MCP tool.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 * @param {object} [params] - Validated input parameters
 */
export async function handleGetProjectDiff(client, params = {}) {
  const { source = 'working-tree', sha, file, flowId, nodeId, offset = 0, limit } = params;

  if (source === 'commit' && !sha) {
    throw new Error('sha is required when source is "commit". Use get-project-commits to find it.');
  }
  if (source !== 'commit' && sha) {
    throw new Error('sha is only valid when source is "commit"');
  }

  const project = await openActiveProject(client);
  const result = { project: project.name, source };

  // In a commit the diff text of every file comes in one answer
  let changedFiles;
  if (source === 'commit') {
    const [{ commits }, text] = await Promise.all([
      project.commits({ limit: 1, before: sha }),
      project.commitDiff(sha),
    ]);
    result.commit = commits[0];
    changedFiles = parseGitDiff(text);
  } else {
    changedFiles = await project.changedFiles(source);
  }

  const revisions = revisionsOf(source, sha);
  const isComparable = (changed) => changed.file === project.flowFile && changed.change !== 'conflict';
  const shapeFile = ({ file: name, oldFile, change }) => ({ file: name, ...(oldFile && { oldFile }), change });

  if (!file && !flowId && !nodeId) {
    const flowFile = changedFiles.find(isComparable);
    result.files = changedFiles.map(shapeFile);
    if (flowFile) {
      const { summary, flows } = await compareFlowFile(project, flowFile, revisions);
      result.flowFile = { file: flowFile.file, summary, flows };
    }
    return formatSuccess(result);
  }

  // flowId and nodeId only make sense in the flow file
  const wanted = file ?? project.flowFile;
  const changed = changedFiles.find((f) => f.file === wanted);
  if (!changed) {
    const names = changedFiles.map((f) => f.file).join(', ') || 'none';
    throw new Error(`"${wanted}" has no changes in this source. Changed files: ${names}`);
  }
  Object.assign(result, shapeFile(changed));

  if (isCredentials(project, changed)) {
    result.note = 'The content of the credentials file is not shown';
    return formatSuccess(result);
  }
  if (isComparable(changed)) {
    const comparison = await compareFlowFile(project, changed, revisions);
    return formatSuccess({ ...result, ...flowDetail(comparison, { flowId, nodeId, offset, limit }) });
  }
  if (flowId || nodeId) {
    throw new Error(changed.change === 'conflict'
      ? 'The flow file has a merge conflict, so its nodes cannot be compared. Resolve it in the editor.'
      : 'flowId and nodeId can only be used with the flow file');
  }
  if (changed.change === 'untracked') {
    result.note = 'New file that git does not track yet, so there is no diff';
    return formatSuccess(result);
  }

  const [section] = source === 'commit'
    ? [changed]
    : parseGitDiff(await project.textDiff(source, changed.file));
  if (section?.binary) {
    result.note = 'Binary file';
    return formatSuccess(result);
  }
  if (!section) {
    result.note = 'Only whitespace or file attributes changed';
    return formatSuccess(result);
  }
  if (changed.change === 'conflict') {
    result.note = 'Unresolved merge conflict. Resolve it in the editor.';
  }

  const { items, ...page } = paginate(section.text.trimEnd().split('\n'), offset, limit ?? DEFAULT_LINES);
  return formatSuccess({ ...result, diff: items.join('\n'), ...page });
}

export const getProjectDiffDefinition = {
  name: 'get-project-diff',
  description:
    'Show what changed in the active Node-RED project: files not yet in the git index (default), changes ' +
    'to be committed, or one commit. Without file it returns the changed files and the counts per flow; ' +
    'with the flow file it compares node by node. Edits staged in this server appear only after deploy. Read-only.',
  annotations: ANN_READONLY,
  outputSchema: GetProjectDiffResponseSchema,
  handler: handleGetProjectDiff,
};
