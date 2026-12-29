/**
 * Detection of the Node-RED projects feature.
 *
 * Reads GET /settings and keeps only the projects state, the workflow mode and
 * the name of the active project. The rest of the settings may hold sensitive
 * data, so it is never returned or logged.
 */

const TIMEOUT_MS = 5000;

/**
 * Build a short reason for a failed request. The error message of the client
 * is not used, because it may include part of the response body.
 *
 * @param {Error & { status?: number }} err
 * @returns {string}
 */
function failureReason(err) {
  if (err?.status === 401 || err?.status === 403) {
    return `GET /settings was rejected (${err.status}): check that the Node-RED user has the settings.read permission`;
  }
  if (err?.status) {
    return `GET /settings returned ${err.status}`;
  }
  return 'GET /settings failed (network or authentication error)';
}

function unknown(reason) {
  console.error(`[nodered-mcp] Projects state unknown: ${reason}`);
  return { state: 'unknown', reason, activeProject: null, workflowMode: null };
}

/**
 * Find out whether the Node-RED instance has projects enabled. Never throws.
 *
 * @param {ReturnType<import('./client.js').createNodeRedClient>} client
 * @returns {Promise<{ state: 'enabled'|'disabled'|'unknown', reason: string|null, activeProject: string|null, workflowMode: 'manual'|'auto'|null }>}
 */
export async function detectProjects(client) {
  let timer;
  let settings;
  try {
    const timeout = new Promise((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
    });
    settings = await Promise.race([client.request('GET', '/settings'), timeout]);
  } catch (err) {
    return unknown(
      err?.message === 'timeout'
        ? `GET /settings did not answer within ${TIMEOUT_MS / 1000} seconds`
        : failureReason(err),
    );
  } finally {
    clearTimeout(timer);
  }

  if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) {
    return unknown('GET /settings did not return a JSON object');
  }

  const projects = settings.editorTheme?.projects;
  const name = settings.project?.name;
  const mode = projects?.workflow?.mode;

  return {
    state: projects?.enabled === true ? 'enabled' : 'disabled',
    reason: null,
    activeProject: typeof name === 'string' ? name : null,
    workflowMode: mode === 'manual' || mode === 'auto' ? mode : null,
  };
}
