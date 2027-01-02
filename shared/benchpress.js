// The bench press of the weight room: hold to raise the bar, let go and it comes down, push again before it lands on
// the chest. As many repetitions as possible before running out of energy.
// The browser plays the set at once; the server replays it from the moments the player pushed and let go
// (crates/sim/src/benchpress.rs, the same rules: change both together).

export const LIFT = {
  low: 0.25,       // how far down the bar must come for a repetition to count. 0: on the chest, 1: at arm's length
  rest: 3,         // s before staying up costs energy
  holdCost: 9,     // energy per second after that, out of 100
  pushCost: 2.2,   // energy per second while the bar goes up
  repCost: 1.8,    // energy
  chestCost: 14,   // energy, when the bar lands on the chest
  chestDrain: 10,  // energy per second while it stays there
  up: 1.2, push: 7,        // speed and acceleration of the way up, when fresh
  tired: 0.5,              // what is left of them without energy
  fall: 1.1, weight: 1.8,  // speed and acceleration of the way down, when fresh
  heavier: 0.6,            // how much more without energy
};
const DT = 1 / 64;

export const newSet = () => ({ ticks: 0, h: 1, v: 0, energy: 100, reps: 0, low: false, still: 0, push: false, begun: false, over: false });

// One tick. The bar waits on its rack until the first push. Returns what happened: 'rep', 'chest', 'over' or null.
export function stepSet(s) {
  if (s.over) return null;
  const L = LIFT, fresh = s.energy / 100, strength = L.tired + (1 - L.tired) * fresh, load = 1 + L.heavier * (1 - fresh);
  let what = null;
  s.ticks++;
  s.begun ||= s.push;
  if (!s.begun) return null;
  if (s.push) s.v = Math.min(L.up * strength, s.v + L.push * strength * DT);
  else s.v = Math.max(-L.fall * load, s.v - L.weight * load * DT);
  const was = s.h;
  s.h += s.v * DT;
  if (s.push && was < 1) s.energy -= L.pushCost * DT;
  if (s.h >= 1) {
    s.h = 1; s.v = 0;
    if (s.low) { s.low = false; s.reps++; s.energy -= L.repCost; what = 'rep'; }
  } else if (s.h <= 0) {
    s.h = 0; s.v = 0;
    if (was > 0) { s.energy -= L.chestCost; what = 'chest'; } else s.energy -= L.chestDrain * DT;
  }
  if (s.h <= L.low) s.low = true;
  // small movements at the top are no rest: only a real way down starts the count again
  s.still = s.low || what === 'rep' ? 0 : s.still + DT;
  if (s.still > L.rest) s.energy -= L.holdCost * DT;
  if (s.energy <= 0) { s.energy = 0; s.over = true; what = 'over'; }
  return what;
}
