import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handleGetProjectDiff } from '../../src/tools/get-project-diff.js';
import { handleGetProjectCommits } from '../../src/tools/get-project-commits.js';
import { GetProjectDiffResponseSchema, GetProjectCommitsResponseSchema } from '../../src/schemas/responses.js';
import { fakeNodeRed } from '../helpers/fake-nodered.js';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SHA = 'abcdef1234';
const P = '/projects/p%201';
const tab = { id: 't1', type: 'tab', label: 'One' };
const fn = (func, extra) => ({ id: 'n1', type: 'function', z: 't1', name: 'f', func, x: 1, y: 1, ...extra });
const flows = (...nodes) => ({ body: { content: JSON.stringify([tab, ...nodes]) } });
const gitDiff = (file, ...lines) => `diff --git a/${file} b/${file}\nindex 1..2 100644\n--- a/${file}\n+++ b/${file}\n@@ -1 +1 @@\n${lines.join('\n')}\n`;
const commit = (sha, extra) => ({ sha, parents: ['1'], refs: '', author: 'me', date: '1700000000', subject: 's', ...extra });

function setup(files, routes = {}) {
  return fakeNodeRed({
    '/projects': { body: { projects: ['p 1'], active: 'p 1' } },
    [P]: { body: { name: 'p 1', files: { flow: 'flows.json', credentials: 'secrets.json' } } },
    [`${P}/status`]: { body: { files } },
    [`${P}/commits`]: { body: { total: 1, commits: [commit(SHA)] } },
    ...routes,
  });
}

async function diff(client, params) {
  const { structuredContent } = await handleGetProjectDiff(client, params);
  // strict: a field missing in the schema would be lost for some clients
  GetProjectDiffResponseSchema.strict().parse(structuredContent);
  return structuredContent;
}

