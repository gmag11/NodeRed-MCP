import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handleGetProjectDependencies } from '../../src/tools/get-project-dependencies.js';
import { handleUpdateProjectDependencies } from '../../src/tools/update-project-dependencies.js';
import {
  GetProjectDependenciesResponseSchema, UpdateProjectDependenciesResponseSchema,
} from '../../src/schemas/responses.js';
import { createNodeRedClient } from '../../src/nodered/client.js';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const module = (name, version, extra) => ({ module: name, version, types: [`${name}-type`], ...extra });

/** A small Node-RED with one project, which saves what it receives. */
function setup({ declared, installed, flows = [], writes = true, status = ' M', mode = { instance: 'manual' }, remote = {}, routes = {} }) {
  const state = { memory: declared, disk: declared, puts: [] };
  const answers = {
    'GET /projects': () => ({ projects: ['p'], active: 'p' }),
    'GET /projects/p': () => ({ files: { flow: 'flows.json', package: 'package.json' }, dependencies: state.memory }),
    'PUT /projects/p': (body) => {
      state.puts.push(body);
      state.memory = body.dependencies;
      if (writes) state.disk = body.dependencies;
      return {};
    },
    'GET /projects/p/files/_/package.json': () => ({ content: JSON.stringify({ name: 'p', dependencies: state.disk }) }),
    'GET /settings/user': () => (mode.user ? { git: { workflow: { mode: mode.user } } } : {}),
    'GET /settings': () => ({ editorTheme: { projects: { workflow: { mode: mode.instance } } } }),
    'GET /projects/p/status': () => ({ ...remote, files: { 'package.json': { type: 'f', ...(status && { status }) } } }),
    'GET /nodes': () => [module('node-red', '5.0.12', { types: ['inject'] }), ...installed],
    'GET /plugins': () => [],
    'GET /flows': () => ({ flows }),
    ...routes,
  };
  vi.stubGlobal('fetch', vi.fn(async (url, { method, body }) => {
    const answer = answers[`${method} ${new URL(url).pathname}`]?.(body && JSON.parse(body));
    return answer === undefined || typeof answer === 'number'
      ? new Response('Not Found', { status: answer ?? 404 })
      : new Response(JSON.stringify(answer));
  }));
  return {
    state,
    client: createNodeRedClient('http://nodered.test', { getAuthHeader: () => null, reauthenticate: async () => {} }),
  };
}

const list = async (options) => GetProjectDependenciesResponseSchema.strict().parse(
  (await handleGetProjectDependencies(setup(options).client)).structuredContent,
);

describe('handleGetProjectDependencies', () => {
  it.each([
    ['5.5.3', '5.5.4', 'outdated'],
    ['5.5.4', '5.5.4', 'ok'],
    ['5.5.4', '5.5.3', 'installed-older'],
    ['~1.2.0', '1.2.5', 'ok'],
    ['~1.2.0', '1.3.0', 'outdated'],
    ['^1.2.0', '1.9.0', 'ok'],
    ['^1.2.0', '2.0.0', 'outdated'],
    ['^0.2.0', '0.3.0', 'outdated'],
    ['^1.2.0', '1.1.0', 'installed-older'],
    ['*', '1.0.0', 'not-comparable'],
    ['>=1.0.0 <2.0.0', '1.0.0', 'not-comparable'],
    ['latest', '1.0.0', 'not-comparable'],
  ])('declared %s with %s installed is %s', async (declared, version, state) => {
    const result = await list({ declared: { a: declared }, installed: [module('a', version)] });
    expect(result.dependencies).toEqual([{ module: 'a', declared, installed: version, state }]);
    expect(result.outdatedCount).toBe(state === 'outdated' ? 1 : 0);
  });

  it('reports modules not installed and modules used but not declared', async () => {
    const result = await list({
      declared: { gone: '1.0.0' },
      installed: [module('used', '2.0.0'), module('idle', '3.0.0')],
      flows: [{ type: 'used-type' }, { type: 'used-type' }, { type: 'inject' }, { type: 'tab' }],
    });

    expect(result.dependencies).toEqual([{ module: 'gone', declared: '1.0.0', installed: null, state: 'not-installed' }]);
    expect(result.unlisted).toEqual([{ module: 'used', installed: '2.0.0' }]);
  });

  it('compares the version that waits for a restart', async () => {
    const { dependencies } = await list({
      declared: { a: '1.0.0' }, installed: [module('a', '1.0.0', { pending_version: '1.1.0' })],
    });
    expect(dependencies[0]).toMatchObject({ installed: '1.1.0', state: 'outdated', pendingRestart: true });
  });

  it('hides the credentials of a URL', async () => {
    const { dependencies } = await list({
      declared: { a: 'git+https://user:SECRET@host/a.git#v1' }, installed: [module('a', '1.0.0')],
    });
    expect(dependencies[0]).toMatchObject({ declared: 'git+https://host/a.git#v1', state: 'not-comparable' });
  });
});

