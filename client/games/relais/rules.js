// What the page knows of the rules of crates/relay, to judge a tap at once instead of a network later. The numbers come from
// the server with the names of the players (`rules` of its roster): none is written here. The server has the last word.

// The verdicts, in the order of crates/relay.
export const PERFECT = 0, GOOD = 1, POOR = 2, STRAY = 3, CHOKED = 4;
// What a finger does: it comes down, it leaves.
export const DOWN = 0, UP = 1;
const NONE = 255;

// The table as crates/relay-server writes it, after the number of our last tap it has used.
export function read(data) {
  const v = new DataView(data), won = v.getUint8(12);
  const team = (at) => {
    const verdict = v.getUint8(at + 16), passed = v.getUint8(at + 17), drinker = v.getUint8(at + 11);
    return {
      glass: v.getUint8(at), left: v.getUint8(at + 1), pace: v.getUint8(at + 2), choked: v.getUint8(at + 3) === 1,
      beat: v.getUint32(at + 4, true), perfect: v.getUint16(at + 8, true), kept: v.getUint8(at + 10),
      drinker: drinker === NONE ? null : drinker, // the place of who drinks this glass, null for a computer
      told: verdict === NONE ? null : { tick: v.getUint32(at + 12, true), verdict, passed: passed === 1 ? true : passed === 2 ? false : null, held: passed === 3 },
    };
  };
  return {
    used: v.getUint32(0, true), tick: v.getUint32(4, true), start: v.getUint32(8, true),
    over: won !== NONE, won: won < 2 ? won : null, level: v.getUint8(13), teams: [team(14), team(32)],
  };
}

export const isDone = (rules, team) => team.glass >= rules.drinkers.length;
// How many beats the finger stays down on the next tap: the long gulp that finishes the glass, whatever it is worth; the whole
// glass when the team is fast enough to block its throat. 0 for a plain sip.
export const long = (rules, team) => (team.pace >= rules.glotte && team.left === rules.glass ? rules.block : team.left <= rules.sips[PERFECT] ? 1 : 0);
export const isLast = (rules, team) => long(rules, team) > 0;
// The whole glass goes in one gulp.
export const blocked = (rules, team) => team.pace >= rules.glotte && team.left === rules.glass;

// The beat a tick belongs to, from half an interval before it to half after. Null before the first one.
export function beatOf(rules, team, tick) {
  const every = rules.paces[team.pace], since = tick + Math.floor(every / 2) - team.beat;
  return since < 0 ? null : team.beat + Math.floor(since / every) * every;
}

// While a finger is down for a long gulp: { verdict: of its start, until: the beat it is due to leave on }. Null otherwise.
// The state of the server does not carry it: it is what the tap that began the gulp says.
export function held(rules, team) {
  const { told } = team;
  if (!told?.held) return null;
  return { verdict: told.verdict, until: beatOf(rules, team, told.tick) + long(rules, team) * rules.paces[team.pace] };
}

// Team::tap of crates/relay. way: DOWN or UP. The team after it, or the same one when it counts for nothing.
export function tap(rules, team, tick, way) {
  const { told } = team, down = held(rules, team);
  if (isDone(rules, team) || (told && tick < told.tick)) return team;
  if (way === UP) return down ? lift(rules, team, down, tick) : team;
  const beat = down ? null : beatOf(rules, team, tick);
  if (beat === null) return team;
  if (told && beatOf(rules, team, told.tick) === beat) return { ...team, choked: true, told: { tick, verdict: CHOKED, passed: null, held: false } };
  const nearest = rules.windows.findIndex((w) => Math.abs(tick - beat) <= w);
  const verdict = team.choked || nearest < 0 ? STRAY : nearest, last = isLast(rules, team);
  return { ...team, choked: false, perfect: team.perfect + (verdict === PERFECT ? 1 : 0), left: last ? team.left : team.left - rules.sips[verdict], told: { tick, verdict, passed: null, held: last } };
}

// The finger leaves: Team::lift.
function lift(rules, team, { verdict: start, until }, at) {
  const tick = Math.min(at, until + rules.release + 1), from = Math.abs(tick - until), passed = start <= GOOD && from <= rules.release;
  const nearest = rules.windows.findIndex((w) => from <= w), verdict = passed ? Math.min(nearest < 0 ? STRAY : nearest, GOOD) : nearest < 0 ? STRAY : nearest;
  const after = { ...team, glass: team.glass + 1, kept: team.kept + (passed ? 1 : 0), pace: passed ? Math.min(team.pace + 1, rules.paces.length - 1) : 0, told: { tick, verdict, passed, held: false } };
  return isDone(rules, after) ? { ...after, left: 0 } : { ...after, left: rules.glass, beat: until + rules.gap * rules.paces[after.pace] };
}

// Whether the finger is down for nothing any more: whatever it does now, it has left too late.
export const overdue = (rules, team, tick) => { const down = held(rules, team); return !!down && tick > down.until + rules.release; };

// Why a handover was missed: the gulp began off the beat ('start'), or the finger left too 'early' or too 'late'.
// before: the team as it was while the finger was down.
export function missed(rules, before, { tick }) {
  const down = held(rules, before);
  if (!down) return 'late';
  return tick < down.until - rules.release ? 'early' : tick > down.until + rules.release ? 'late' : 'start';
}

// What the team still owes, for whoever draws it before it is due: the beats of the sips left in this glass if each one is
// on the beat, the long gulp that ends it, then the glass after it as far as `far` ticks from now, as if the handover were
// kept. Each is { tick, long: ticks the finger stays down, 0 for a sip, glass, whole: the glass in one gulp }. A beat already
// tapped on is not owed any more; one that goes by untapped is, until the next. A gulp going on is owed until its end.
export function ahead(rules, team, tick, far) {
  const out = [], { sips, paces, drinkers } = rules;
  if (isDone(rules, team)) return out;
  const every = paces[team.pace], down = held(rules, team);
  let at;
  if (down) {
    at = down.until;
    out.push({ tick: at - long(rules, team) * every, long: long(rules, team) * every, glass: team.glass, whole: blocked(rules, team), down: true });
  } else {
    const now = beatOf(rules, team, Math.round(tick)), tapped = now !== null && team.told && beatOf(rules, team, team.told.tick) === now;
    let left = team.left, small = team.choked;
    at = now === null ? team.beat : tapped ? now + every : now;
    if (blocked(rules, team)) left = 0;
    for (; left > sips[PERFECT]; at += every, small = false) { out.push({ tick: at, long: 0, glass: team.glass }); left -= sips[small ? STRAY : PERFECT]; }
    const beats = blocked(rules, team) ? rules.block : 1;
    out.push({ tick: at, long: beats * every, glass: team.glass, whole: blocked(rules, team) });
    at += beats * every;
  }
  if (team.glass + 1 >= drinkers.length) return out;
  const pace = Math.min(team.pace + 1, paces.length - 1), next = paces[pace];
  at += rules.gap * next;
  if (pace >= rules.glotte) { if (at <= tick + far) out.push({ tick: at, long: rules.block * next, glass: team.glass + 1, whole: true }); return out; }
  for (let left = rules.glass; at <= tick + far; at += next) {
    const last = left <= sips[PERFECT];
    out.push({ tick: at, long: last ? next : 0, glass: team.glass + 1 });
    if (last) break;
    left -= sips[PERFECT];
  }
  return out;
}
