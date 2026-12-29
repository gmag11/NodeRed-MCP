/**
 * Checks shared by the tools that commit and push.
 */

/**
 * Refuse to go on unless the remote was checked and has nothing new.
 *
 * @param {object} state - Result of checkRemote() in project-git.js
 * @param {string} notDone - What did not happen, e.g. "Nothing was committed."
 * @throws {Error}
 */
export function requireNothingMissing({ remoteBranch, remoteError, accessHelp, behind }, notDone) {
  // First: when the check fails, the numbers are the old ones
  if (remoteError) {
    const { remote, code } = remoteError;
    throw new Error(
      `The remote${remote ? ` "${remote}"` : ''} could not be checked (${code}). ${notDone}` +
      (accessHelp ? ` ${accessHelp}` : ''),
    );
  }
  if (behind > 0) {
    throw new Error(
      `${remoteBranch} has ${behind} commit(s) that are missing locally. ` +
      `The user must pull them first in the editor. ${notDone}`,
    );
  }
}

/** Refuse to go on during a merge. */
export function requireNoMerge({ merging, workingTree }, notDone) {
  if (merging || workingTree.some((f) => f.change === 'conflict')) {
    throw new Error(`The project has a merge in progress. Finish it in the editor. ${notDone}`);
  }
}
