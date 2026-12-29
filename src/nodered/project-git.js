/**
 * Access to the active Node-RED project: its git data and its dependencies.
 *
 * Node-RED only answers for the active project.
 */

/** Porcelain status codes of files with an unresolved merge conflict. */
const CONFLICT_CODES = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);

const CHANGE_BY_LETTER = {
  A: 'added', D: 'deleted', R: 'renamed', C: 'copied', M: 'modified', T: 'modified',
};

/**
 * Call a projects endpoint, with a clear error when the permission is missing.
 */
async function call(client, method, path, body) {
  try {
    return await client.request(method, path, body);
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      const permission = method === 'GET' ? 'projects.read' : 'projects.write';
      throw new Error(
        `The projects API was rejected (${err.status}): the Node-RED user needs the ${permission} permission`,
      );
    }
    throw err;
  }
}

const get = (client, path) => call(client, 'GET', path);

/**
 * GET a text produced by git.
 *
 * Node-RED (seen in 5.0.12) joins the output of git in chunks and can damage a
 * non-ASCII character cut between two of them, which becomes U+FFFD. The cut
 * point varies, so another read usually comes out right.
 */
async function getGitText(client, path, field) {
  let text;
  for (let attempt = 0; attempt < 3; attempt++) {
    text = (await get(client, path))[field];
    if (!text.includes('\uFFFD')) break;
  }
  return text;
}

const encodePath = (file) => file.split('/').map(encodeURIComponent).join('/');

/**
 * Open the active project for reading.
 *
 * @param {ReturnType<import('./client.js').createNodeRedClient>} client
 * @throws {Error} If no project is active
 */
