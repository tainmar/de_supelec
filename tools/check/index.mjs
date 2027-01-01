// Everything that can be verified without a human nor a graphics card:  npm run check
//   build, lint, tests, bots over the maps, scenarios played on an emulated phone, eleven views, budgets.
//   -- --only views,scenarios   some of the steps       -- --only scenarios:door   one scenario
//   -- --against origin/main    also compares the eleven views with another commit, drawn on this same computer
//   -- --gpu                    draws with the graphics card: faster, same result
//   -- --cpu                    on a Mac, plays the scenarios with the processor too, as on Linux
//   -- --heavy                  the long version, for the machine with the big graphics card
// The report, with its pictures, is in target/check/index.html. What it does not see: a real phone, the sound, the fun.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, SHARE, Phone, launch, startServer } from './browser.mjs';
import { compare } from './compare.mjs';
import { explore } from './explore.mjs';
import { passed, whileMoving } from './progress.mjs';
import { OPTIONS, SCENARIOS as otherScenarios } from './scenarios.mjs';
import { furniture } from './furniture.mjs';
import { VIEWS, takeViews } from './views.mjs';

const args = process.argv.slice(2), flag = (name) => args.includes('--' + name), value = (name) => (flag(name) ? args[args.indexOf('--' + name) + 1] : null);
const HEAVY = flag('heavy'), GPU = flag('gpu') || HEAVY, OUT = path.join(ROOT, 'target/check'), CORES = os.availableParallelism();
// The processor of a Mac drew a played phone at about 3 pictures a second, and some scenarios played in real time failed:
// the page missed the server and showed « Reconnexion… » with the network up. A Mac has a graphics chip that Chrome draws
// with, so they are played with it there; --cpu goes back to the processor, for a Mac without one, such as a virtual
// machine. The views stay drawn by the processor, to be compared with those of any other computer, and so the number of
// browsers open together stays that of the processor.
const PLAYED_GPU = GPU || (process.platform === 'darwin' && !flag('cpu'));
const only = value('only')?.split(',') ?? null, wanted = (step) => !only || only.some((o) => o.split(':')[0] === step);
const BUDGETS = JSON.parse(fs.readFileSync(new URL('./budgets.json', import.meta.url), 'utf8'));
process.setMaxListeners(100); // each server started is stopped with this program
const report = { commit: '', when: new Date().toISOString(), gpu: GPU, steps: [], budgets: [], views: {}, pictures: [], notes: [] };

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// Runs a step, says how it went, and never stops the others.
async function step(name, run) {
  const began = Date.now();
  let error = null, told;
  try { told = await run(); } catch (e) { error = e.message || String(e); }
  const seconds = (Date.now() - began) / 1000;
  report.steps.push({ name, ok: !error, seconds, error, told });
  console.log(`${error ? '✖' : '✔'} ${name} (${seconds.toFixed(0)} s)${told ? ' ' + told : ''}${error ? '\n' + error.replace(/^/gm, '    ') : ''}`);
  return !error;
}
function command(program, list) {
  return new Promise((ok, no) => {
    const said = [], p = spawn(program, list, { cwd: ROOT, env: { ...process.env, CARGO_TARGET_DIR: path.join(ROOT, 'target') } });
    for (const out of [p.stdout, p.stderr]) out.on('data', (d) => said.push(d));
    p.on('error', no);
    p.on('exit', (code) => { const text = Buffer.concat(said).toString(); if (code) no(new Error(text.split('\n').slice(-60).join('\n'))); else ok(text); });
  });
}
// So many at once.
async function pool(size, list, run) {
  const left = [...list];
  await Promise.all(Array.from({ length: size }, async () => { while (left.length) await run(left.shift()); }));
}

function sources(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? sources(path.join(dir, f.name)) : /\.m?js$/.test(f.name) ? [path.join(dir, f.name)] : []));
}
const lint = () => step('every script can be read', () => pool(Math.min(8, CORES), ['client', 'shared', 'places', 'test', 'tools'].flatMap(sources), (f) => command('node', ['--check', f])));

async function code() {
  if (!wanted('code')) return false;
  await Promise.all([lint(), step('rust is formatted', () => command('cargo', ['fmt', '--check']))]);
  await step('rust has no warning', async () => { await command('cargo', ['clippy', '--all-targets', '--locked', '--', '-D', 'warnings']); });
  return step('the tests are built', async () => { await command('cargo', ['test', '--locked', '--no-run']); });
}

