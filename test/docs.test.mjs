// The files the agents work from: the tasks of docs/progress/ have the form tools/progress.mjs reads, CLAUDE.md stays short.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DOMAINS, FOLDER, PRIORITIES, STATUSES, next, parseTask, readTasks } from '../tools/progress.mjs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('each task of the backlog has its fields, with values that exist, and its sections', () => {
  const tasks = readTasks();
  assert.ok(tasks.length > 0);
  for (const t of tasks) {
    const say = (what) => `docs/progress/${t.name}.md: ${what}`;
    assert.match(t.name, /^[a-z0-9]+(-[a-z0-9]+)*$/, say('name'));
    assert.ok(t.title?.length > 5, say('title'));
    assert.ok(STATUSES.includes(t.status), say(`status "${t.status}"`));
    assert.ok(PRIORITIES.includes(t.priority), say(`priority "${t.priority}"`));
    assert.ok(t.domain in DOMAINS, say(`domain "${t.domain}"`));
    assert.ok(['yes', 'no'].includes(t.gpu), say(`gpu "${t.gpu}"`));
    assert.match(t.assignee ?? '', /^(none|[\w-]+)$/, say('assignee'));
    assert.ok(t.files, say('files'));
    for (const section of ['What the player will see', 'Done when', 'Where it stands']) assert.ok(t.sections.includes(section), say(`section "${section}"`));
    if (t.status === 'in-progress') assert.notEqual(t.assignee, 'none', say('in progress, so somebody has it'));
    if (t.status === 'done') {
      assert.match(t.merged ?? '', /^\d{4}-\d\d-\d\d$/, say('merged'));
      assert.ok(t.sections.includes('Proof'), say('section "Proof"'));
    }
  }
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
    done('v', 'bugs', '2026-12-29'), done('w', 'graphics', '2026-12-28'), done('x', 'gameplay', '2026-12-27'), done('y', 'story', '2026-12-30'), done('z', 'performance', '2026-12-31'),
  ];
  assert.deepEqual(next(tasks).due, ['graphics']);
  assert.deepEqual(next(tasks).free.map((t) => t.name), ['c', 'b', 'a']);
  assert.deepEqual(next(tasks, true).free.map((t) => t.name), ['c', 'b', 'a', 'd']);
  assert.equal(next(tasks).ask, true);
  assert.equal(next([...tasks, task('check-1', { status: 'check-utilisateur' })]).ask, false);
  assert.throws(() => parseTask('x', '# no fields'), /no fields/);
});

test('CLAUDE.md is short enough to be read, and gives the rules of AGENTS.md', () => {
  const text = read('CLAUDE.md');
  assert.ok(text.split('\n').length < 150, 'under 150 lines');
  assert.match(text, /^@AGENTS\.md$/m);
});

test('the documents that CLAUDE.md, the loop and the agents send to exist', () => {
  const from = ['CLAUDE.md', 'docs/LOOP.md', 'docs/CONTRIBUTING.md', 'docs/progress/README.md', ...fs.readdirSync(new URL('../.claude/agents/', import.meta.url)).map((f) => `.claude/agents/${f}`)];
  const later = new Set(['docs/GRAPHICS.md']); // comes with docs/progress/new-version.md: empty this list then
  for (const file of from) for (const [, target] of read(file).matchAll(/`(docs\/[\w/-]+\.md)`/g)) if (!later.has(target)) assert.ok(fs.existsSync(new URL(`../${target}`, import.meta.url)), `${file} sends to ${target}`);
});
