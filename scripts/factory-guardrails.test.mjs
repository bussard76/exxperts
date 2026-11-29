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

function pushHook(dir, local, branch, remote) {
  return spawnSync(join(dir, '.githooks/pre-push'), ['origin', 'unused'], {
    cwd: dir, encoding: 'utf8', input: `refs/heads/topic ${local} refs/heads/${branch} ${remote}\n`,
  });
}
const zero = '0'.repeat(40);
function commit(git, message) {
  const result = git('commit', '-qam', message);
  assert.equal(result.status, 0, result.stderr);
  return git('rev-parse', 'HEAD').stdout.trim();
}

test('pre-push gates the previous and local main branches and refuses missing remote objects', (t) => {
  const { dir, git } = repo(t);
  writeFileSync(join(dir, 'factory.config.json'), JSON.stringify({ project: { mainBranch: 'old' } }));
  git('add', 'factory.config.json');
  const base = commit(git, 'base');
  writeFileSync(join(dir, 'factory.config.json'), JSON.stringify({ project: { mainBranch: 'new' } }));
  const tip = commit(git, 'change');
  assert.notEqual(pushHook(dir, tip, 'old', base).status, 0);
  assert.notEqual(pushHook(dir, tip, 'new', base).status, 0);
  assert.match(pushHook(dir, tip, 'other', '1'.repeat(40)).stderr, /Fetch first/);
  assert.equal(pushHook(dir, zero, 'old', '1'.repeat(40)).status, 0);
});

test('unusable prior configuration falls back to main', (t) => {
  for (const previous of [null, '{', '{}', '{"project":{"mainBranch":""}}', '{"project":{"mainBranch":42}}', '{"project":{"mainBranch":"bad name"}}']) {
    const { dir, git } = repo(t);
    if (previous !== null) { writeFileSync(join(dir, 'factory.config.json'), previous); git('add', 'factory.config.json'); }
    writeFileSync(join(dir, 'factory.config.json'), '{}');
    writeFileSync(join(dir, 'code.js'), 'first\n'); git('add', 'code.js');
    const base = commit(git, 'base');
    writeFileSync(join(dir, 'factory.config.json'), '{"project":{"mainBranch":"new"}}');
    writeFileSync(join(dir, 'code.js'), 'second\n'); git('add', 'factory.config.json', 'code.js');
    const tip = commit(git, 'change');
    assert.notEqual(pushHook(dir, tip, 'main', base).status, 0, String(previous));
  }
});

test('new branches use local main and a review covers its ancestor but not later changes', (t) => {
  const { dir, git } = repo(t);
  writeFileSync(join(dir, 'factory.config.json'), '{"project":{"mainBranch":"trunk"}}');
  writeFileSync(join(dir, 'code.js'), 'first\n'); git('add', 'factory.config.json', 'code.js');
  const base = commit(git, 'base');
  writeFileSync(join(dir, 'code.js'), 'second\n');
  const reviewed = commit(git, 'change');
  assert.notEqual(pushHook(dir, reviewed, 'trunk', zero).status, 0);
  assert.equal(pushHook(dir, reviewed, 'main', zero).status, 0);
  mkdirSync(join(dir, 'docs/reviews'), { recursive: true });
  writeFileSync(join(dir, 'docs/reviews/pass.md'), `Verdict: pass\nReviewed commit: ${reviewed}\n`);
  git('add', 'docs/reviews/pass.md'); const tip = commit(git, 'review');
  assert.equal(pushHook(dir, tip, 'trunk', base).status, 0);
  writeFileSync(join(dir, 'code.js'), 'third\n'); const later = commit(git, 'later');
  assert.notEqual(pushHook(dir, later, 'trunk', base).status, 0);
});