async function tests(built) {
  if (!wanted('code')) return;
  if (built) {
    await step('tests in rust', async () => `${[...(await command('cargo', ['test', '--locked'])).matchAll(/(\d+) passed/g)].reduce((a, m) => a + Number(m[1]), 0)} passed`);
    await step('tests in javascript', async () => {
      const files = fs.readdirSync(path.join(ROOT, 'test')).filter((f) => f.endsWith('.test.mjs')).map((f) => 'test/' + f);
      // As in npm test, leave the four WebSocket players alone during their ten seconds of real time.
      return `${passed(await command('node', ['--test', '--test-concurrency=1', ...files]))} passed`;
    });
  }
  await step('football in the browser is the one of the sources', async () => {
    const file = path.join(ROOT, 'client/football/match.wasm'), before = fs.readFileSync(file);
    await command('node', ['tools/football/build.mjs']);
    if (!before.equals(fs.readFileSync(file))) throw new Error('client/football/match.wasm has changed: commit it');
  });
}

async function bots() {
  if (!wanted('bots')) return;
  for (const [map, count, minutes] of HEAVY ? [['campus', 48, 480], ['ecole', 24, 240], ['residences', 24, 240], ['rennes', 24, 240]] : [['campus', 8, 30], ['ecole', 4, 15], ['residences', 4, 15], ['rennes', 4, 15]]) {
    await step(`bots walk over ${map}`, async () => {
      const r = await explore({ map, bots: count, minutes, seed: HEAVY ? Date.now() % 1e6 : 1, threads: Math.min(count, Math.max(1, Math.floor(CORES / 2))) });
      report.notes.push(...r.known.map((k) => `${map}, already known: ${k}`));
      if (r.found.length) throw new Error(`seed ${r.seed}\n` + r.found.slice(0, 30).map((f) => `${f.kind} at ${f.at} ${f.place && `(${f.place})`}: ${f.how}`).join('\n'));
      return `${r.places} places, ${r.hours.toFixed(1)} h of walking, ${r.km.toFixed(0)} km`;
    });
  }
}

// A browser for each: the pages of one browser wait for each other to draw. Only so many at once, first come, first served.
const places = Array.from({ length: Math.max(1, Math.min(8, Math.floor(CORES / (GPU ? 2 : SHARE)))) }, (_, i) => i), queue = [];
async function inTurn(run) {
  const place = places.shift() ?? await new Promise((ok) => { queue.push(ok); });
  try { return await run(place); } finally { if (queue.length) queue.shift()(place); else places.push(place); }
}

async function scenario(name, place) {
  const dir = path.join(OUT, 'scenarios'), file = (what) => path.join(dir, `${name}, ${what}.png`);
  fs.mkdirSync(dir, { recursive: true });
  await step(`played: ${name}`, async () => {
    const server = await startServer(), browser = await launch({ gpu: PLAYED_GPU, place }), notes = [];
    let phone;
    const shot = async (what, of = phone) => { await of.shot(file(what)); report.pictures.push(path.relative(OUT, file(what))); };
    try {
      phone = await Phone.open(browser, server, OPTIONS[name]);
      const played = SCENARIOS[name](phone, { gpu: GPU, shot, note: (t) => notes.push(t), tell: (what, v) => { report.measured[what] = Math.max(report.measured[what] ?? 0, v); } });
      const heard = played.then(() => phone.page.evaluate(() => 0)); // all that the page has said until now
      await whileMoving(heard, () => browser.contexts().flatMap((c) => c.pages()), (PLAYED_GPU ? 90 : 600) * (HEAVY ? 4 : 1));
      const wrong = [...phone.problems, ...server.said];
      if (wrong.length) throw new Error('the scenario went well, but the page or the server complained:\n' + wrong.join('\n'));
    } catch (e) {
      // The network scenarios play in a second page. The first can still be in the lobby.
      const others = browser.contexts().flatMap((c) => c.pages()).filter((p) => p !== phone?.page);
      // The failed page itself may be stuck, including the frame that would show what went wrong.
      if (phone) await Promise.race([
        Promise.allSettled([
          phone.frames(1, 16, { drawn: true }).then(() => shot('failure')),
          ...others.map(async (p, i) => {
            const pathOfPicture = file('failure on page ' + (i + 2));
            await p.screenshot({ path: pathOfPicture, timeout: 4500 });
            report.pictures.push(path.relative(OUT, pathOfPicture));
          }),
        ]),
        new Promise((resolve) => setTimeout(resolve, 5000).unref()),
      ]);
      if (notes.length) e.message += '\n' + notes.join(', '); // what it had seen until then
      throw e;
    } finally {
      await browser.close();
      server.stop();
    }
    return notes.join(', ');
  });
}
report.measured = {};

