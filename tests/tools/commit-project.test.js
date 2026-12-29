import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handleCommitProject } from '../../src/tools/commit-project.js';
import { CommitProjectResponseSchema } from '../../src/schemas/responses.js';
import { createNodeRedClient } from '../../src/nodered/client.js';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SYNCED = { commits: { total: 1, ahead: 0, behind: 0 }, branches: { local: 'master', remote: 'origin/master' } };

function setup(options = {}) {
  let { files = { 'package.json': 'M ', 'flows.json': ' M' } } = options;
  const { commits = true, extra } = options;
  // Read on each request: it can change during the test
  const state = () => options.status ?? SYNCED;
  const calls = [];
  const log = [{ sha: 'aaaa', parents: [''], refs: '', author: 'me', date: '1700000000', subject: 'old' }];
  const current = () => ({ ...state(), files: Object.fromEntries(Object.entries(files).map(([f, s]) => [f, { type: 'f', status: s }])) });
  const answers = {
    'GET /projects': () => ({ projects: ['p'], active: 'p' }),
    'GET /projects/p': () => ({ files: { flow: 'flows.json' } }),
    'GET /projects/p/status?remote=true': current,
    'GET /projects/p/commits?limit=1': () => ({ total: log.length, commits: log.slice(0, 1) }),
    'POST /projects/p/commit': ({ message }) => {
      if (commits) log.unshift({ ...log[0], sha: 'bbbb', subject: message });
      files = Object.fromEntries(Object.entries(files).filter(([, s]) => s[1] !== ' '));
      return { ...current(), commits: { ...state().commits, ahead: (state().commits.ahead ?? 0) + 1 } };
    },
    // A remote without SSH, so the access cannot be recovered
    'GET /projects/p/remotes': () => ({ remotes: [{ name: 'origin', fetch: 'https://host/a.git' }] }),
    ...extra,
  };
  vi.stubGlobal('fetch', vi.fn(async (url, { method, body }) => {
    const { pathname, search } = new URL(url);
    calls.push(`${method} ${pathname}${search}`);
    const answer = answers[calls.at(-1)]?.(body && JSON.parse(body));
    return answer ? new Response(JSON.stringify(answer)) : new Response('Not Found', { status: 404 });
  }));
  const client = createNodeRedClient('http://nodered.test', { getAuthHeader: () => null, reauthenticate: async () => {} });
  return {
    commit: async (message = 'new', sshKey) => CommitProjectResponseSchema.strict().parse(
      (await handleCommitProject(client, { message, sshKey })).structuredContent,
    ),
    committed: () => calls.includes('POST /projects/p/commit'),
  };
}

