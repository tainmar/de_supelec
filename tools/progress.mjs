// The backlog of docs/progress/, one file per task:  node tools/progress.mjs [--gpu]
// Says what is in progress, what waits for an answer, and what to take next, after a look at the open pull requests. --gpu: on the machine with the big graphics
// card, also the tasks that need it. The rules are in docs/LOOP.md, the form of the files in docs/progress/README.md.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const FOLDER = new URL('../docs/progress/', import.meta.url);
export const STATUSES = ['ready', 'in-progress', 'blocked', 'check-utilisateur', 'done'], PRIORITIES = ['P1', 'P2', 'P3'];
// Which of the three kinds of cycles each domain counts for.
export const DOMAINS = { gameplay: 'gameplay or content', story: 'gameplay or content', graphics: 'graphics', interface: 'graphics', performance: 'bugs or performance', bugs: 'bugs or performance', harness: 'bugs or performance' };
const KINDS = [...new Set(Object.values(DOMAINS))];
const CHECK = /^check-\d+$/, DATE = /^\d{4}-\d\d-\d\d \d\d:\d\d$/;

// The fields at the top of a file and the titles of its sections.
export function parseTask(name, raw) {
  const text = raw.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n'), head = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!head) return { name, sections: [] }; // faults() says so
  const fields = Object.fromEntries(head[1].split('\n').map((line) => { const at = line.indexOf(':'); return [line.slice(0, at).trim(), line.slice(at + 1).trim()]; }));
  return { name, ...fields, sections: [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]) };
}
export const readTasks = (folder = FOLDER) => fs.readdirSync(folder).filter((f) => f.endsWith('.md') && f !== 'README.md').sort().map((f) => parseTask(f.slice(0, -3), fs.readFileSync(new URL(f, folder), 'utf8')));

const list = (text) => (text ?? '').split(',').map((x) => x.trim()).filter(Boolean);
// What is wrong in the form of a task, against docs/progress/README.md. Without it a task would vanish from the list in silence.
export function faults(t, tasks) {
  if (!t.title && !t.status) return ['no fields between two lines of ---'];
  const wrong = [], must = (good, what) => { if (!good) wrong.push(what); };
  must(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.name), 'name');
  must(t.title?.length > 5, 'title');
  must(STATUSES.includes(t.status), `status "${t.status}"`);
  must(PRIORITIES.includes(t.priority), `priority "${t.priority}"`);
  must(Object.hasOwn(DOMAINS, t.domain ?? ''), `domain "${t.domain}"`);
  must(['yes', 'no'].includes(t.gpu), `gpu "${t.gpu}"`);
  must(/^(none|[\w-]+)$/.test(t.assignee ?? ''), 'assignee');
  must(t.files, 'files');
  for (const other of list(t.after)) must(tasks.some((o) => o.name === other), `after "${other}": no such task`);
  for (const section of ['What the player will see', 'Done when', 'Where it stands', ...(t.status === 'done' ? ['Proof'] : [])]) must(t.sections.includes(section), `section "${section}"`);
  if (t.status === 'done') must(DATE.test(t.merged ?? ''), 'merged: the date and the time, 2026-12-31 18:05');
  if (CHECK.test(t.name)) must(DATE.test(t.asked ?? ''), 'asked: the date and the time, 2026-12-31 18:05');
  if (t.status === 'in-progress') must(t.assignee !== 'none', 'assignee: who has it');
  return wrong;
}

// Two tasks that change the same file, or a folder of one that holds a file of the other.
export function clash(a, b) {
  return list(a.files).some((f) => list(b.files).some((g) => f === g || (f.endsWith('/') && g.startsWith(f)) || (g.endsWith('/') && f.startsWith(g))));
}

