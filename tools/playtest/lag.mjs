// A slow network in front of the server: node lag.mjs <listen> <target> [oneWayMs] [jitterMs]
// One queue per direction on purpose: one timer per chunk would reorder bytes and corrupt downloads. Chromium's own
// throttling is no substitute, it does not slow the WebSocket down usefully.
import net from 'node:net';
const [listen, target, ms = 40, jitter = 10] = process.argv.slice(2).map(Number);
function pipe(from, to) {
  const q = [];
  let last = 0;
  const drain = () => {
    while (q.length && q[0].at <= Date.now()) { const { d } = q.shift(); if (d) to.write(d); else to.end(); }
    if (q.length) setTimeout(drain, Math.max(1, q[0].at - Date.now()));
  };
  const push = (d) => {
    last = Math.max(last, Date.now() + ms + Math.random() * jitter);
    q.push({ at: last, d });
    if (q.length === 1) setTimeout(drain, ms);
  };
  from.on('data', push);
  from.on('end', () => push(null));
  from.on('error', () => to.destroy());
}
net.createServer({ allowHalfOpen: true }, (c) => {
  const s = net.connect({ port: target, host: 'localhost', allowHalfOpen: true });
  c.setNoDelay(true); s.setNoDelay(true);
  pipe(c, s); pipe(s, c);
}).listen(listen);
