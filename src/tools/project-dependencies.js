/**
 * Compares the dependencies of a project with the installed modules.
 */

import { compareVersions, isExactVersion, mayBreak } from '../nodered/palette.js';

const majorMinor = (version) => version.split('.').slice(0, 2).join('.');

/** Split "~1.2.3" into its prefix and version, or null for any other form. */
function parseDeclared(declared) {
  const [, prefix, version] = /^([~^]?)(.*)$/s.exec(declared);
  return isExactVersion(version) ? { prefix, version } : null;
}

function stateOf(declared, installed) {
  if (!installed) return 'not-installed';
  const parsed = parseDeclared(declared);
  const order = parsed && compareVersions(installed, parsed.version);
  if (order === null) return 'not-comparable';
  if (order < 0) return 'installed-older';
  if (order === 0) return 'ok';

  const satisfied = (parsed.prefix === '^' && !mayBreak(parsed.version, installed))
    || (parsed.prefix === '~' && majorMinor(parsed.version) === majorMinor(installed));
  return satisfied ? 'ok' : 'outdated';
}

/** The declared value with another version, keeping "~" or "^". */
export function withVersion(declared, version) {
  return `${parseDeclared(declared).prefix}${version}`;
}

/** Remove the user and password of a URL. */
export const hideCredentials = (declared) => declared.replace(/(\/\/)[^/\s]*@/g, '$1');

/**
 * State of each dependency of the project.
 *
 * @param {ReturnType<import('../nodered/client.js').createNodeRedClient>} client
 * @param {Record<string, string>} dependencies
 */
export async function checkDependencies(client, dependencies) {
  const [nodes, plugins] = await Promise.all([
    client.request('GET', '/nodes'),
    client.request('GET', '/plugins').catch((err) => {
      // Old versions of Node-RED do not have this endpoint
      if (err.status === 404) return [];
      throw err;
    }),
  ]);

  const installed = new Map();
  const moduleOfType = new Map();
  for (const { module, version, pending_version: pending, types } of [...nodes, ...plugins]) {
    if (module === 'node-red') continue;
    // The pending version is already on disk and will run after a restart
    installed.set(module, { version: pending ?? version, pendingRestart: Boolean(pending) });
    for (const type of types ?? []) moduleOfType.set(type, module);
  }

  const checked = Object.entries(dependencies).map(([module, declared]) => {
    const { version = null, pendingRestart = false } = installed.get(module) ?? {};
    return {
      module,
      declared,
      installed: version,
      state: stateOf(declared, version),
      ...(pendingRestart && { pendingRestart }),
    };
  });
  return { checked, installed, moduleOfType };
}
