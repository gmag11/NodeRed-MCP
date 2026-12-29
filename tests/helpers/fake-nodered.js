/**
 * Fake Node-RED Admin API: it replaces fetch, so tests use the real client and
 * get the same errors as with a real instance.
 */

import { vi } from 'vitest';
import { createNodeRedClient } from '../../src/nodered/client.js';

/**
 * @param {Record<string, { status?: number, body?: any } | (() => any)>} routes -
 *   answers by path; a function may return such an answer or throw
 */
export function fakeNodeRed(routes) {
  const calls = [];

  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const path = new URL(url).pathname;
    calls.push(path);
    const route = routes[path] ?? { status: 404, body: 'Not Found' };
    const { status = 200, body } = typeof route === 'function' ? await route() : route;
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  }));

  const authManager = { getAuthHeader: () => null, reauthenticate: async () => {} };

  return { client: createNodeRedClient('http://nodered.test', authManager), routes, calls };
}

export const settingsWith = (enabled, extra = {}) => ({
  body: { editorTheme: { projects: { enabled, workflow: { mode: 'manual' } } }, ...extra },
});
