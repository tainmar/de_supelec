// The backlog of docs/progress/, one file per task:  node tools/progress.mjs [--gpu]
// Says what is in progress, what waits for an answer, and what to take next. --gpu: on the machine with the big graphics
// card, also the tasks that need it. The rules are in docs/LOOP.md, the form of the files in docs/progress/README.md.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const FOLDER = new URL('../docs/progress/', import.meta.url);
export const STATUSES = ['ready', 'in-progress', 'blocked', 'check-utilisateur', 'done'], PRIORITIES = ['P1', 'P2', 'P3'];
// Which of the three kinds of cycles each domain counts for.
export const DOMAINS = { gameplay: 'gameplay or content', story: 'gameplay or content', graphics: 'graphics', interface: 'graphics', performance: 'bugs or performance', bugs: 'bugs or performance', harness: 'bugs or performance' };
const KINDS = [...new Set(Object.values(DOMAINS))];

// The fields at the top of a file and the titles of its sections.
export function parseTask(name, text) {
  const head = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!head) throw new Error(`${name}: no fields between two lines of ---`);
  const fields = Object.fromEntries(head[1].split('\n').map((line) => { const at = line.indexOf(':'); return [line.slice(0, at).trim(), line.slice(at + 1).trim()]; }));
  return { name, ...fields, sections: [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]) };
}
export const readTasks = (folder = FOLDER) => fs.readdirSync(folder).filter((f) => f.endsWith('.md') && f !== 'README.md').sort().map((f) => parseTask(f.slice(0, -3), fs.readFileSync(new URL(f, folder), 'utf8')));

// What comes next: tasks in the order to take them, the kind of cycle that is due, whether to ask the user.
export function next(tasks, gpu = false) {
  const done = tasks.filter((t) => t.status === 'done').sort((a, b) => (a.merged < b.merged ? -1 : 1));
  const recent = done.slice(done.length - done.length % 3).map((t) => DOMAINS[t.domain]), due = KINDS.filter((k) => !recent.includes(k));
  const free = tasks.filter((t) => t.status === 'ready' && t.assignee === 'none' && (gpu || t.gpu === 'no'));
  const rank = (t) => [PRIORITIES.indexOf(t.priority), t.gpu === 'yes' ? 0 : 1, due.includes(DOMAINS[t.domain]) ? 0 : 1].join('');
  return {
    due, free: free.sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0)),
    ask: Math.floor(done.length / 5) > tasks.filter((t) => /^check-\d+$/.test(t.name)).length,
    few: tasks.filter((t) => t.status === 'ready' && t.gpu === 'no').length < 5,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const tasks = readTasks(), { due, free, ask, few } = next(tasks, process.argv.includes('--gpu'));
  const show = (title, list) => { if (list.length) console.log(`\n${title}\n${list.map((t) => `  ${t.priority}  ${t.name.padEnd(28)} ${t.domain.padEnd(12)}${t.gpu === 'yes' ? 'gpu  ' : '     '}${t.title}${t.assignee === 'none' ? '' : ` (${t.assignee})`}`).join('\n')}`); };
  const of = (status) => tasks.filter((t) => t.status === status);
  console.log(`${of('done').length} done. Next cycle: ${due.join(', or ')}.`);
  if (ask) console.log('Five more tasks are merged: write the next check-utilisateur, docs/progress/check-<number>.md.');
  if (few) console.log('Fewer than five ready tasks without the graphics card: play the whole game and write new ones.');
  show('In progress', of('in-progress'));
  show('Waiting for an answer', of('check-utilisateur'));
  show('To take, in this order (a task with an open pull request is taken)', free);
  show('Blocked', of('blocked'));
}
