// Players who touch nothing: away after a minute, out after five.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseMap } from '../shared/mapdata.js';
import { Room } from '../server/room.js';
import { Campus } from '../server/campus.js';
import { RULES, TICK_MS, CLOSE_IDLE } from '../shared/constants.js';

const load = (file) => parseMap(fs.readFileSync(new URL(`../maps/${file}.dsm`, import.meta.url)));
const socket = () => ({ readyState: 1, bufferedAmount: 0, msgs: [], closed: null, send(m) { this.msgs.push(JSON.parse(m)); }, close(code) { this.closed = code; } });
const seconds = (room, s) => { for (let i = 0; i < Math.round((s * 1000) / TICK_MS); i++) room.step(); };
const touch = (room, p) => room.onMessage(p, { t: 'input' });
// what the others see: the last list of players received
const awayFor = (ws, id) => ws.msgs.filter((m) => m.t === 'r').at(-1).l.find((r) => r[0] === id)?.[8];
const warnings = (ws) => ws.msgs.flatMap((m) => m.pev || []).filter((e) => e.e === 'idle').map((e) => e.s);

for (const [name, open] of [['a match', () => new Room('TEST1', load('de_supelec'))], ['the campus', () => new Campus('TEST2', load('campus'))]]) {
  test(`${name}: away after a minute without input, back at the first one, out after five`, () => {
    const room = open(), wa = socket(), wb = socket();
    const a = room.addPlayer(wa, 'Alice'), b = room.addPlayer(wb, 'Bob');
    room.setTeam(a, 'T');
    touch(room, a); touch(room, b);
    // Alice's page keeps sending commands and pings with nobody at the keyboard; Bob plays.
    let seq = 0;
    const wait = (s) => { for (let i = 0; i < s; i++) { touch(room, b); room.onMessage(a, { t: 'c', c: [[++seq, 0, 90, 0, 0, room.time]] }); room.onMessage(a, { t: 'ping', c: 1, rtt: 20 }); seconds(room, 1); } };
    wait(RULES.awayAfter - 2);
    assert.equal(awayFor(wb, a.id), 0);
    wait(3);
    assert.equal(awayFor(wb, a.id), 1);
    assert.equal(awayFor(wb, b.id), 0);
    touch(room, a);
    wait(1);
    assert.equal(awayFor(wb, a.id), 0);

    wait(RULES.idleKick - 3);
    assert.deepEqual(warnings(wa), [30, 20, 10]);
    assert.equal(wa.closed, null);
    wait(4);
    assert.equal(wa.closed, CLOSE_IDLE);
    assert.deepEqual([...room.players.values()], [b]);
    assert.ok(wb.msgs.some((m) => m.ev?.some((e) => e.k === 'idle' && e.n === 'Alice')));
    assert.deepEqual(warnings(wb), []);
    // what still arrives before the connection closes does nothing
    room.onMessage(a, { t: 'chat', m: 'fantôme' });
    room.onMessage(a, { t: 'talk', n: 1 });
    room.removePlayer(a.id);
    seconds(room, 1);
    assert.ok(!wb.msgs.some((m) => m.t === 'chat'));
    assert.ok(!wb.msgs.some((m) => m.ev?.some((e) => e.k === 'leave')));
  });
}

test('a page from before this rule, which reports no input, is never taken out', () => {
  const room = new Room('TEST3', load('de_supelec')), ws = socket(), p = room.addPlayer(ws, 'Alice');
  seconds(room, RULES.idleKick + 5);
  assert.equal(ws.closed, null);
  assert.equal(p.away, false);
});
