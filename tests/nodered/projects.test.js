import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { detectProjects } from '../../src/nodered/projects.js';
import { fakeNodeRed, settingsWith } from '../helpers/fake-nodered.js';

let log;

beforeEach(() => {
  log = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const detect = (answer) => detectProjects(fakeNodeRed({ '/settings': answer }).client);
const logged = () => log.mock.calls.flat().join('\n');

describe('detectProjects', () => {
  it.each([
    ['enabled with an active project', settingsWith(true, { project: { name: 'a' }, git: {} }), 'enabled', 'a'],
    ['enabled without projects', settingsWith(true, { git: {} }), 'enabled', null],
    ['disabled', settingsWith(false), 'disabled', null],
    ['not configured', { body: { editorTheme: {} } }, 'disabled', null],
    ['enabled but git not installed', settingsWith(false, { git: {} }), 'disabled', null],
    ['editor disabled', { body: { version: '5.0.12' } }, 'disabled', null],
  ])('%s', async (_name, answer, state, activeProject) => {
    const result = await detect(answer);

    expect(result.state).toBe(state);
    expect(result.reason).toBeNull();
    expect(result.activeProject).toBe(activeProject);
  });

  it('returns the workflow mode', async () => {
    expect((await detect(settingsWith(true))).workflowMode).toBe('manual');
  });

  it.each([401, 403])('is unknown on %i and names settings.read', async (status) => {
    const result = await detect({ status, body: 'private-body' });

    expect(result.state).toBe('unknown');
    expect(result.reason).toContain('settings.read');
    expect(logged()).toContain('settings.read');
    expect(result.reason + logged()).not.toContain('private-body');
  });

  it('is unknown on another HTTP error, without the response body', async () => {
    const result = await detect({ status: 500, body: 'private-body' });

    expect(result.state).toBe('unknown');
    expect(result.reason).toContain('500');
    expect(result.reason + logged()).not.toContain('private-body');
  });

  it('is unknown on a network error', async () => {
    const result = await detect(() => {
      throw new Error('socket hang up');
    });

    expect(result.state).toBe('unknown');
    expect(logged()).toContain(result.reason);
  });

  it.each([
    ['text', '<html></html>'],
    ['null', null],
    ['an array', []],
  ])('is unknown when the answer is %s', async (_name, body) => {
    const result = await detect({ body });

    expect(result.state).toBe('unknown');
    expect(result.reason).toContain('JSON object');
  });

  it('is unknown after 5 seconds without an answer', async () => {
    vi.useFakeTimers();
    const pending = detect(() => new Promise(() => {}));

    await vi.advanceTimersByTimeAsync(5000);
    const result = await pending;

    expect(result.state).toBe('unknown');
    expect(result.reason).toContain('5 seconds');
  });

  it('clears the timer when the request finishes', async () => {
    vi.useFakeTimers();

    await detect(settingsWith(true));

    expect(vi.getTimerCount()).toBe(0);
  });

  it('never exposes other settings data', async () => {
    const result = await detect(settingsWith(true, {
      project: {
        name: 'a',
        credentialSecret: 'TOP-SECRET',
        git: { remotes: { origin: { fetch: 'https://user:REMOTE-SECRET@host/a.git' } } },
      },
    }));

    expect(Object.keys(result).sort()).toEqual(['activeProject', 'reason', 'state', 'workflowMode']);
    expect(JSON.stringify(result) + logged()).not.toMatch(/SECRET/);
  });
});