describe('handleUpdateProjectDependencies', () => {
  const base = {
    declared: { b: '~1.0.0', a: '1.0.0', url: 'git+https://user:SECRET@host/x.git', older: '9.0.0', same: '1.0.0' },
    installed: [module('a', '1.1.0'), module('b', '2.0.1'), module('older', '8.0.0'), module('same', '1.0.0'), module('url', '1.0.0')],
  };
  const update = async (client, params) => UpdateProjectDependenciesResponseSchema.strict().parse(
    (await handleUpdateProjectDependencies(client, params)).structuredContent,
  );

  it('updates every outdated one and keeps the rest and the order', async () => {
    const { client, state } = setup(base);

    const result = await update(client);

    expect(result.updated).toEqual([{ module: 'b', from: '~1.0.0', to: '~2.0.1' }, { module: 'a', from: '1.0.0', to: '1.1.0' }]);
    expect(result.committed).toBe(false);
    expect(Object.entries(state.puts[0].dependencies)).toEqual(Object.entries({ ...base.declared, b: '~2.0.1', a: '1.1.0' }));
    expect(Object.keys(state.puts[0])).toEqual(['dependencies']);
    expect(JSON.stringify(result)).not.toContain('SECRET');
  });

  it('updates only the given modules', async () => {
    const { client, state } = setup(base);
    expect((await update(client, { modules: ['a'] })).updated.map((u) => u.module)).toEqual(['a']);
    expect(state.disk.b).toBe('~1.0.0');
  });

  it('goes back to an older version only when the module is named', async () => {
    const { client } = setup(base);
    expect((await update(client)).updated.map((u) => u.module)).not.toContain('older');
    expect((await update(client, { modules: ['older'] })).updated).toEqual([{ module: 'older', from: '9.0.0', to: '8.0.0' }]);
  });

  it('says when Node-RED committed the change', async () => {
    expect((await update(setup({ ...base, status: null }).client)).committed).toBe(true);
  });

  describe('when Node-RED commits by itself', () => {
    const behind = { commits: { ahead: 0, behind: 1 }, branches: { remote: 'origin/master' } };

    it.each([
      ['the instance uses auto', { mode: { instance: 'auto' } }],
      ['the user chose auto', { mode: { instance: 'manual', user: 'auto' } }],
      ['the workflow cannot be read', { routes: { 'GET /settings/user': () => 403 } }],
    ])('changes nothing if commits are missing locally: %s', async (_name, options) => {
      const { client, state } = setup({ ...base, remote: behind, ...options });
      await expect(update(client)).rejects.toThrow(/pull.*Nothing was changed/);
      expect(state.puts).toEqual([]);
    });

    it.each([
      ['the workflow is manual', { mode: { instance: 'manual' }, remote: behind }],
      ['the user chose manual', { mode: { instance: 'auto', user: 'manual' }, remote: behind }],
      ['the remote has nothing new', { mode: { instance: 'auto' } }],
    ])('saves when %s', async (_name, options) => {
      expect((await update(setup({ ...base, ...options }).client)).updated).toHaveLength(2);
    });
  });

  it('writes nothing when nothing is outdated', async () => {
    const { client, state } = setup({ declared: { a: '1.0.0' }, installed: [module('a', '1.0.0')] });
    expect((await update(client)).updated).toEqual([]);
    expect(state.puts).toEqual([]);
  });

  it.each([
    ['is not outdated', base, { modules: ['a', 'same'] }, '"ok"'],
    ['is not a dependency', base, { modules: ['zz'] }, 'not a dependency'],
  ])('writes nothing when it %s', async (_name, options, params, message) => {
    const { client, state } = setup(options);
    await expect(handleUpdateProjectDependencies(client, params)).rejects.toThrow(message);
    expect(state.puts).toEqual([]);
  });

  it('fails when the file did not change', async () => {
    await expect(handleUpdateProjectDependencies(setup({ ...base, writes: false }).client)).rejects.toThrow('did not write');
  });

  it('names projects.write when it is missing', async () => {
    const { client } = setup({ ...base, routes: { 'PUT /projects/p': () => 403 } });
    await expect(handleUpdateProjectDependencies(client)).rejects.toThrow('projects.write');
  });
});