describe('handleCommitProject', () => {
  it('commits the index when the remote has nothing new', async () => {
    expect(await setup().commit(' chore: x ')).toMatchObject({
      commit: { sha: 'bbbb', subject: 'chore: x' },
      files: [{ file: 'package.json', change: 'modified' }],
      notCommitted: [{ file: 'flows.json', change: 'modified' }],
      remoteBranch: 'origin/master',
      commitsToPush: 1,
    });
  });

  it('allows local commits that are not pushed', async () => {
    const status = { ...SYNCED, commits: { ahead: 2, behind: 0 } };
    expect((await setup({ status }).commit()).commitsToPush).toBe(3);
  });

  it('allows a branch without a remote and says so', async () => {
    const result = await setup({ status: { commits: { total: 1 }, branches: { local: 'master' } } }).commit();
    expect(result).toMatchObject({ remoteBranch: null, commitsToPush: null, message: expect.stringContaining('nothing to compare') });
  });

  it.each([
    ['the remote has new commits', { status: { ...SYNCED, commits: { ahead: 0, behind: 2 } } }, /2 commit.*pull/],
    ['both sides have new commits', { status: { ...SYNCED, commits: { ahead: 1, behind: 1 } } }, /pull/],
    ['access is denied, with old numbers', { status: { ...SYNCED, branches: { ...SYNCED.branches, remoteError: { remote: 'origin', code: 'git_auth_failed' } } } }, /"origin".*git_auth_failed.*in the editor/],
    ['the remote is down', { status: { ...SYNCED, branches: { ...SYNCED.branches, remoteError: { code: 'git_connection_failed' } } } }, /git_connection_failed/],
    ['the index is empty', { files: { 'flows.json': ' M' } }, /stage-project-files/],
    ['a merge is in progress', { status: { ...SYNCED, merging: true } }, /merge in progress/],
    ['there is a conflict', { files: { 'a.txt': 'M ', 'flows.json': 'UU' } }, /merge in progress/],
  ])('commits nothing when %s', async (_name, options, message) => {
    const { commit, committed } = setup(options);
    await expect(commit()).rejects.toThrow(message);
    expect(committed()).toBe(false);
  });

  it.each([['   ', 'empty'], ['--amend', 'start with']])('refuses the message %j', async (text, message) => {
    const { commit, committed } = setup();
    await expect(commit(text)).rejects.toThrow(message);
    expect(committed()).toBe(false);
  });

  it('fails when the commit does not appear', async () => {
    await expect(setup({ commits: false }).commit()).rejects.toThrow('not in the project');
  });
});

describe('access to an SSH remote', () => {
  const DENIED = { ...SYNCED, branches: { ...SYNCED.branches, remoteError: { remote: 'origin', code: 'git_auth_failed' } } };

  /** The remote opens only after Node-RED is told to use the key "good". */
  function setupSsh({ url = 'git@host:a/b.git', keys = ['good'], behind = 0 } = {}) {
    let key;
    const puts = [];
    const options = {
      get status() {
        return key === 'good' ? { ...SYNCED, commits: { ahead: 0, behind } } : DENIED;
      },
      extra: {
        'GET /projects/p/remotes': () => ({ remotes: [{ name: 'origin', fetch: url }] }),
        'GET /settings/user/keys': () => keys && { keys: keys.map((name) => ({ name })) },
        'PUT /projects/p/remotes/origin': (body) => {
          puts.push(body);
          key = body.auth.keyFile;
          return {};
        },
      },
    };
    return { ...setup(options), puts };
  }

  it('is recovered with the only saved key', async () => {
    const { commit, puts } = setupSsh();
    expect(await commit()).toMatchObject({ commit: { sha: 'bbbb' }, sshKeyUsed: 'good' });
    expect(puts).toEqual([{ auth: { keyFile: 'good', passphrase: '' } }]);
  });

  it('still refuses when the remote has new commits', async () => {
    const { commit, committed } = setupSsh({ behind: 1 });
    await expect(commit()).rejects.toThrow('pull');
    expect(committed()).toBe(false);
  });

  it('uses the given key when there are several', async () => {
    expect((await setupSsh({ keys: ['bad', 'good'] }).commit('new', 'good')).sshKeyUsed).toBe('good');
  });

  it.each([
    ['there are several keys', { keys: ['bad', 'good'] }, undefined, /bad, good.*sshKey/, 0],
    ['the given key does not exist', {}, 'other', /no SSH key "other".*good/, 0],
    ['the user has no keys', { keys: [] }, undefined, /has no SSH key/, 0],
    ['the key does not work', { keys: ['bad'] }, undefined, /"bad".*passphrase.*never sends.*Retry/, 1],
    ['the remote uses HTTPS', { url: 'https://host/a.git' }, undefined, /user and password.*never sends.*Retry/, 0],
  ])('commits nothing when %s', async (_name, options, sshKey, message, tries) => {
    const { commit, committed, puts } = setupSsh(options);
    await expect(commit('new', sshKey)).rejects.toThrow(message);
    expect(committed()).toBe(false);
    expect(puts).toHaveLength(tries);
  });
});
