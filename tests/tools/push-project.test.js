import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handlePushProject } from '../../src/tools/push-project.js';
import { PushProjectResponseSchema } from '../../src/schemas/responses.js';
import { createNodeRedClient } from '../../src/nodered/client.js';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** `result` is what the push does: 'ok', 'ignored' or an error body. */
function setup({ ahead = 2, behind = 0, branch = 'origin/master', denied = false, merging = false, result = 'ok', files = {} } = {}) {
  const calls = [];
  const log = ['c3', 'b2', 'a1'].map((sha) => ({ sha, parents: ['0'], refs: '', author: 'me', date: '1700000000', subject: sha }));
  const status = () => ({
    files, merging, commits: { total: 3, ahead, behind },
    branches: { local: 'master', ...(branch && { remote: branch }), ...(denied && { remoteError: { remote: 'origin', code: 'git_auth_failed' } }) },
  });
  const answers = {
    'GET /projects': () => ({ projects: ['p'], active: 'p' }),
    'GET /projects/p': () => ({ files: {} }),
    'GET /projects/p/status': status,
    'GET /projects/p/remotes': () => ({ remotes: [{ name: 'origin', fetch: 'git@host:a/b.git' }] }),
    'GET /settings/user/keys': () => ({ keys: [{ name: 'k' }] }),
    'PUT /projects/p/remotes/origin': () => {
      denied = false;
      return {};
    },
    'GET /projects/p/commits': (_body, query) => ({ total: 3, commits: log.slice(0, Number(query.get('limit'))) }),
  };
  vi.stubGlobal('fetch', vi.fn(async (url, { method, body }) => {
    const { pathname, searchParams } = new URL(url);
    const key = `${method} ${pathname}`;
    calls.push(key);
    if (key === 'POST /projects/p/push') {
      if (typeof result === 'object') return new Response(JSON.stringify(result), { status: 400 });
      if (result === 'ok') ahead = 0;
      return new Response(null, { status: 204 });
    }
    const answer = answers[key]?.(body && JSON.parse(body), searchParams);
    return answer ? new Response(JSON.stringify(answer)) : new Response('Not Found', { status: 404 });
  }));
  const client = createNodeRedClient('http://nodered.test', { getAuthHeader: () => null, reauthenticate: async () => {} });
  return {
    push: async () => PushProjectResponseSchema.strict().parse((await handlePushProject(client)).structuredContent),
    tried: () => calls.includes('POST /projects/p/push'),
  };
}

describe('handlePushProject', () => {
  it('sends the local commits and lists them', async () => {
    const result = await setup({ files: { 'flows.json': { type: 'f', status: ' M' } } }).push();
    expect(result.pushed.map((c) => c.sha)).toEqual(['c3', 'b2']);
    expect(result).toMatchObject({ remoteBranch: 'origin/master', message: expect.stringContaining('2 commit(s)') });
  });

  it('does nothing when there is nothing to send', async () => {
    const { push, tried } = setup({ ahead: 0 });
    expect((await push()).pushed).toEqual([]);
    expect(tried()).toBe(false);
  });

  it('recovers the access with the saved SSH key', async () => {
    expect(await setup({ denied: true }).push()).toMatchObject({ sshKeyUsed: 'k', pushed: [{ sha: 'c3' }, { sha: 'b2' }] });
  });

  it.each([
    ['commits are missing locally', { behind: 1 }, /1 commit.*pull/],
    ['a merge is in progress', { merging: true }, /merge in progress/],
    ['the branch has no remote', { branch: null }, /choose it in the editor/],
  ])('sends nothing when %s', async (_name, options, message) => {
    const { push, tried } = setup(options);
    await expect(push()).rejects.toThrow(message);
    expect(tried()).toBe(false);
  });

  it('gives the reason when the remote rejects the push', async () => {
    await expect(setup({ result: { code: 'git_error', message: 'protected branch' } }).push())
      .rejects.toThrow(/still in the project.*protected branch/);
  });

  it('fails when the commits were not sent', async () => {
    await expect(setup({ result: 'ignored' }).push()).rejects.toThrow('2 commit(s) are still not');
  });
});