async function views(root, dir, options = {}) {
  // two pages, each with half of the views: the same halves on every computer, for the same people in them
  const half = Math.ceil(VIEWS.length / 2);
  const done = await Promise.all([VIEWS.slice(0, half), VIEWS.slice(half)].map((part) => inTurn(async (place) => {
    const server = await startServer({ root }), browser = await launch({ gpu: GPU, place });
    try { return await takeViews(browser, server, dir, { ...options, views: part }); } finally { await browser.close(); server.stop(); }
  })));
  return { views: Object.assign({}, ...done.map((d) => d.views)), bytes: done[0].bytes, requests: done[0].requests, problems: done.flatMap((d) => d.problems) };
}

const SCENARIOS = { ...otherScenarios, furniture };
const LONG = ['places', 'quality', 'football', 'relais', 'duel', 'mirror']; // played first: nobody waits for them at the end
const buildServer = async () => (wanted('scenarios') || wanted('views')) && step('the server is built', async () => { await command('cargo', ['build', '--release', '--locked', '-p', 'server']); return (await command('target/release/server', ['--compress'])).trim(); });
async function onThePhone() {
  const asked = only?.filter((o) => o.startsWith('scenarios:')).map((o) => o.split(':')[1]) ?? [];
  const names = !wanted('scenarios') ? [] : asked.length ? asked : [...LONG, ...Object.keys(SCENARIOS).filter((name) => !LONG.includes(name))];
  await Promise.all([wanted('views') && allViews(), ...names.map((name) => inTurn((place) => scenario(name, place)))]);
}

async function allViews() {
  await step('the eleven views', async () => {
    const r = await views(ROOT, path.join(OUT, 'views'));
    report.views = r.views;
    for (const k of ['draws', 'triangles', 'passes', 'textures', 'buffers', 'programs']) report.measured[k] = Math.max(report.measured[k] ?? 0, ...Object.values(r.views).map((v) => v[k]));
    for (const [k, v] of [['download', r.bytes], ['requests', r.requests]]) report.measured[k] = Math.max(report.measured[k] ?? 0, v);
    if (r.problems.length) throw new Error(r.problems.join('\n'));
  });
  if (HEAVY) await step('the eleven views in high quality', async () => {
    const r = await views(ROOT, path.join(OUT, 'high'), { quality: 'high', sharp: 2 });
    if (r.problems.length) throw new Error(r.problems.join('\n'));
  });
  if (value('against')) await step(`compared with ${value('against')}`, () => against(value('against')));
}

// The same views of another commit, drawn here and now: no picture to keep, and no difference between two computers.
async function against(ref) {
  const sha = (await command('git', ['rev-parse', ref])).trim(), base = path.join(OUT, 'base');
  await command('git', ['worktree', 'prune']);
  await command('git', ['worktree', 'add', '--detach', '--force', base, sha]);
  fs.cpSync('maps', path.join(base, 'maps'), { recursive: true, force: false }); // the server of now opens the maps added since as well
  const browser = await launch();
  try {
    const before = await views(base, path.join(OUT, 'views before'));
    const lines = [];
    for (const { name } of VIEWS) {
      const a = before.views[name], b = report.views[name], changed = await compare(browser, a.file, b.file, path.join(OUT, `change ${name}.png`));
      const more = (k) => (b[k] === a[k] ? '' : `, ${k} ${a[k]} → ${b[k]}`);
      report.views[name].before = { ...a, changed };
      if (changed > 0.001 || Math.abs(b.draws - a.draws) > a.draws * 0.02) lines.push(`${name}: ${(changed * 100).toFixed(1)} % of the picture${more('draws')}${more('triangles')}`);
    }
    return lines.length ? 'what changes, to look at in the report:\n    ' + lines.join('\n    ') : 'nothing changes';
  } finally { await browser.close(); await command('git', ['worktree', 'remove', '--force', base]); }
}

