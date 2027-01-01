// The files the agents work from: the tasks of docs/progress/ have the form tools/progress.mjs reads, CLAUDE.md stays short.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FOLDER, faults, next, parseTask, readTasks, taking } from '../tools/progress.mjs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('each task of the backlog has its fields, with values that exist, and its sections', () => {
  const tasks = readTasks();
  assert.ok(tasks.length > 0);
  assert.deepEqual(tasks.flatMap((t) => faults(t, tasks).map((what) => `docs/progress/${t.name}.md: ${what}`)), []);
});

test('the pictures of the backlog stay small', () => {
  const folder = new URL('img/', FOLDER);
  for (const f of fs.existsSync(folder) ? fs.readdirSync(folder) : []) assert.ok(f.endsWith('.webp') && fs.statSync(new URL(f, folder)).size < 300_000, `docs/progress/img/${f}: WebP, under 300 KB`);
});

test('what comes next: by priority, then the kind of cycle that is due', () => {
  const task = (name, fields) => ({ name, status: 'ready', priority: 'P2', domain: 'bugs', gpu: 'no', assignee: 'none', ...fields });
  const done = (name, domain, merged) => task(name, { status: 'done', domain, merged });
  const tasks = [
    task('a'), task('b', { domain: 'graphics' }), task('c', { priority: 'P1', domain: 'story' }), task('d', { gpu: 'yes', priority: 'P3' }), task('e', { assignee: 'somebody' }), task('f', { status: 'blocked' }),
    done('v', 'bugs', '2026-12-29 10:00'), done('w', 'graphics', '2026-12-28 10:00'), done('x', 'gameplay', '2026-12-27 10:00'), done('z', 'story', '2026-12-31 09:10'), done('y', 'performance', '2026-12-31 18:40'),
  ];
  assert.deepEqual(next(tasks).due, ['graphics']);
  assert.deepEqual(next(tasks).free.map((t) => t.name), ['c', 'b', 'a']);
  assert.deepEqual(next(tasks, true).free.map((t) => t.name), ['c', 'b', 'a', 'd']);
  assert.equal(next(tasks).ask, true);
  assert.equal(next([...tasks, task('check-1', { status: 'check-utilisateur', asked: '2026-12-31 19:00' })]).ask, false);
  const after = ['1', '2', '3', '4', '5'].map((i) => done('later' + i, 'bugs', `2027-01-0${i} 10:00`)), check = task('check-1', { status: 'done', merged: '2027-01-01 09:00', asked: '2026-12-31 19:00' });
  assert.equal(next([...tasks, check, ...after.slice(0, 3)]).ask, false, 'five since the last time, however many there were before');
  assert.equal(next([...tasks, check, ...after]).ask, true);
});

test('a task that an open pull request names is taken, before its file says so', () => {
  const mine = ['after-a-cut', 'phone-quests', 'south-sign', 'far-sign', 'paths', 'free'].map((name) => ({ name, status: 'ready', priority: 'P2', domain: 'bugs', gpu: 'no', assignee: 'none', files: name === 'free' || name === 'paths' ? 'maps/' : `client/${name}.js` }));
  const pull = (number, title, branch, body = '') => ({ what: `pull request ${number}`, title, branch, body });
  const { free, wait } = next(mine, false, [
    pull(188, 'after-a-cut', 'claude/project-thread-n5e9sn'), pull(111, 'Quests', 'phone-quests'), pull(137, 'south-sign: the letters', 'x'),
    pull(140, 'The way', 'y', 'Takes `docs/progress/paths.md`.'), pull(141, 'not-far-sign', 'so-far-sign-2', 'Nothing of far-sign, which is free'),
  ]);
  assert.deepEqual(free.map((t) => t.name), ['far-sign']);
  assert.deepEqual([...wait].map(([t, why]) => [t.name, why]), [['after-a-cut', ['taken by pull request 188']], ['phone-quests', ['taken by pull request 111']], ['south-sign', ['taken by pull request 137']], ['paths', ['taken by pull request 140']], ['free', ['same files as paths']]]);
});

