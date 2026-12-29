import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handleStageProjectFiles } from '../../src/tools/stage-project-files.js';
import { StageProjectFilesResponseSchema } from '../../src/schemas/responses.js';
import { createNodeRedClient } from '../../src/nodered/client.js';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** `status` is the porcelain code of each file; staging moves it to the index. */
function setup(status, { encrypted = true, pending = false, denied = false, remote = {} } = {}) {
  const posts = [];
  const files = () => ({ ...remote, files: {
    'dir/': { type: 'd', status: '??' },
    ...Object.fromEntries(Object.entries(status).map(([name, code]) => [name, { type: 'f', status: code }])),
  } });
  const answers = {
    'GET /projects': () => ({ projects: ['p 1'], active: 'p 1' }),
    'GET /projects/p%201': () => ({
      files: { flow: 'flows.json', credentials: 'flows_cred.json' }, settings: { credentialsEncrypted: encrypted },
    }),
    'GET /projects/p%201/status?remote=true': files,
    'GET /projects/p%201/remotes': () => ({ remotes: [{ name: 'origin', fetch: 'https://host/a.git' }] }),
    'POST /projects/p%201/stage': (body) => {
      posts.push(body);
      for (const name of body.files) status[name] = { '??': 'A ', ' D': 'D ' }[status[name]] ?? 'M ';
      return files();
    },
  };
  vi.stubGlobal('fetch', vi.fn(async (url, { method, body }) => {
    if (denied && method === 'POST') return new Response('Unauthorized', { status: 401 });
    const answer = answers[`${method} ${url.replace('http://nodered.test', '')}`]?.(body && JSON.parse(body));
    return answer ? new Response(JSON.stringify(answer)) : new Response('Not Found', { status: 404 });
  }));
  const client = createNodeRedClient('http://nodered.test', { getAuthHeader: () => null, reauthenticate: async () => {} });
  const stage = async (...names) => StageProjectFilesResponseSchema.strict().parse(
    (await handleStageProjectFiles(client, { hasPendingChanges: () => pending }, { files: names })).structuredContent,
  );
  return { stage, posts };
}

describe('handleStageProjectFiles', () => {
  it('stages one file and leaves the others', async () => {
    const { stage, posts } = setup({ 'package.json': ' M', 'flows.json': ' M' });

    expect(await stage('package.json')).toEqual({
      project: 'p 1',
      staged: ['package.json'],
      toCommit: [{ file: 'package.json', change: 'modified' }],
      notStaged: [{ file: 'flows.json', change: 'modified' }],
      warnings: [],
    });
    expect(posts).toEqual([{ files: ['package.json'] }]);
  });

  it('stages new and deleted files, without repeating names', async () => {
    const { stage, posts } = setup({ 'dir/new.txt': '??', 'old.txt': ' D' });
    const { toCommit } = await stage('dir/new.txt', 'old.txt', 'old.txt');
    expect(toCommit).toEqual([{ file: 'dir/new.txt', change: 'added' }, { file: 'old.txt', change: 'deleted' }]);
    expect(posts).toEqual([{ files: ['dir/new.txt', 'old.txt'] }]);
  });

  it('does nothing when the file is already in the index', async () => {
    const { stage, posts } = setup({ 'package.json': 'M ' });
    expect(await stage('package.json')).toMatchObject({ staged: [], toCommit: [{ file: 'package.json' }] });
    expect(posts).toEqual([]);
  });

  it('stages again a file changed after staging it', async () => {
    const { stage } = setup({ 'package.json': 'MM' });
    expect(await stage('package.json')).toMatchObject({ staged: ['package.json'], notStaged: [] });
  });

  it.each([['same.txt'], ['*'], ['.'], ['dir/'], ['dir'], ['--all']])('refuses %s and stages nothing', async (name) => {
    const { stage, posts } = setup({ 'package.json': ' M', 'dir/new.txt': '??' });
    await expect(stage('package.json', name)).rejects.toThrow('Changed files: package.json, dir/new.txt');
    expect(posts).toEqual([]);
  });

  it('refuses a file with a conflict', async () => {
    const { stage, posts } = setup({ 'flows.json': 'UU' });
    await expect(stage('flows.json')).rejects.toThrow('editor');
    expect(posts).toEqual([]);
  });

  it('warns about edits not deployed only with the flow file', async () => {
    const files = () => ({ 'flows.json': ' M', 'package.json': ' M' });
    expect((await setup(files(), { pending: true }).stage('flows.json')).warnings).toEqual([expect.stringContaining('deploy')]);
    expect((await setup(files(), { pending: true }).stage('package.json')).warnings).toEqual([]);
  });

  it('warns about credentials in plain text', async () => {
    expect((await setup({ 'flows_cred.json': ' M' }, { encrypted: false }).stage('flows_cred.json')).warnings)
      .toEqual([expect.stringContaining('plain text')]);
    expect((await setup({ 'flows_cred.json': ' M' }).stage('flows_cred.json')).warnings).toEqual([]);
  });

  it.each([
    ['has new commits', { commits: { ahead: 0, behind: 2 }, branches: { remote: 'origin/master' } }, /2 commit.*pull.*Nothing was staged/],
    ['cannot be checked', { commits: { ahead: 0, behind: 0 }, branches: { remote: 'origin/master', remoteError: { remote: 'origin', code: 'git_auth_failed' } } }, /could not be checked.*Nothing was staged/],
  ])('stages nothing when the remote %s', async (_name, remote, message) => {
    const { stage, posts } = setup({ 'package.json': ' M' }, { remote });
    await expect(stage('package.json')).rejects.toThrow(message);
    expect(posts).toEqual([]);
  });

  it('names projects.write when it is missing', async () => {
    await expect(setup({ 'package.json': ' M' }, { denied: true }).stage('package.json')).rejects.toThrow('projects.write');
  });
});
