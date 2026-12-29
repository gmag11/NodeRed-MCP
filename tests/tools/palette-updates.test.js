import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createNodeRedClient } from '../../src/nodered/client.js';
import { handleGetPaletteUpdates } from '../../src/tools/get-palette-updates.js';
import { handleUpdateNodeModule } from '../../src/tools/update-node-module.js';
import { PaletteUpdatesResponseSchema, UpdateNodeModuleResponseSchema } from '../../src/schemas/responses.js';

const DEFAULT = 'https://catalogue.nodered.org/catalogue.json';
const entry = (module, version, extra) => ({ id: `${module}/x`, module, version, local: true, types: [], ...extra });
const catalogue = (modules) => ({ body: { name: 'c', modules: Object.entries(modules).map(([id, version]) => ({ id, version })) } });

/** The real client over a fake fetch. Routes: "METHOD path" or the URL of a catalogue. */
function setup(routes = {}) {
  const all = {
    'GET /nodes': { body: [
      entry('node-red', '5.0.12', { local: false }),
      entry('old', '1.0.0'), entry('old', '1.0.0'), entry('zero', '0.3.1'), entry('fresh', '2.0.0'),
      entry('private', '1.0.0'), entry('waiting', '1.0.0', { pending_version: '1.1.0' }),
    ] },
    'GET /plugins': { body: [entry('only-plugin', '1.0.0')] },
    'GET /settings': { body: {} },
    [DEFAULT]: catalogue({ old: '1.2.0', zero: '0.4.1', fresh: '2.0.0', waiting: '1.1.0', 'only-plugin': '1.0.1', 'node-red': '9.0.0' }),
    ...routes,
  };
  const calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, { method = 'GET', headers = {}, body } = {}) => {
    const { origin, pathname } = new URL(url);
    const key = origin === 'http://nodered.test' ? `${method} ${pathname}` : url;
    calls.push({ key, headers, body: body && JSON.parse(body) });
    const route = all[key] ?? { status: 404, body: 'Not Found' };
    const { status = 200, body: answer } = typeof route === 'function' ? route() : route;
    return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer), { status });
  }));
  const client = createNodeRedClient('http://nodered.test', {
    getAuthHeader: () => 'Bearer TOKEN', reauthenticate: async () => {},
  });
  return { client, calls, posts: () => calls.filter((c) => c.key.startsWith('POST')).map((c) => c.body) };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('handleGetPaletteUpdates', () => {
  const list = async (client) => PaletteUpdatesResponseSchema.strict().parse(
    (await handleGetPaletteUpdates(client)).structuredContent,
  );

  it('separates updates, pending restarts, unknown modules and the rest', async () => {
    const { client, calls } = setup();

    expect(await list(client)).toEqual({
      updates: [
        { module: 'old', installed: '1.0.0', latest: '1.2.0', mayBreak: false },
        { module: 'only-plugin', installed: '1.0.0', latest: '1.0.1', mayBreak: false },
        { module: 'zero', installed: '0.3.1', latest: '0.4.1', mayBreak: true },
      ],
      pendingRestart: [{ module: 'waiting', installed: '1.0.0', pending: '1.1.0' }],
      notInCatalogue: [{ module: 'private', installed: '1.0.0' }],
      upToDate: 1,
      updatesAllowed: true,
      warnings: [],
    });
    expect(calls.find((c) => c.key === DEFAULT).headers).not.toHaveProperty('Authorization');
  });

  it('uses the configured catalogues, the higher version, and warns if one fails', async () => {
    const { client, calls } = setup({
      'GET /settings': { body: {
        editorTheme: { palette: { catalogues: ['https://a.test/c.json', 'https://b.test/c.json', 'https://down.test/c.json'] } },
        externalModules: { palette: { allowUpdate: false } },
      } },
      'https://a.test/c.json': catalogue({ old: '1.5.0', private: '1.0.0' }),
      'https://b.test/c.json': catalogue({ old: '1.4.0' }),
      'https://down.test/c.json': { status: 500, body: 'x' },
    });

    const result = await list(client);

    expect(result.updates).toMatchObject([{ module: 'old', latest: '1.5.0' }]);
    expect(result.updatesAllowed).toBe(false);
    expect(result.warnings).toEqual([expect.stringContaining('down.test')]);
    expect(calls.some((c) => c.key === DEFAULT)).toBe(false);
  });

  it('fails when no catalogue can be read', async () => {
    const { client } = setup({ [DEFAULT]: { body: '<html>' } });
    await expect(handleGetPaletteUpdates(client)).rejects.toThrow('No catalogue could be read');
  });

  it('warns about missing permissions, but not about an old Node-RED', async () => {
    const denied = await list(setup({ 'GET /settings': { status: 401, body: 'x' }, 'GET /plugins': { status: 401, body: 'x' } }).client);
    expect(denied.updatesAllowed).toBeNull();
    expect(denied.warnings.join()).toMatch(/plugins[\s\S]*settings\.read/);

    expect((await list(setup({ 'GET /plugins': { status: 404, body: 'x' } }).client)).warnings).toEqual([]);
  });
});

