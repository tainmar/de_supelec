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

// Team::tap of crates/relay. way: 0 a sip, 1 to 4 a swipe right, down, left, up. The team after it, or the same one when it
// counts for nothing.
export function tap(rules, team, tick, way) {
  const { told } = team, beat = isDone(rules, team) || (told && tick < told.tick) ? null : beatOf(rules, team, tick);
  if (beat === null) return team;
  if (told && beatOf(rules, team, told.tick) === beat) return { ...team, choked: true, told: { tick, verdict: CHOKED, passed: null } };
  const nearest = rules.windows.findIndex((w) => Math.abs(tick - beat) <= w);
  const verdict = team.choked || nearest < 0 ? STRAY : nearest;
  const after = { ...team, choked: false, perfect: team.perfect + (verdict === PERFECT ? 1 : 0), told: { tick, verdict, passed: null } };
  if (!isLast(rules, team)) return { ...after, left: team.left - rules.sips[verdict] };
  const passed = way === rules.ways[team.glass] && verdict <= GOOD;
  Object.assign(after, { glass: team.glass + 1, kept: team.kept + (passed ? 1 : 0), pace: passed ? Math.min(team.pace + 1, rules.paces.length - 1) : 0, told: { tick, verdict, passed } });
  return isDone(rules, after) ? { ...after, left: 0 } : { ...after, left: rules.glass, beat: beat + rules.gap * rules.paces[after.pace] };
}

// Which way a finger goes, 0 when it has hardly moved: the half of the screen the arrow points to is enough, the other half is
// the opposite way. x to the right, y down, in points of the screen.
const FAR = 28, WAYS = [null, [1, 0], [0, 1], [-1, 0], [0, -1]];
export function swipe(x, y, wanted) {
  if (Math.hypot(x, y) < FAR) return 0;
  const [a, b] = WAYS[wanted];
  return x * a + y * b > 0 ? wanted : (wanted + 1) % 4 + 1;
}
