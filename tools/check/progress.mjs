// Only the summary counts. Test names can contain words like "pass 90 seconds".
export function passed(output) {
  const summary = /^(?:#|ℹ) pass (\d+)\r?$/m.exec(output);
  if (!summary) throw new Error('Missing pass count in the Node test summary');
  return Number(summary[1]);
}

// Give a slow game time to finish. A page that no longer answers cannot stop the clock watching it.
export async function whileMoving(played, page, seconds) {
  const ms = seconds * 1000;
  let deadline, poll, reading = false, done = false;
  const stalled = new Promise((_, reject) => {
    let last = 0, where = 'the page has not answered';
    const stop = () => reject(new Error(`no game progress for ${seconds} s: ${where}`));
    deadline = setTimeout(stop, ms);
    poll = setInterval(async () => {
      if (reading) return;
      reading = true;
      try {
        const { ticks, frames, at, phase } = await page.evaluate(() => ({
          ticks: window.__check.ticks ?? 0, frames: window.__check.frames,
          at: window.__S?.pred?.origin.map(Math.round), phase: window.__check.match?.phase,
        }));
        if (done) return;
        where = [`tick ${ticks}`, `frame ${frames}`, at && `at ${at}`, phase].filter(Boolean).join(', ');
        // A new visit can start again at tick zero. Drawing the same game state is not progress.
        if (ticks !== last) {
          last = ticks;
          clearTimeout(deadline);
          deadline = setTimeout(stop, ms);
        }
      } catch {
        // A navigation can interrupt the reading. The deadline stays in force.
      } finally { reading = false; }
    }, Math.min(5000, ms / 4));
  });
  try { return await Promise.race([played, stalled]); }
  finally { done = true; clearInterval(poll); clearTimeout(deadline); }
}
