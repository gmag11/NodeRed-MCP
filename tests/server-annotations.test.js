import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpServer } from '../src/server.js';
import { fakeNodeRed, settingsWith } from './helpers/fake-nodered.js';

describe('tool annotations', () => {
  let tools;

  beforeAll(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { client: nodeRed } = fakeNodeRed({
      '/flows': { body: { rev: '1', flows: [] } }, '/settings': settingsWith(true),
    });
    const server = await createMcpServer(nodeRed);
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '1.0.0' });
    await server.connect(serverSide);
    await client.connect(clientSide);
    ({ tools } = await client.listTools());
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('reach the client for every tool', () => {
    const missing = tools.filter((t) => typeof t.annotations?.readOnlyHint !== 'boolean');
    expect(missing.map((t) => t.name)).toEqual([]);
  });

  it('tell reading, changing and deleting apart', () => {
    const hints = (name) => tools.find((t) => t.name === name).annotations;
    expect(hints('get-flows')).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(hints('update-node')).toMatchObject({ readOnlyHint: false });
    expect(hints('delete-flow')).toMatchObject({ readOnlyHint: false, destructiveHint: true });
  });
});
