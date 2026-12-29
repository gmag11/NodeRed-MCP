import { describe, it, expect } from 'vitest';
import { filesFromStatus, parseGitDiff } from '../../src/nodered/project-git.js';

describe('filesFromStatus', () => {
  const files = {
    'dir/': { type: 'd', status: '??' },
    'dir/new.txt': { type: 'f', status: '??' },
    'same.txt': { type: 'f' },
    'both.json': { type: 'f', status: 'MM' },
    'index.txt': { type: 'f', status: 'A ' },
    'disk.txt': { type: 'f', status: ' D' },
    'after.txt': { type: 'f', status: 'R ', oldName: 'before.txt' },
    'conflict.json': { type: 'f', status: 'UU' },
  };

  it('lists the changes of the working tree', () => {
    expect(filesFromStatus(files, 'working-tree')).toEqual([
      { file: 'dir/new.txt', change: 'untracked' },
      { file: 'both.json', change: 'modified' },
      { file: 'disk.txt', change: 'deleted' },
      { file: 'conflict.json', change: 'conflict' },
    ]);
  });

  it('lists the changes of the index', () => {
    expect(filesFromStatus(files, 'index')).toEqual([
      { file: 'both.json', change: 'modified' },
      { file: 'index.txt', change: 'added' },
      { file: 'after.txt', change: 'renamed', oldFile: 'before.txt' },
    ]);
  });
});

describe('names with accents', () => {
  it('are decoded', () => {
    expect(filesFromStatus({ 'a \\303\\261.txt': { type: 'f', status: ' M' } }, 'working-tree'))
      .toEqual([{ file: 'a ñ.txt', change: 'modified' }]);
  });
});

describe('parseGitDiff', () => {
  const summary = (diff) => parseGitDiff(diff).map(({ text, ...rest }) => rest);

  it('returns nothing for an empty diff', () => {
    expect(parseGitDiff('')).toEqual([]);
  });

  it('separates files and ignores content that looks like a header', () => {
    const files = parseGitDiff([
      'diff --git a/a b.txt b/a b.txt', 'index 1..2 100644', '--- a/a b.txt\t', '+++ b/a b.txt\t',
      '@@ -1,2 +1,2 @@', '-old', '+new file mode 100644', ' diff --git a/x b/x', '',
      'diff --git a/n.txt b/n.txt', 'new file mode 100644', '--- /dev/null', '+++ b/n.txt', '@@ -0,0 +1 @@', '+x', '',
    ].join('\n'));

    expect(files.map((f) => [f.file, f.change])).toEqual([['a b.txt', 'modified'], ['n.txt', 'added']]);
    expect(files[0].text).toContain('+new file mode');
    expect(files[0].text).not.toContain('n.txt');
  });

  it('reads deleted, renamed, binary, empty and combined files', () => {
    expect(summary([
      'diff --git a/d.txt b/d.txt', 'deleted file mode 100644', '--- a/d.txt', '+++ /dev/null', '@@ -1 +0,0 @@', '-x',
      'diff --git a/old.txt b/new.txt', 'similarity index 100%', 'rename from old.txt', 'rename to new.txt',
      'diff --git a/i.png b/i.png', 'index 1..2 100644', 'Binary files a/i.png and b/i.png differ',
      'diff --git a/empty b/empty', 'new file mode 100644', 'index 0000000..e69de29',
      'diff --cc m.txt', 'index 1,2..3', '--- a/m.txt', '+++ b/m.txt', '@@@ -1,1 -1,1 +1,1 @@@', '++x', '',
    ].join('\n'))).toEqual([
      { file: 'd.txt', change: 'deleted', binary: false },
      { file: 'new.txt', change: 'renamed', oldFile: 'old.txt', binary: false },
      { file: 'i.png', change: 'modified', binary: true },
      { file: 'empty', change: 'added', binary: false },
      { file: 'm.txt', change: 'modified', binary: false },
    ]);
  });

  it('decodes quoted names', () => {
    const [file] = parseGitDiff('diff --git "a/\\303\\261.txt" "b/\\303\\261.txt"\n--- "a/\\303\\261.txt"\n+++ "b/\\303\\261.txt"\n@@ -1 +1 @@\n-a\n+b\n');
    expect(file.file).toBe('ñ.txt');
  });
});