const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e4 ? `${Math.round(n / 1e3)} k` : String(n));
async function budgets() {
  if (!Object.keys(report.measured).length) return; // one scenario alone can go over a limit too
  await step('budgets of a phone', async () => {
    const over = [];
    for (const [name, b] of Object.entries(BUDGETS)) {
      const v = report.measured[name];
      if (!b.limit || v === undefined) continue;
      report.budgets.push({ name, value: v, ...b });
      if (v > b.limit) over.push(`${name}: ${short(v)}, the limit is ${short(b.limit)} ${b.unit}`);
    }
    if (over.length) throw new Error(over.join('\n'));
    return report.budgets.map((b) => `\n    ${b.name.padEnd(10)} ${short(b.value).padStart(8)}   limit ${short(b.limit).padStart(8)}   goal ${short(b.goal).padStart(8)}`).join('');
  });
}

function page() {
  const safe = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), link = (f) => encodeURI(path.isAbsolute(f) ? path.relative(OUT, f) : f);
  const picture = (f, caption) => `<figure><a href="${link(f)}"><img src="${link(f)}" loading="lazy"></a><figcaption>${safe(caption)}</figcaption></figure>`;
  const views = Object.entries(report.views).flatMap(([name, v]) => [
    ...(v.before ? [picture(v.before.file, `${name}, before: ${v.before.draws} draws, ${short(v.before.triangles)} triangles`)] : []),
    picture(v.file, `${name}: ${v.draws} draws, ${short(v.triangles)} triangles`),
    ...(v.before?.changed > 0.001 ? [picture(`change ${name}.png`, `${(v.before.changed * 100).toFixed(1)} % has changed`)] : []),
  ]);
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>de_supelec: check</title>
<style>body{font:15px system-ui;margin:24px;max-width:1500px}pre{white-space:pre-wrap;margin:4px 0 12px 24px;color:#a00}td,th{padding:2px 14px 2px 0;text-align:right}td:first-child{text-align:left}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:12px}img{width:100%}figure{margin:0}</style>
<h1>${report.steps.every((s) => s.ok) ? '✔ All is well' : '✖ Something is wrong'}</h1><p>${safe(report.commit)}, ${safe(report.when)}${report.gpu ? ', drawn by a graphics card' : PLAYED_GPU ? ', the views drawn by the processor, the scenarios by the graphics chip' : ', drawn by the processor'}</p>
${report.steps.map((s) => `<div>${s.ok ? '✔' : '✖'} ${safe(s.name)} <small>${s.seconds.toFixed(0)} s</small></div>${s.error ? `<pre>${safe(s.error)}</pre>` : ''}`).join('\n')}
${report.notes.map((n) => `<p>${safe(n)}</p>`).join('')}
<h2>Budgets of a phone</h2><table><tr><th></th><th>now</th><th>limit</th><th>goal</th></tr>${report.budgets.map((b) => `<tr><td>${b.unit}</td><td>${short(b.value)}</td><td>${short(b.limit)}</td><td>${short(b.goal)}</td></tr>`).join('')}</table>
<h2>The eleven views</h2><div class="g">${views.join('')}</div>
<h2>Scenarios</h2><div class="g">${report.pictures.map((f) => picture(f, path.basename(f, '.png'))).join('')}</div>`;
}

const began = Date.now();
report.commit = (await command('git', ['describe', '--always', '--dirty']).catch(() => '')).trim();
const everything = async () => {
  const [built, ready] = await Promise.all([code(), buildServer()]);
  await tests(built); // with nothing else going on: some of them play in real time, and a busy computer would make them fail
  await Promise.all([bots(), ready && onThePhone()]);
  await budgets();
  if (HEAVY) for (const [name, run] of Object.entries((await import('./heavy.mjs')).STEPS)) if (wanted(name)) await step(name, run);
};
if (HEAVY) await (await import('./heavy.mjs')).alone(everything); else await everything();
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
fs.writeFileSync(path.join(OUT, 'index.html'), page());
const failed = report.steps.filter((s) => !s.ok);
console.log(`\n${failed.length ? `✖ ${failed.length} of ${report.steps.length} steps failed: ${failed.map((s) => s.name).join(', ')}` : `✔ ${report.steps.length} steps, all is well`} (${((Date.now() - began) / 1000).toFixed(0)} s)\npictures and details: target/check/index.html`);
process.exit(failed.length ? 1 : 0);
