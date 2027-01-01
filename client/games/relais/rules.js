// What the page knows of the rules of crates/relay, to judge a tap at once instead of a network later. The numbers come from
// the server with the names of the players (`rules` of its roster): none is written here. The server has the last word.

// The verdicts, in the order of crates/relay.
export const PERFECT = 0, GOOD = 1, POOR = 2, STRAY = 3, CHOKED = 4;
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
      told: verdict === NONE ? null : { tick: v.getUint32(at + 12, true), verdict, passed: passed ? passed === 1 : null },
    };
  };
  return {
    used: v.getUint32(0, true), tick: v.getUint32(4, true), start: v.getUint32(8, true),
    over: won !== NONE, won: won < 2 ? won : null, level: v.getUint8(13), teams: [team(14), team(32)],
  };
}

export const isDone = (rules, team) => team.glass >= rules.drinkers.length;
export const isLast = (rules, team) => team.left <= rules.sips[PERFECT]; // the next sip finishes the glass, whatever it is worth

// The beat a tick belongs to, from half an interval before it to half after. Null before the first one.
export function beatOf(rules, team, tick) {
  const every = rules.paces[team.pace], since = tick + Math.floor(every / 2) - team.beat;
  return since < 0 ? null : team.beat + Math.floor(since / every) * every;
}

// Team::tap of crates/relay. way: 0 a sip, 1 a swipe, which slams the glass. The team after it, or the same one when it counts
// for nothing.
export function tap(rules, team, tick, way) {
  const { told } = team, beat = isDone(rules, team) || (told && tick < told.tick) ? null : beatOf(rules, team, tick);
  if (beat === null) return team;
  if (told && beatOf(rules, team, told.tick) === beat) return { ...team, choked: true, told: { tick, verdict: CHOKED, passed: null } };
  const nearest = rules.windows.findIndex((w) => Math.abs(tick - beat) <= w);
  const verdict = team.choked || nearest < 0 ? STRAY : nearest;
  const after = { ...team, choked: false, perfect: team.perfect + (verdict === PERFECT ? 1 : 0), told: { tick, verdict, passed: null } };
  if (!isLast(rules, team)) return { ...after, left: team.left - rules.sips[verdict] };
  const passed = way !== 0 && verdict <= GOOD;
  Object.assign(after, { glass: team.glass + 1, kept: team.kept + (passed ? 1 : 0), pace: passed ? Math.min(team.pace + 1, rules.paces.length - 1) : 0, told: { tick, verdict, passed } });
  return isDone(rules, after) ? { ...after, left: 0 } : { ...after, left: rules.glass, beat: beat + rules.gap * rules.paces[after.pace] };
}

// Why a handover was missed: 'tap' when it was on the beat but not a swipe, else 'early' or 'late'. before: the team as it was.
export function missed(rules, before, { tick, verdict }) {
  if (verdict <= GOOD) return 'tap';
  return tick < (beatOf(rules, before, tick) ?? tick) ? 'early' : 'late';
}

// What the team still owes, for whoever draws it before it has to be done: the beats of the sips left in this glass if each one
// is on the beat, the slam that ends it, then the glass after it as far as `far` ticks from now, as if the handover were kept.
// Each is { tick, slam, glass }. A beat already tapped on is not owed any more; one that goes by untapped is, until the next.
export function ahead(rules, team, tick, far) {
  const out = [], { sips, paces, drinkers } = rules;
  if (isDone(rules, team)) return out;
  const now = beatOf(rules, team, Math.round(tick)), tapped = now !== null && team.told && beatOf(rules, team, team.told.tick) === now;
  let at = now === null ? team.beat : tapped ? now + paces[team.pace] : now, left = team.left, small = team.choked;
  for (; left > sips[PERFECT]; at += paces[team.pace], small = false) { out.push({ tick: at, slam: false, glass: team.glass }); left -= sips[small ? STRAY : PERFECT]; }
  out.push({ tick: at, slam: true, glass: team.glass });
  if (team.glass + 1 >= drinkers.length) return out;
  const every = paces[Math.min(team.pace + 1, paces.length - 1)];
  at += rules.gap * every;
  for (left = rules.glass; at <= tick + far; at += every) {
    const slam = left <= sips[PERFECT];
    out.push({ tick: at, slam, glass: team.glass + 1 });
    if (slam) break;
    left -= sips[PERFECT];
  }
  return out;
}

// Whether a finger that went from where it touched by (x, y) points of the screen has swiped: any way will do, the glass only
// goes down.
const FAR = 26;
export const swipe = (x, y) => (Math.hypot(x, y) >= FAR ? 1 : 0);