describe('handleGetProjectDiff', () => {
  it('gives an overview with the counts of each flow', async () => {
    const { client } = setup(
      { 'flows.json': { type: 'f', status: ' M' }, 'README.md': { type: 'f', status: ' M' } },
      { [`${P}/files/%3A0/flows.json`]: flows(fn('a')), [`${P}/files/_/flows.json`]: flows(fn('b')) },
    );

    const result = await diff(client);

    expect(result.files).toEqual([
      { file: 'flows.json', change: 'modified' }, { file: 'README.md', change: 'modified' },
    ]);
    expect(result.flowFile.flows).toEqual([
      { id: 't1', label: 'One', type: 'tab', added: 0, deleted: 0, changed: 1, positionOnly: 0 },
    ]);
  });

  it('returns an empty list when nothing changed', async () => {
    const { client } = setup({ 'flows.json': { type: 'f' } });
    const result = await diff(client);
    expect(result.files).toEqual([]);
    expect(result.flowFile).toBeUndefined();
  });

  it('compares the last commit with the index', async () => {
    const { client } = setup(
      { 'flows.json': { type: 'f', status: 'MM' } },
      { [`${P}/files/%40/flows.json`]: flows(fn('a')), [`${P}/files/%3A0/flows.json`]: flows(fn('b')) },
    );

    const { nodes } = await diff(client, { source: 'index', file: 'flows.json' });

    expect(nodes[0].properties).toEqual([{ property: 'func', old: 'a', new: 'b' }]);
  });

  it('compares a commit with its parent', async () => {
    const { client } = setup({}, {
      [`${P}/commits/${SHA}`]: { body: { commit: `commit ${SHA}\nAuthor: me\n\n    diff --git a/fake b/fake\n\n${gitDiff('flows.json', '-a', '+b')}` } },
      [`${P}/files/${SHA}~1/flows.json`]: flows(fn('a')),
      [`${P}/files/${SHA}/flows.json`]: flows(fn('b')),
    });

    const result = await diff(client, { source: 'commit', sha: SHA });

    expect(result.commit).toMatchObject({ sha: SHA, merge: false, date: '2023-11-14T22:13:20.000Z' });
    expect(result.files).toEqual([{ file: 'flows.json', change: 'modified' }]);
    expect(result.flowFile.summary.changed).toBe(1);
  });

  it('reports every node as added when the commit added the file', async () => {
    const { client, calls } = setup({}, {
      [`${P}/commits/${SHA}`]: { body: { commit: 'commit x\n\ndiff --git a/flows.json b/flows.json\nnew file mode 100644\n--- /dev/null\n+++ b/flows.json\n@@ -0,0 +1 @@\n+x\n' } },
      [`${P}/files/${SHA}/flows.json`]: flows(fn('b')),
    });

    const result = await diff(client, { source: 'commit', sha: SHA });

    expect(result.flowFile.summary).toEqual({ added: 2, deleted: 0, changed: 0, positionOnly: 0 });
    expect(calls.some((c) => c.includes('~1'))).toBe(false);
  });

  it('fails, without false changes, when a version cannot be read', async () => {
    const { client } = setup(
      { 'flows.json': { type: 'f', status: ' M' } },
      { [`${P}/files/%3A0/flows.json`]: { status: 500, body: 'boom' }, [`${P}/files/_/flows.json`]: flows(fn('b')) },
    );

    await expect(handleGetProjectDiff(client)).rejects.toThrow('500');
  });

  it('reads again a version with damaged characters', async () => {
    const answers = [flows(fn('\uFFFD\uFFFD')), flows(fn('ñ'))];
    const { client, calls } = setup(
      { 'flows.json': { type: 'f', status: ' M' } },
      { [`${P}/files/%3A0/flows.json`]: () => answers.shift(), [`${P}/files/_/flows.json`]: flows(fn('o')) },
    );

    const { nodes } = await diff(client, { file: 'flows.json' });

    expect(nodes[0].properties).toEqual([{ property: 'func', old: 'ñ', new: 'o' }]);
    expect(calls.filter((c) => c.includes('%3A0'))).toHaveLength(2);
  });

  describe('node list', () => {
    const many = (func) => Array.from({ length: 5 }, (_, i) => fn(func, { id: `n${i}` }));
    const open = () => setup(
      { 'flows.json': { type: 'f', status: ' M' } },
      {
        [`${P}/files/%3A0/flows.json`]: flows(...many('a'), { id: 'moved', type: 'debug', z: 't1', x: 1 }),
        [`${P}/files/_/flows.json`]: flows(...many('b'), { id: 'moved', type: 'debug', z: 't1', x: 2 }, { id: 'c', type: 'conf' }),
      },
    ).client;

    it('is paginated and leaves out moved nodes', async () => {
      const page = await diff(open(), { file: 'flows.json', offset: 4, limit: 1 });
      expect(page).toMatchObject({ totalCount: 6, hasMore: true, summary: { positionOnly: 1 } });
      expect(page.nodes.map((n) => n.id)).toEqual(['n4']);
    });

    it('can be limited to a flow', async () => {
      const { nodes } = await diff(open(), { flowId: 'global' });
      expect(nodes.map((n) => n.id)).toEqual(['c']);
      await expect(diff(open(), { flowId: 'zz' })).rejects.toThrow('t1 (One)');
    });

    it('can show one node, also a moved one', async () => {
      const { nodes } = await diff(open(), { nodeId: 'moved' });
      expect(nodes).toEqual([{ id: 'moved', type: 'debug', name: '', flowId: 't1', change: 'position', properties: [{ property: 'x', old: 1, new: 2 }] }]);
      await expect(diff(open(), { nodeId: 'zz' })).rejects.toThrow('no changes');
    });
  });

  it('returns the text diff of other files, paginated', async () => {
    const { client } = setup(
      { 'dir/a b.md': { type: 'f', status: ' M' } },
      { [`${P}/diff/tree/dir/a%20b.md`]: { body: { diff: gitDiff('dir/a b.md', '-old', '+new') } } },
    );

    const result = await diff(client, { file: 'dir/a b.md' });
    expect(result.diff).toContain('-old\n+new');
    expect(result.hasMore).toBe(false);

    const page = await diff(client, { file: 'dir/a b.md', offset: 5, limit: 1 });
    expect(page).toMatchObject({ diff: '-old', totalCount: 7, hasMore: true });
  });

  it('explains files without a diff', async () => {
    const { client } = setup(
      { 'new.txt': { type: 'f', status: '??' }, 'space.txt': { type: 'f', status: ' M' } },
      { [`${P}/diff/tree/space.txt`]: { body: { diff: '' } } },
    );

    expect(await diff(client, { file: 'new.txt' })).toMatchObject({ change: 'untracked', note: expect.any(String) });
    expect((await diff(client, { file: 'space.txt' })).note).toContain('whitespace');
    await expect(diff(client, { file: 'zz' })).rejects.toThrow('new.txt, space.txt');
  });

  it.each(['secrets.json', 'old_cred.json'])('never returns or requests the content of %s', async (file) => {
    const { client, calls } = setup({ [file]: { type: 'f', status: 'MM' } }, {
      [`${P}/commits/${SHA}`]: { body: { commit: `commit x\n\n${gitDiff(file, '-SECRET1', '+SECRET2')}` } },
    });

    for (const params of [{}, { source: 'index' }, { source: 'commit', sha: SHA }]) {
      expect((await diff(client, params)).files).toEqual([{ file, change: 'modified' }]);
      const result = await diff(client, { ...params, file });
      expect(result.note).toContain('credentials');
      expect(JSON.stringify(result)).not.toContain('SECRET');
    }
    expect(calls.some((c) => c.includes('/diff/') || c.includes('/files/'))).toBe(false);
  });

  it('reports a conflict without comparing nodes', async () => {
    const { client } = setup(
      { 'flows.json': { type: 'f', status: 'UU' } },
      { [`${P}/diff/tree/flows.json`]: { body: { diff: 'diff --cc flows.json\nindex 1,2..0\n--- a/flows.json\n+++ b/flows.json\n@@@ -1,1 -1,1 +1,5 @@@\n++<<<<<<< HEAD\n' } } },
    );

    expect((await diff(client)).files).toEqual([{ file: 'flows.json', change: 'conflict' }]);
    const result = await diff(client, { file: 'flows.json' });
    expect(result.diff).toContain('<<<<<<<');
    expect(result.note).toContain('editor');
    await expect(diff(client, { nodeId: 'n1' })).rejects.toThrow('conflict');
  });

  it('checks the parameters and the project', async () => {
    const { client, routes } = setup({});
    await expect(handleGetProjectDiff(client, { source: 'commit' })).rejects.toThrow('get-project-commits');
    await expect(handleGetProjectDiff(client, { sha: SHA })).rejects.toThrow('only valid');

    routes['/projects'] = { body: { projects: [] } };
    await expect(handleGetProjectDiff(client)).rejects.toThrow('No project is active');
    routes['/projects'] = { status: 403, body: 'x' };
    await expect(handleGetProjectDiff(client)).rejects.toThrow('projects.read');
  });
});

describe('handleGetProjectCommits', () => {
  const list = async (commits, params) => {
    const { client } = setup({}, { [`${P}/commits`]: { body: { total: 9, commits } } });
    const { structuredContent } = await handleGetProjectCommits(client, params);
    return GetProjectCommitsResponseSchema.strict().parse(structuredContent);
  };

  it('uses the extra commit as the start of the next page', async () => {
    const result = await list([commit('a1'), commit('b2', { parents: ['1', '2'] }), commit('c3')], { limit: 2 });

    expect(result.commits.map((c) => [c.sha, c.merge])).toEqual([['a1', false], ['b2', true]]);
    expect(result).toMatchObject({ total: 9, nextBefore: 'c3' });
  });

  it('has no next page at the end or without commits', async () => {
    expect((await list([commit('a1')])).nextBefore).toBeNull();
    expect(await list([])).toMatchObject({ commits: [], nextBefore: null });
  });
});
