import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import matter from 'gray-matter';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpServer } from '../../src/server.js';
import { GetProjectDependenciesResponseSchema } from '../../src/schemas/responses.js';
import { fakeNodeRed, settingsWith } from '../helpers/fake-nodered.js';

const read = (name) => matter(fs.readFileSync(`resources/skills/${name}/SKILL.md`, 'utf-8'));

describe('nodered-projects skill', () => {
  const { data, content } = read('nodered-projects');
  let client;
  const toolsWith = {};

  beforeAll(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const enabled of [false, true]) {
      const { client: nodeRed } = fakeNodeRed({
        '/flows': { body: { rev: '1', flows: [] } }, '/settings': settingsWith(enabled),
      });
      // read-debug-messages is registered only with a comms client
      const server = await createMcpServer(nodeRed, { on: vi.fn() });
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      client = new Client({ name: 'test', version: '1.0.0' });
      await server.connect(serverSide);
      await client.connect(clientSide);
      toolsWith[enabled] = (await client.listTools()).tools;
    }
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const names = (tools) => tools.map((t) => t.name);

  it('is served to the client', async () => {
    const result = await client.callTool({ name: 'get-skill', arguments: { name: 'nodered-projects' } });
    expect(result.content[0].text).toContain('Where a change can be');
  });

  it('names only tools that exist', () => {
    const all = names(toolsWith.true);
    expect(data.tools.filter((t) => !all.includes(t))).toEqual([]);
    expect(read('nodered-fundamentals').data.tools.filter((t) => !all.includes(t))).toEqual([]);

    // Every `like-this` in the text is a tool, a state or a skill
    const states = GetProjectDependenciesResponseSchema.shape.dependencies.element.shape.state.options;
    const known = [...all, ...states, 'nodered-projects'];
    const used = [...content.matchAll(/`([a-z]+(?:-[a-z]+)+)`/g)].map((m) => m[1]);
    expect(used.filter((name) => !known.includes(name))).toEqual([]);
  });

  it('covers every project tool and every dependency state that needs an action', () => {
    const always = names(toolsWith.false);
    const projectTools = names(toolsWith.true).filter((t) => !always.includes(t));
    expect(projectTools.length).toBeGreaterThan(0);
    expect(projectTools.filter((t) => !data.tools.includes(t) || !content.includes(`\`${t}\``))).toEqual([]);

    const states = GetProjectDependenciesResponseSchema.shape.dependencies.element.shape.state.options;
    expect(states.filter((s) => s !== 'ok' && !content.includes(`\`${s}\``))).toEqual([]);
  });

  it('names parameters that exist', () => {
    const params = (tool) => Object.keys(toolsWith.true.find((t) => t.name === tool).inputSchema.properties);
    expect(params('get-project-diff')).toEqual(expect.arrayContaining(['source', 'sha', 'flowId', 'nodeId']));
    expect(params('update-node-module')).toContain('allowBreaking');
    for (const tool of ['stage-project-files', 'commit-project', 'push-project']) {
      expect(params(tool)).toContain('sshKey');
    }
  });
});
