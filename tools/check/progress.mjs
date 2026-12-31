// Only the summary counts. Test names can contain words like "pass 90 seconds".
export function passed(output) {
  const summary = /^(?:#|ℹ) pass (\d+)\r?$/m.exec(output);
  if (!summary) throw new Error('Missing pass count in the Node test summary');
  return Number(summary[1]);
}

// What a page says of its game, or nothing when it is loading, or stuck.
const state = (page) => page.evaluate(() => ({
  real: window.__check.real, ticks: window.__check.ticks ?? 0, frames: window.__check.frames,
  at: window.__S?.pred?.origin.map(Math.round), phase: window.__check.match?.phase,
}));
const told = ({ real, ticks, frames, at, phase }) => [...(real ? ['in real time'] : [`tick ${ticks}`, `frame ${frames}`]), at && `at ${at}`, phase].filter(Boolean).join(', ');

// Give a slow game time to finish. A page that no longer answers cannot stop the clock watching it.
// pages: the page of the game, or what lists those that are open: a scenario may play in another one than the first.
// A game in real time moves by itself, even if the scenario is stuck: that it answers counts as progress, but not for ever.
export async function whileMoving(played, pages, seconds) {
  const ms = seconds * 1000, open = typeof pages === 'function' ? pages : () => [pages], seen = new Map(); // page -> { reading, last, where }
  let deadline, late, poll, done = false, patient = true;
  const stalled = new Promise((_, reject) => {
    const stop = () => reject(new Error(`no game progress for ${seconds} s: ${[...seen.values()].map((p, i) => (i ? `page ${i + 1}: ` : '') + p.where).join('; ') || 'no page'}`));
    deadline = setTimeout(stop, ms);
    late = setTimeout(() => { patient = false; }, 3 * ms);
    const look = async (page) => {
      if (!seen.has(page)) seen.set(page, { reading: false, last: 0, where: 'the page has not answered' });
      const p = seen.get(page);
      if (p.reading) return;
      p.reading = true;
      try {
        const now = await state(page);
        if (done) return;
        p.where = told(now);
        // A new visit can start again at tick zero. Drawing the same game state is not progress.
        if (now.real ? patient : now.ticks !== p.last) {
          p.last = now.ticks;
          clearTimeout(deadline);
          deadline = setTimeout(stop, ms);
        }
      } catch {
        // A navigation can interrupt the reading. The deadline stays in force.
      } finally { p.reading = false; }
    };
    poll = setInterval(() => { for (const page of open()) look(page); }, Math.min(5000, ms / 4));
  });
  try { return await Promise.race([played, stalled]); }
  finally { done = true; clearInterval(poll); clearTimeout(deadline); clearTimeout(late); }
}
