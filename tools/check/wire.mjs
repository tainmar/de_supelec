// A network between the page and the server, that can fail like the one of a phone.
import net from 'node:net';

export async function wire(url) {
  const pairs = new Set();
  let down = false, closed = false, held = null, { port } = new URL(url);
  const proxy = net.createServer((phone) => {
    if (down) { phone.destroy(); return; }
    if (closed) { waiting.add(phone); phone.on('error', () => {}); phone.on('close', () => waiting.delete(phone)); return; }
    join(phone);
  });
  const waiting = new Set();
  function join(phone) {
    const server = net.connect(Number(port), '127.0.0.1'), pair = { ends: [phone, server], silent: false };
    pairs.add(pair);
    for (const [from, to] of [[phone, server], [server, phone]]) {
      from.setNoDelay(true);
      from.on('data', (d) => { if (pair.silent) return; if (held) held.push(() => to.write(d)); else to.write(d); });
      from.on('error', () => {});
      from.on('close', () => { if (!pair.silent) to.destroy(); pairs.delete(pair); });
    }
  }
  await new Promise((ok) => proxy.listen(0, '127.0.0.1', ok));
  return {
    url: `http://127.0.0.1:${proxy.address().port}`,
    // The connections break, and no other one can be opened.
    cut() { down = true; for (const { ends } of pairs) for (const end of ends) end.destroy(); for (const phone of waiting) phone.destroy(); },
    // Nothing goes through any more, and nobody is told. New connections work, or wait for open() when it is closed.
    hush(close = false) { closed = close; for (const pair of pairs) pair.silent = true; },
    open() { closed = false; for (const phone of waiting) join(phone); waiting.clear(); },
    // Everything waits, then arrives at once.
    hold() { held ??= []; },
    release() { const all = held ?? []; held = null; for (const send of all) send(); },
    mend() { down = false; },
    // Another server from now on, for the connections to come.
    lead(url) { ({ port } = new URL(url)); },
    close() { this.cut(); proxy.close(); },
  };
}
