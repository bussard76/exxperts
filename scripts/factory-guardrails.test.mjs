import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const source = resolve('.');
function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), 'factory-hook-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'tools')); mkdirSync(join(dir, '.githooks'));
  for (const file of ['tools/factory-guardrails.mjs', '.githooks/pre-commit', '.githooks/commit-msg', '.githooks/pre-push']) copyFileSync(join(source, file), join(dir, file));
  const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  git('init', '-q'); git('config', 'user.name', 'Test User'); git('config', 'user.email', 'test@example.invalid'); git('config', 'core.hooksPath', '.githooks');
  return { dir, git };
}

test('pre-commit refuses a staged clone-local standard symlink but accepts an ordinary file', (t) => {
  const { dir, git } = repo(t);
  writeFileSync(join(dir, 'ordinary.md'), 'invented\n');
  git('add', 'ordinary.md');
  assert.equal(git('commit', '-qm', 'ordinary').status, 0);
  symlinkSync('.git/factory/standard.md', join(dir, 'standard.md'));
  git('add', 'standard.md');
  const result = git('commit', '-qm', 'link');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /clone.s standard/);
});

test('alternate agent rules require an accepted ADR in the commit message', (t) => {
  const { dir, git } = repo(t);
  writeFileSync(join(dir, 'AGENTS.factory.md'), 'invented rules\n');
  git('add', 'AGENTS.factory.md');
  const result = git('commit', '-qm', 'rules');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Protected files changed/);
});
