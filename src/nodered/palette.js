/**
 * Installed palette modules and the versions available in the catalogues.
 */

const DEFAULT_CATALOGUES = ['https://catalogue.nodered.org/catalogue.json'];
const CATALOGUE_TIMEOUT_MS = 15000;

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** An exact version: tags and ranges are not valid. */
export const isExactVersion = (version) => VERSION.test(version);

function parse(version) {
  const [, major, minor, patch, pre] = VERSION.exec(version) ?? [];
  return major === undefined
    ? null
    : { numbers: [major, minor, patch].map(Number), pre: pre ? pre.split('.') : [] };
}

/**
 * Compare two versions with the order of semver.
 *
 * @returns {number|null} Positive if `a` is newer; null if one is not valid
 */
export function compareVersions(a, b) {
  const [x, y] = [parse(a), parse(b)];
  if (!x || !y) return null;

  for (let i = 0; i < 3; i++) {
    if (x.numbers[i] !== y.numbers[i]) return x.numbers[i] - y.numbers[i];
  }
  // A version without prerelease is newer than the same one with it
  if (!x.pre.length || !y.pre.length) return y.pre.length - x.pre.length;

  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const [p, q] = [x.pre[i], y.pre[i]];
    if (p === q) continue;
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const [pNumeric, qNumeric] = [/^\d+$/.test(p), /^\d+$/.test(q)];
    if (pNumeric && qNumeric) return Number(p) - Number(q);
    if (pNumeric !== qNumeric) return pNumeric ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

/**
 * Whether changing between two versions may break flows: another major, or
 * another minor below 1.0.0. A version that cannot be read may always break.
 */
export function mayBreak(from, to) {
  const [x, y] = [parse(from), parse(to)];
  if (!x || !y || x.numbers[0] !== y.numbers[0]) return true;
  if (x.numbers[0] > 0) return false;
  if (x.numbers[1] !== y.numbers[1]) return true;
  // In 0.0.x every version may break
  return x.numbers[1] === 0 && x.numbers[2] !== y.numbers[2];
}

/**
 * Modules installed by the user, without the nodes of Node-RED itself.
 *
 * @param {ReturnType<import('./client.js').createNodeRedClient>} client
 * @returns {Promise<{ modules: Map<string, { installed: string, pending: string|null }>, warnings: string[] }>}
 */
export async function getInstalledModules(client) {
  const warnings = [];
  const [nodes, plugins] = await Promise.all([
    client.request('GET', '/nodes'),
    // Modules that only have plugins are not in /nodes
    client.request('GET', '/plugins').catch((err) => {
      // Old versions of Node-RED do not have this endpoint
      if (!/returned 404/.test(err.message)) {
        warnings.push('GET /plugins failed: modules that only have plugins are missing');
      }
      return [];
    }),
  ]);

  const modules = new Map();
  for (const { module, version, local, pending_version: pending } of [...nodes, ...plugins]) {
    if (module === 'node-red' || !local) continue;
    modules.set(module, { installed: version, pending: pending ?? null });
  }
  return { modules, warnings };
}

async function readCatalogue(url) {
  // Not the Node-RED client: its credentials must not reach a catalogue
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(CATALOGUE_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { modules } = await res.json();
  if (!Array.isArray(modules)) throw new Error('not a catalogue');
  return modules;
}

/**
 * Newest version of each module in the catalogues that the instance uses.
 *
 * @param {ReturnType<import('./client.js').createNodeRedClient>} client
 * @returns {Promise<{ latest: Map<string, { version: string, url?: string }>, updatesAllowed: boolean|null, warnings: string[] }>}
 * @throws {Error} If no catalogue can be read
 */
export async function getCatalogueVersions(client) {
  const warnings = [];
  let settings = null;
  try {
    settings = await client.request('GET', '/settings');
  } catch {
    warnings.push('GET /settings failed (it needs the settings.read permission): using the default catalogue');
  }

  const configured = settings?.editorTheme?.palette?.catalogues;
  const urls = Array.isArray(configured) && configured.length > 0 ? configured : DEFAULT_CATALOGUES;
  const results = await Promise.allSettled(urls.map(readCatalogue));

  const latest = new Map();
  let read = 0;
  results.forEach((result, i) => {
    if (result.status === 'rejected') {
      warnings.push(`Catalogue ${urls[i]} could not be read: ${result.reason.message}`);
      return;
    }
    read += 1;
    for (const { id, version, url } of result.value) {
      const known = latest.get(id);
      if (!known || compareVersions(version, known.version) > 0) {
        latest.set(id, { version, ...(url && { url }) });
      }
    }
  });
  if (read === 0) {
    throw new Error(`No catalogue could be read. ${warnings.join('. ')}`);
  }

  const palette = settings?.externalModules?.palette;
  return {
    latest,
    updatesAllowed: settings ? palette?.allowInstall !== false && palette?.allowUpdate !== false : null,
    warnings,
  };
}
