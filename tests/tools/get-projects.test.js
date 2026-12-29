import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handleGetProjects } from '../../src/tools/get-projects.js';
import { fakeNodeRed, settingsWith } from '../helpers/fake-nodered.js';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('handleGetProjects', () => {
  it('lists several projects with the active one', async () => {
    const { client } = fakeNodeRed({
      '/projects': { body: { projects: ['a', 'b'], active: 'a' } },
      '/settings': settingsWith(true),
    });

    const result = await handleGetProjects(client);

    expect(result.structuredContent).toEqual({
      projects: ['a', 'b'],
      activeProject: 'a',
      workflowMode: 'manual',
    });
  });

  it('returns an empty list when there are no projects', async () => {
    const { client } = fakeNodeRed({
      '/projects': { body: { projects: [] } },
      '/settings': settingsWith(true),
    });

    const result = await handleGetProjects(client);

    expect(result.structuredContent.projects).toEqual([]);
    expect(result.structuredContent.activeProject).toBeNull();
  });

  it('reads the active project on every call', async () => {
    const { client, routes } = fakeNodeRed({
      '/projects': { body: { projects: ['a', 'b'], active: 'a' } },
      '/settings': settingsWith(true),
    });
    await handleGetProjects(client);

    routes['/projects'] = { body: { projects: ['a', 'b'], active: 'b' } };
    const result = await handleGetProjects(client);

    expect(result.structuredContent.activeProject).toBe('b');
  });

  it.each([401, 403])('names projects.read on %i', async (status) => {
    const { client } = fakeNodeRed({
      '/projects': { status, body: 'Unauthorized' },
      '/settings': settingsWith(true),
    });

    const result = await handleGetProjects(client);

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('projects.read');
  });

  it('returns a null workflow mode when only /settings fails', async () => {
    const { client } = fakeNodeRed({
      '/projects': { body: { projects: ['a'], active: 'a' } },
      '/settings': { status: 403, body: 'Forbidden' },
    });

    const result = await handleGetProjects(client);

    expect(result.structuredContent.workflowMode).toBeNull();
    expect(result.structuredContent.projects).toEqual(['a']);
  });
});