// The open issues that somebody is assigned to, and the open pull requests to main: a task that one of them names is taken, and its
// file does not say so. Anybody can open an issue here, but only collaborators can assign one. The repository is public, no account
// is needed. null: GitHub did not answer.
export async function openWork() {
  const ask = async (what) => {
    const r = await fetch(`https://api.github.com/repos/tainmar/de_supelec/${what}&state=open&per_page=100`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`GitHub: ${r.status}`);
    return r.json();
  };
  try {
    const [issues, pulls] = await Promise.all([ask('issues?assignee=*'), ask('pulls?base=main')]);
    return [...taking(issues), ...pulls.map(({ number, title, head, body }) => ({ what: `pull request ${number}`, title, branch: head.ref, body: body ?? '' }))];
  } catch { return null; }
}
// GitHub lists the pull requests among the issues.
export const taking = (issues) => issues.filter((i) => !i.pull_request && i.assignees.length).map(({ number, title, body, assignees }) => ({ what: `issue ${number} (${assignees.map((a) => a.login).join(', ')})`, title, branch: '', body: body ?? '' }));
const named = ({ title, branch, body }, name) => body.includes(`docs/progress/${name}.md`) || `${title} ${branch}`.split(/[^\w-]+/).includes(name);

// What comes next: tasks in the order to take them, the kind of cycle that is due, whether to ask the user.
export function next(tasks, gpu = false, work = []) {
  const done = tasks.filter((t) => t.status === 'done').sort((a, b) => (a.merged < b.merged ? -1 : 1));
  const recent = done.slice(done.length - done.length % 3).map((t) => DOMAINS[t.domain]), due = KINDS.filter((k) => !recent.includes(k));
  const asked = tasks.filter((t) => CHECK.test(t.name)).map((t) => t.asked ?? '').sort().at(-1) ?? ''; // when the user was asked for the last time
  const over = new Set(done.map((t) => t.name));
  const open = tasks.filter((t) => t.status === 'ready' && t.assignee === 'none' && (gpu || t.gpu === 'no'));
  const taken = new Map(tasks.map((t) => [t, work.filter((w) => named(w, t.name)).map((w) => `taken by ${w.what}`)]));
  const busy = tasks.filter((t) => t.status === 'in-progress' || (t.status === 'ready' && taken.get(t).length));
  // why each one has to wait: somebody has it, a task before it, or one in progress on the same files
  const wait = new Map(open.map((t) => [t, taken.get(t).length ? taken.get(t) : [...list(t.after).filter((a) => !over.has(a)).map((a) => `after ${a}`), ...busy.filter((b) => !list(t.after).includes(b.name) && clash(t, b)).map((b) => `same files as ${b.name}`)]]).filter(([, why]) => why.length));
  const free = open.filter((t) => !wait.has(t));
  const rank = (t) => [PRIORITIES.indexOf(t.priority), t.gpu === 'yes' ? 0 : 1, due.includes(DOMAINS[t.domain]) ? 0 : 1].join('');
  return {
    due, wait, free: free.sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0)),
    ask: done.filter((t) => t.merged > asked).length >= 5,
    few: free.filter((t) => t.gpu === 'no').length < 5,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const tasks = readTasks(), work = await openWork(), { due, free, wait, ask, few } = next(tasks, process.argv.includes('--gpu'), work ?? []);
  const broken = tasks.flatMap((t) => faults(t, tasks).map((what) => `  docs/progress/${t.name}.md: ${what}`));
  if (broken.length) { console.error(`These tasks cannot be read as they are. Correct them first (docs/progress/README.md):\n${broken.join('\n')}`); process.exit(1); }
  const show = (title, list) => { if (list.length) console.log(`\n${title}\n${list.map((t) => `  ${t.priority}  ${t.name.padEnd(28)} ${t.domain.padEnd(12)}${t.gpu === 'yes' ? 'gpu  ' : '     '}${t.title}${t.assignee === 'none' ? '' : ` (${t.assignee})`}`).join('\n')}`); };
  const of = (status) => tasks.filter((t) => t.status === status);
  console.log(`${of('done').length} done. Next cycle: ${due.join(', or ')}.`);
  if (ask) console.log('Five more tasks are merged: write the next check-utilisateur, docs/progress/check-<number>.md.');
  if (few) console.log('Fewer than five tasks to take without the graphics card: play the whole game and write new ones, or help those in progress to end (docs/LOOP.md).');
  show('In progress', of('in-progress'));
  show('Waiting for an answer', of('check-utilisateur'));
  show(work ? 'To take, in this order' : 'To take, in this order. GitHub did not answer: first look at the open issues and pull requests, a task that has one is taken', free);
  if (wait.size) console.log(`\nReady, but taken or for later\n${[...wait].map(([t, why]) => `  ${t.priority}  ${t.name.padEnd(28)} ${why.join(', ')}`).join('\n')}`);
  show('Blocked', of('blocked'));
}