export async function openActiveProject(client) {
  const { active } = await get(client, '/projects');
  if (!active) {
    throw new Error('No project is active in Node-RED. Open one in the editor first.');
  }
  const base = `/projects/${encodeURIComponent(active)}`;
  // Keep only these fields: others may be sensitive in some versions
  const { files, dependencies, settings } = await get(client, base);

  const splitStatus = ({ files: changed = {}, commits = {}, branches = {}, merging = false }) => ({
    workingTree: filesFromStatus(changed, 'working-tree'),
    index: filesFromStatus(changed, 'index'),
    merging,
    remoteBranch: branches.remote ?? null,
    ahead: commits.ahead ?? 0,
    behind: commits.behind ?? 0,
    // With an error, ahead and behind are the numbers of the last good check
    remoteError: branches.remoteError ?? null,
  });

  return {
    name: active,
    flowFile: files?.flow ?? null,
    credentialsFile: files?.credentials ?? null,
    packageFile: files?.package ?? 'package.json',
    dependencies: dependencies ?? {},
    credentialsEncrypted: settings?.credentialsEncrypted ?? null,

    /** Files changed in the 'working-tree' or in the 'index'. */
    async changedFiles(source) {
      const status = await get(client, `${base}/status`);
      return filesFromStatus(status.files ?? {}, source);
    },

    /** Files changed in the working tree and in the index, read at the same time. */
    async changes() {
      return splitStatus(await get(client, `${base}/status`));
    },

    /** Add files to the index. Returns the changes after it. */
    async stage(names) {
      return splitStatus(await call(client, 'POST', `${base}/stage`, { files: names }));
    },

    /**
     * Like changes(), after asking the remote for its commits (git fetch).
     *
     * Node-RED forgets which SSH key opens a remote when it restarts. If access
     * is denied, tell it again and retry, like the "Retry" button of the editor.
     *
     * @param {string} [sshKey] - Name of a key saved in Node-RED. Only needed with several
     * @returns {Promise<object>} With `sshKeyUsed`, or `accessHelp` if access is still denied
     */
    async checkRemote(sshKey) {
      const fetchStatus = async () => splitStatus(await get(client, `${base}/status?remote=true`));
      const status = await fetchStatus();
      if (status.remoteError?.code !== 'git_auth_failed') return status;

      const { key, help } = await findSshKey(client, base, status.remoteError.remote, sshKey);
      if (!key) return { ...status, accessHelp: help };

      await call(client, 'PUT', `${base}/remotes/${encodeURIComponent(status.remoteError.remote)}`, {
        auth: { keyFile: key, passphrase: '' },
      });
      const retried = await fetchStatus();
      return retried.remoteError
        ? { ...retried, accessHelp: `The SSH key "${key}" saved in Node-RED did not open it: it may have a passphrase, which this server never sends. ${ASK_USER}` }
        : { ...retried, sshKeyUsed: key };
    },

    /** Commit the index. Returns the changes after it. */
    async commit(message) {
      return splitStatus(await call(client, 'POST', `${base}/commit`, { message }));
    },

    /** Send the local commits to the remote branch that the project follows. */
    async push() {
      await call(client, 'POST', `${base}/push`, {});
    },

    /** Text diff of one file; empty for untracked files. */
    async textDiff(source, file) {
      const type = source === 'index' ? 'index' : 'tree';
      return getGitText(client, `${base}/diff/${type}/${encodePath(file)}`, 'diff');
    },

    /** Content of a file in a revision: '_' (disk), ':0' (index), '@' or a commit. */
    async fileAt(revision, file) {
      return getGitText(client, `${base}/files/${encodeURIComponent(revision)}/${encodePath(file)}`, 'content');
    },

    /**
     * Whether Node-RED commits by itself when it changes a file of the project
     * ("auto" git workflow). The choice of the user goes before the one of the
     * instance. When it cannot be read, assume that it does.
     */
    async commitsByItself() {
      try {
        const user = await client.request('GET', '/settings/user');
        const mode = user?.git?.workflow?.mode
          ?? (await client.request('GET', '/settings'))?.editorTheme?.projects?.workflow?.mode;
        return mode !== 'manual';
      } catch {
        return true;
      }
    },

    /** Replace the whole list of dependencies in package.json. */
    async saveDependencies(list) {
      await call(client, 'PUT', base, { dependencies: list });
    },

    async commits({ limit, before }) {
      const query = new URLSearchParams({ limit: String(limit), ...(before && { before }) });
      const { commits, total } = await get(client, `${base}/commits?${query}`);
      return { commits: commits.map(shapeCommit), total };
    },

    /** Output of `git show`, without the commit header. */
    async commitDiff(sha) {
      const commit = await getGitText(client, `${base}/commits/${sha}`, 'commit');
      // Lines of the commit message are indented, so they never match
      const start = commit.search(/^diff --(git|cc|combined) /m);
      return start === -1 ? '' : commit.slice(start);
    },
  };
}

/** What the user has to do when the access cannot be recovered here. */
const ASK_USER = 'The user must do it in the editor, with the same Node-RED user as this server: ' +
  'Commit History, warning button next to the branch, Retry. Do not ask them for the password here.';

const SSH_URL = /^(ssh:\/\/|git\+ssh:\/\/|[^/:@\s]+@[^/:\s]+:)/i;

/** Choose the SSH key for a remote, or explain why it cannot be done. */
async function findSshKey(client, base, remoteName, wanted) {
  const { remotes = [] } = await get(client, `${base}/remotes`);
  const remote = remotes.find((r) => r.name === remoteName);
  if (!remote || !SSH_URL.test(remote.fetch ?? '')) {
    return { help: `This remote needs a user and password, which this server never sends. ${ASK_USER}` };
  }

  let names;
  try {
    names = (await client.request('GET', '/settings/user/keys')).keys.map((k) => k.name);
  } catch (err) {
    if (err.status !== 401 && err.status !== 403) throw err;
    return { help: 'The Node-RED user of this server needs the settings.write permission to use its SSH keys.' };
  }
  if (names.length === 0) {
    return { help: 'The Node-RED user of this server has no SSH key. Each user has their own: add it in the editor, in User Settings > Git config.' };
  }
  if (wanted && !names.includes(wanted)) {
    return { help: `There is no SSH key "${wanted}". Available: ${names.join(', ')}.` };
  }
  if (!wanted && names.length > 1) {
    return { help: `There are several SSH keys: ${names.join(', ')}. Ask the user which one to use and call again with sshKey.` };
  }
  return { key: wanted ?? names[0] };
}

