// The connection to a place of the server, which outlives the network. When it breaks, or when nothing arrives any more, another
// one takes over with the key that the server gave to this visit, and the same player goes on where they were
// (Room::come_back in crates/server, Live::come_back in crates/football-server).
import { CLOSE_AGAIN, CLOSE_IDLE, TICK_MS } from '../shared/constants.js';

const LOOK = 500;                       // ms between two looks at how things are
const SILENT = 3000;                    // ms without news before the player is told
const RENEW = 6000;                     // ms without news before another connection is tried. The first one may still speak again
const ASLEEP = 2000;                    // ms between two looks: it is the page that stopped, not the network
const ANSWER = 10000;                   // ms left to a new connection
const PAUSES = [0, 1000, 2000, 4000];   // ms before each new try; the last one again and again
const WORDS = 10;                       // written and not known to have arrived: more would not find room, see WORDS_WAITING in crates/server
const GIVE_UP = 90000;                  // ms: the server keeps a place 60 s from the moment it knows

// What happened to this player, in a snapshot. After a cut the server tells again what it cannot know to have arrived, with its tick:
// the page leaves out what it had in the snapshots up to tick. late: how long ago it was, in milliseconds.
export const newsOf = ({ pev = [], tk }, tick) => pev.filter((ev) => !(ev.tk <= tick)).map((ev) => ({ ev, late: ev.tk === undefined ? 0 : (tk - ev.tk) * TICK_MS }));

export class Link {
  // hello: the first message, which says where to go. on: { message(m, or an ArrayBuffer), lost(whether), over(code, gone) }.
  // over: for good, and not by leave(). gone: the server no longer knows this player.
  constructor(path, hello, on) {
    Object.assign(this, { path, on, key: null, code: null, lost: false, since: 0, tries: 0, due: 0, over: false, kept: [], number: 0 });
    this.ws = null;   // the connection in use
    this.next = null; // the one that may replace it
    this.heard = this.looked = performance.now();
    this.timer = setInterval(() => this.look(), LOOK);
    this.hurry = () => { this.due = 0; this.look(); };
    globalThis.addEventListener?.('online', this.hurry);
    this.dial(() => hello);
  }

  send(m) {
    if (this.ws?.readyState === 1) this.ws.send(m instanceof ArrayBuffer ? m : JSON.stringify(m));
  }

  // For what must arrive even if the network fails meanwhile, and only once: it has a number, the server says up to which one it
  // has heard, and does not listen twice to the same (Room::on_message in crates/server). False: too many words wait already.
  keep(m) {
    if ('k' in m) throw new Error(`${m.t}: « k » is the number of the message`);
    if (m.t === 'chat' && this.kept.filter((k) => k.m.t === 'chat').length >= WORDS) return false;
    this.kept = this.kept.filter((k) => k.m.t !== m.t || m.t === 'chat'); // of two choices, only the last one counts
    this.kept.push({ m: { ...m, k: ++this.number }, by: null });
    if (!this.lost) this.tell();
    return true;
  }

  // Says all that this connection has not been told yet.
  tell() {
    for (const k of this.kept) if (this.ws && k.by !== this.ws) { this.send(k.m); k.by = this.ws; }
  }

  arrived(number) { this.kept = this.kept.filter((k) => k.m.k > number); }

  // On purpose: the server is told, and nobody comes back.
  leave() {
    if (!this.stop()) return;
    this.ws?.close(); this.next?.close();
  }

  stop() {
    if (this.over) return false;
    this.over = true;
    clearInterval(this.timer);
    globalThis.removeEventListener?.('online', this.hurry);
    return true;
  }

  end(code, gone = false) {
    if (!this.stop()) return;
    this.ws?.close(); this.next?.close();
    this.on.over(code, gone);
  }

  dial(hello) {
    const ws = this.next = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${this.path}`);
    this.dialled = performance.now();
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(JSON.stringify(hello())); // as things are then, not as they were when it was dialled
    ws.onmessage = ({ data }) => this.hear(ws, data);
    ws.onclose = ({ code }) => this.closed(ws, code);
  }

  hear(ws, data) {
    if (this.over || (ws !== this.ws && ws !== this.next)) return;
    let m = data;
    if (typeof data === 'string') try { m = JSON.parse(data); } catch { return; }
    if (ws === this.next) {
      if (m.t === 'error' && this.key) { this.end(0, true); return; }
      if (m.t === 'welcome') {
        const before = this.ws;
        Object.assign(this, { ws, next: null, key: m.key ?? null, code: m.code });
        this.arrived(m.heard ?? 0);
        before?.close(CLOSE_AGAIN);
      }
    }
    this.heard = performance.now();
    if (this.lost && ws === this.ws) { this.lost = false; this.on.lost(false); }
    if (m.t === 'heard') this.arrived(m.k);
    this.on.message(m);
    if (ws === this.ws && !this.over) this.tell();
  }

  closed(ws, code) {
    if (this.over) return;
    if (ws === this.next) {
      this.next = null;
      if (this.key) this.again(); else this.end(code);
    } else if (ws === this.ws) {
      this.ws = null;
      if (!this.key || code === CLOSE_IDLE) { this.end(code); return; }
      this.lose();
      this.look();
    }
  }

  lose() {
    if (this.lost) return;
    const now = performance.now();
    Object.assign(this, { lost: true, since: now, tries: 0, due: now });
    this.on.lost(true);
  }

  // A try has failed.
  again() {
    const now = performance.now();
    this.due = now + PAUSES[Math.min(++this.tries, PAUSES.length - 1)];
    if (now - this.since > GIVE_UP) this.end(0);
  }

  look() {
    const now = performance.now();
    if (this.over) return;
    if (now - this.looked > ASLEEP) this.heard = now; // what arrived meanwhile is still to be read
    this.looked = now;
    if (!this.key) return;
    const silence = now - this.heard;
    if (this.ws && silence > SILENT) this.lose();
    if (this.next && now - this.dialled > ANSWER) {
      const late = this.next;
      this.next = null;
      late.close(CLOSE_AGAIN);
      this.again();
    }
    if (!this.over && this.lost && !this.next && now >= this.due && (!this.ws || silence > RENEW)) {
      this.dial(() => {
        const team = this.kept.find((k) => k.m.t === 'team')?.m; // what the team one leaves said meanwhile is not for us any more
        return { t: 'back', code: this.code, key: this.key, ...(team && { team }) };
      });
    }
  }
}
