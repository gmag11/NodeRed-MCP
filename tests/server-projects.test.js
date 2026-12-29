import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';
import { createMcpServer } from '../src/server.js';
import { fakeNodeRed, settingsWith } from './helpers/fake-nodered.js';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const PROJECT_TOOLS = ['get-projects', 'get-project-commits', 'get-project-diff',
  'get-project-dependencies', 'update-project-dependencies', 'stage-project-files', 'commit-project', 'push-project'];
const forbidden = { status: 403, body: 'Forbidden' };

async function connect(settings) {
  const nodeRed = fakeNodeRed({
    '/flows': { body: { rev: '1', flows: [] } },
    '/settings': settings,
    '/projects': { body: { projects: ['a'], active: 'a' } },
  });
  const server = await createMcpServer(nodeRed.client);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1.0.0' });
  const changes = vi.fn();
  client.setNotificationHandler(ToolListChangedNotificationSchema, changes);
  await server.connect(serverSide);
  await client.connect(clientSide);

  const toolNames = async () => (await client.listTools()).tools.map((t) => t.name);
  const refresh = async () => {
    const result = await client.callTool({ name: 'refresh-staging', arguments: {} });
    expect(result.isError).toBeFalsy();
    return JSON.parse(result.content[0].text);
  };

  return { ...nodeRed, client, changes, toolNames, refresh };
}

describe('project tools visibility', () => {
  it('lists and runs the project tools when enabled', async () => {
    const { client, toolNames, changes } = await connect(settingsWith(true));

    expect(await toolNames()).toContain('get-projects');
    const result = await client.callTool({ name: 'get-projects', arguments: {} });
    expect(result.structuredContent.projects).toEqual(['a']);
    expect(changes).not.toHaveBeenCalled();
  });

  it.each([
    ['disabled', settingsWith(false)],
    ['unknown', forbidden],
  ])('hides them when %s and keeps the other tools', async (_state, settings) => {
    const names = await (await connect(settings)).toolNames();
    const all = await (await connect(settingsWith(true))).toolNames();

    expect(names).toEqual(all.filter((n) => !PROJECT_TOOLS.includes(n)));
    expect(all).toEqual(expect.arrayContaining(PROJECT_TOOLS));
    expect(names).toContain('get-flows');
  });

  it('rejects a call to a hidden tool without a request to Node-RED', async () => {
    const { client, calls } = await connect(settingsWith(false));
    const before = calls.length;

    const result = await client.callTool({ name: 'get-projects', arguments: {} });

    expect(result.isError).toBe(true);
    expect(calls).toHaveLength(before);
  });

  it('starts when the detection fails', async () => {
    const { toolNames } = await connect(() => {
      throw new Error('socket hang up');
    });

    expect(await toolNames()).toContain('get-flows');
  });

  it('keeps the staging load error when the load fails', async () => {
    const { client } = fakeNodeRed({
      '/flows': { status: 500, body: 'boom' },
      '/settings': settingsWith(true),
    });

    await expect(createMcpServer(client)).rejects.toThrow('GET /flows returned 500');
  });
});

describe('refresh-staging', () => {
  it('shows the tools when projects become enabled and notifies', async () => {
    const { routes, toolNames, refresh, changes } = await connect(settingsWith(false));

    routes['/settings'] = settingsWith(true);
    const data = await refresh();

    expect(data.projects).toEqual({ state: 'enabled' });
    expect(changes).toHaveBeenCalledTimes(1);
    expect(await toolNames()).toContain('get-projects');
  });

  it('hides the tools when projects become disabled and notifies', async () => {
    const { routes, toolNames, refresh, changes } = await connect(settingsWith(true));

    routes['/settings'] = settingsWith(false);
    const data = await refresh();

    expect(data.projects).toEqual({ state: 'disabled' });
    expect(changes).toHaveBeenCalledTimes(1);
    expect(await toolNames()).not.toContain('get-projects');
  });

  it('does not notify when nothing changes', async () => {
    const { refresh, changes, toolNames } = await connect(settingsWith(true));

    await refresh();
    await toolNames();

    expect(changes).not.toHaveBeenCalled();
  });

  it.each([true, false])('keeps the visibility on unknown (enabled: %s)', async (enabled) => {
    const { routes, toolNames, refresh, changes } = await connect(settingsWith(enabled));

    routes['/settings'] = forbidden;
    const data = await refresh();

    expect(data.projects.state).toBe('unknown');
    expect(data.projects.reason).toContain('settings.read');
    expect(changes).not.toHaveBeenCalled();
    expect((await toolNames()).includes('get-projects')).toBe(enabled);
  });
});