function shapeCommit({ sha, parents, refs, author, date, subject }) {
  return {
    sha,
    subject: subject ?? '',
    author: author ?? '',
    date: new Date(Number(date) * 1000).toISOString(),
    refs: Array.isArray(refs) ? refs : [],
    merge: Array.isArray(parents) && parents.length > 1,
  };
}

/**
 * Convert the status of the project into a list of changed files.
 *
 * Each status has two letters: the index and the working tree.
 */
export function filesFromStatus(files, source) {
  const result = [];
  for (const [name, { type, status, oldName }] of Object.entries(files)) {
    if (type === 'd' || !status) continue;
    const file = unescapeName(name);

    if (CONFLICT_CODES.has(status)) {
      if (source === 'working-tree') result.push({ file, change: 'conflict' });
    } else if (status === '??') {
      if (source === 'working-tree') result.push({ file, change: 'untracked' });
    } else {
      const letter = status[source === 'index' ? 0 : 1];
      const change = CHANGE_BY_LETTER[letter];
      if (change) {
        const renamed = change === 'renamed' || change === 'copied';
        result.push({ file, change, ...(renamed && oldName && { oldFile: unescapeName(oldName) }) });
      }
    }
  }
  return result;
}

/** Decode a name quoted by git, such as "a/\303\261.txt". */
function unquote(name) {
  if (!name.startsWith('"')) return name;
  const simple = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11, '"': 34, '\\': 92 };
  const bytes = [];
  const inner = name.slice(1, name.lastIndexOf('"'));
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] !== '\\') {
      bytes.push(...Buffer.from(inner[i]));
    } else if (/[0-7]/.test(inner[i + 1])) {
      bytes.push(parseInt(inner.slice(i + 1, i + 4), 8));
      i += 3;
    } else {
      bytes.push(simple[inner[i + 1]]);
      i += 1;
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

/** The status API removes the quotes of git but keeps the escape codes. */
const unescapeName = (name) => (name.includes('\\') ? unquote(`"${name}"`) : name);

/**
 * Split a git diff into its files.
 *
 * @param {string} diff
 * @returns {Array<{ file: string, change: string, oldFile?: string, binary: boolean, text: string }>}
 */
export function parseGitDiff(diff) {
  if (!diff) return [];

  return diff.split(/^(?=diff --(?:git|cc|combined) )/m).filter(Boolean).map((text) => {
    const [first, ...rest] = text.split('\n');
    const hunk = rest.findIndex((l) => l.startsWith('@@'));
    const header = hunk === -1 ? rest : rest.slice(0, hunk);
    const value = (prefix) => {
      const line = header.find((l) => l.startsWith(prefix));
      // git adds a tab after names with spaces
      return line && unquote(line.slice(prefix.length).replace(/\t$/, ''));
    };
    const path = (prefix) => {
      const name = value(prefix);
      return name && name !== '/dev/null' ? name.slice(2) : undefined;
    };
    const has = (prefix) => header.some((l) => l.startsWith(prefix));

    const oldFile = value('rename from ') ?? value('copy from ');
    const file = value('rename to ') ?? value('copy to ') ?? path('+++ ') ?? path('--- ')
      ?? nameFromFirstLine(first);

    let change = 'modified';
    if (has('new file mode')) change = 'added';
    else if (has('deleted file mode')) change = 'deleted';
    else if (has('rename from ')) change = 'renamed';
    else if (has('copy from ')) change = 'copied';

    return {
      file,
      change,
      ...(oldFile && { oldFile }),
      binary: has('Binary files '),
      text,
    };
  });
}

/** Name in the first line; both sides are equal when no other line has it. */
function nameFromFirstLine(line) {
  const names = line.replace(/^diff --(git|cc|combined) /, '');
  if (!line.startsWith('diff --git ')) return unquote(names);
  return unquote(names.slice(0, (names.length - 1) / 2)).slice(2);
}