test('an issue takes a task for whoever is assigned to it, and only then', () => {
  const tasks = ['mine', 'wished', 'pulled'].map((name) => ({ name, status: 'ready', priority: 'P2', domain: 'bugs', gpu: 'no', assignee: 'none', files: `client/${name}.js` }));
  const issue = (number, name, logins, more) => ({ number, title: `${name}: what it is about`, body: null, assignees: logins.map((login) => ({ login })), ...more });
  const { free, wait } = next(tasks, false, taking([issue(201, 'mine', ['somebody']), issue(202, 'wished', []), issue(203, 'pulled', ['somebody'], { pull_request: {} })]));
  assert.deepEqual(free.map((t) => t.name), ['wished', 'pulled'], 'an issue of a stranger reserves nothing, and a pull request is not an issue');
  assert.deepEqual([...wait].map(([t, why]) => [t.name, why]), [['mine', ['taken by issue 201 (somebody)']]]);
});

test('what has to wait is not offered: a task before it, or the same files as one in progress', () => {
  const task = (name, fields) => ({ name, status: 'ready', priority: 'P2', domain: 'bugs', gpu: 'no', assignee: 'none', files: `client/${name}.js`, ...fields });
  const tasks = [
    task('large', { status: 'in-progress', assignee: 'somebody', files: 'client/render/, maps/' }), task('over', { status: 'done', merged: '2026-12-31 10:00' }),
    task('free'), task('later', { after: 'over, large' }), task('now', { after: 'over' }), task('beside', { files: 'client/main.js, client/render/world.js' }),
  ];
  const { free, wait } = next(tasks);
  assert.deepEqual(free.map((t) => t.name), ['free', 'now']);
  assert.deepEqual([...wait].map(([t, why]) => `${t.name}: ${why}`), ['later: after large', 'beside: same files as large']);
});

test('a task that is badly written is named, instead of vanishing', () => {
  const text = (fields) => `---\n${Object.entries({ title: 'A task to do', status: 'ready', priority: 'P1', domain: 'bugs', gpu: 'no', assignee: 'none', files: 'client/main.js', ...fields }).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n## What the player will see\n\n## Done when\n\n## Where it stands\n`;
  const of = (raw) => { const t = parseTask('x', raw); return faults(t, [t]); };
  assert.deepEqual(of(text({})), []);
  assert.deepEqual(of('\uFEFF' + text({}).replaceAll('\n', '\r\n')), [], 'written on Windows');
  assert.deepEqual(of(''), ['no fields between two lines of ---']);
  assert.deepEqual(of(text({ status: 'todo' })), ['status "todo"']);
  assert.deepEqual(of(text({ gpu: null, domain: null })), ['domain "undefined"', 'gpu "undefined"']);
  assert.deepEqual(of(text({ after: 'nothing' })), ['after "nothing": no such task']);
  assert.equal(of(text({ status: 'done' })).length, 2, 'proof, and when it was merged');
});

test('CLAUDE.md is short enough to be read, and gives the rules of AGENTS.md', () => {
  const text = read('CLAUDE.md');
  assert.ok(text.split('\n').length < 150, 'under 150 lines');
  assert.match(text, /^@AGENTS\.md$/m);
});

test('the documents that CLAUDE.md, the loop and the agents send to exist', () => {
  const from = ['CLAUDE.md', 'docs/LOOP.md', 'docs/CONTRIBUTING.md', 'docs/progress/README.md', ...fs.readdirSync(new URL('../.claude/agents/', import.meta.url)).map((f) => `.claude/agents/${f}`)];
  const later = new Set(); // named in the documentation, and still to come
  for (const file of from) for (const [, target] of read(file).matchAll(/`(docs\/[\w/-]+\.md)`/g)) if (!later.has(target)) assert.ok(fs.existsSync(new URL(`../${target}`, import.meta.url)), `${file} sends to ${target}`);
});