describe('handleUpdateNodeModule', () => {
  const answer = (pending) => ({ 'POST /nodes': { body: { name: 'old', version: '1.0.0', pending_version: pending } } });

  it('sends the exact newest version', async () => {
    const { client, posts } = setup(answer('1.2.0'));

    const { structuredContent } = await handleUpdateNodeModule(client, { module: 'old' });

    expect(posts()).toEqual([{ module: 'old', version: '1.2.0' }]);
    expect(UpdateNodeModuleResponseSchema.strict().parse(structuredContent)).toMatchObject({
      running: '1.0.0', pending: '1.2.0', restartRequired: true, message: expect.stringContaining('user restarts'),
    });
  });

  it('accepts a version without reading the catalogue, also an older one', async () => {
    const { client, posts, calls } = setup({ ...answer('2.0.0'), 'GET /nodes': { body: [entry('old', '2.1.0')] } });

    await handleUpdateNodeModule(client, { module: 'old', version: '2.0.0' });

    expect(posts()).toEqual([{ module: 'old', version: '2.0.0' }]);
    expect(calls.some((c) => c.key === DEFAULT)).toBe(false);
  });

  it('needs confirmation when the update may break flows', async () => {
    const { client, posts } = setup(answer('0.4.1'));

    await expect(handleUpdateNodeModule(client, { module: 'zero' })).rejects.toThrow('allowBreaking');
    expect(posts()).toEqual([]);

    await handleUpdateNodeModule(client, { module: 'zero', allowBreaking: true });
    expect(posts()).toEqual([{ module: 'zero', version: '0.4.1' }]);
  });

  it.each([
    ['a tag', { module: 'old', version: 'latest' }, 'exact version'],
    ['the core', { module: 'node-red', version: '9.0.0' }, 'itself'],
    ['a module that is not installed', { module: 'nope' }, 'install-node'],
    ['the running version', { module: 'fresh' }, 'already runs'],
    ['a pending version', { module: 'waiting' }, 'must restart'],
    ['going back while pending', { module: 'waiting', version: '1.0.0' }, 'cannot go back'],
    ['a module without catalogue', { module: 'private' }, 'Give the version'],
  ])('refuses %s without installing', async (_name, params, message) => {
    const { client, posts } = setup();
    await expect(handleUpdateNodeModule(client, params)).rejects.toThrow(message);
    expect(posts()).toEqual([]);
  });

  it('reports the failure of Node-RED', async () => {
    const { client } = setup({ 'POST /nodes': { status: 400, body: { code: 'update_not_allowed' } } });
    await expect(handleUpdateNodeModule(client, { module: 'old' })).rejects.toThrow('update_not_allowed');
  });
});

describe('project dependencies after an update', () => {
  const run = async (routes, version = '1.2.0', installed = '1.0.0') => {
    let pending;
    const { client, calls } = setup({
      'GET /settings': { body: { editorTheme: { projects: { enabled: true } }, project: { name: 'p' } } },
      'GET /projects': { body: { projects: ['p'], active: 'p' } },
      'GET /projects/p': { body: { files: {}, dependencies: { old: '1.0.0', fresh: '1.9.0', zero: '0.3.1' } } },
      'GET /nodes': () => ({ body: [entry('old', installed, pending && { pending_version: pending }), entry('fresh', '2.0.0'), entry('zero', '0.3.1')] }),
      'POST /nodes': () => {
        pending = version;
        return { body: { pending_version: version } };
      },
      ...routes,
    });
    const { structuredContent } = await handleUpdateNodeModule(client, { module: 'old', version });
    return { calls, result: UpdateNodeModuleResponseSchema.strict().parse(structuredContent) };
  };

  it('lists every outdated one and the next step', async () => {
    const { projectDependencies } = (await run()).result;
    expect(projectDependencies.outOfSync).toEqual([
      { module: 'old', declared: '1.0.0', installed: '1.2.0', state: 'outdated' },
      { module: 'fresh', declared: '1.9.0', installed: '2.0.0', state: 'outdated' },
    ]);
    expect(projectDependencies.nextStep).toContain('update-project-dependencies with modules: ["old","fresh"]');
  });

  it('includes the module when it went back to an older version', async () => {
    const { projectDependencies } = (await run({
      'GET /projects/p': { body: { files: {}, dependencies: { old: '1.3.0' } } },
    }, '1.2.0', '1.3.0')).result;
    expect(projectDependencies.outOfSync).toEqual([{ module: 'old', declared: '1.3.0', installed: '1.2.0', state: 'installed-older' }]);
  });

  it('has no next step when everything matches', async () => {
    const { projectDependencies } = (await run({
      'GET /projects/p': { body: { files: {}, dependencies: { old: '~1.2.0' } } },
    })).result;
    expect(projectDependencies).toEqual({ project: 'p', outOfSync: [] });
  });

  it.each([
    ['projects are disabled', { editorTheme: { projects: { enabled: false } } }],
    ['no project is active', { editorTheme: { projects: { enabled: true } } }],
  ])('says nothing and does not ask when %s', async (_name, body) => {
    const { result, calls } = await run({ 'GET /settings': { body } });
    expect(result).not.toHaveProperty('projectDependencies');
    expect(result).not.toHaveProperty('warning');
    expect(calls.some((c) => c.key.includes('/projects'))).toBe(false);
  });

  it.each([
    ['the settings', { 'GET /settings': { status: 401, body: 'x' } }],
    ['the project', { 'GET /projects/p': { status: 403, body: 'x' } }],
  ])('still reports the update when %s cannot be read', async (_name, routes) => {
    const { result } = await run(routes);
    expect(result).toMatchObject({ pending: '1.2.0', warning: expect.stringContaining('permission') });
  });
});
