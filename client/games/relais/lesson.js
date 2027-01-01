// The first time, one learns by drinking: twelve seconds at most, before any server is asked. It is a race like the other as far
// as the picture is concerned (race.js), but on numbers of its own: slower, wider, and nobody is against us.
import { DOWN, UP, beatOf, held, isDone, isLast, tap } from './rules.js';

const RULES = { rate: 60, paces: [64, 50], windows: [5, 10, 16], sips: [10, 10, 10, 6], glass: 40, drinkers: [0, 1], countIn: 2, gap: 2, release: 14, glotte: 9, block: 9 };
const LONGEST = 13 * RULES.rate, NOT_YET = 1e6; // ticks
// What to do now, with a finger and with a keyboard; then what it brought.
export const TEXTS = [
  ['Tape quand une gorgée arrive dans le rond.', 'Appuie sur espace quand une gorgée arrive dans le rond.'],
  ['La barre : appuie, garde le doigt, lâche quand le bout est dans le rond.', 'La barre : garde espace enfoncée, lâche quand le bout est dans le rond.'],
  ['Le verre claque, le voisin démarre. En rythme : l’élan monte, on boit plus vite.'],
];

export class Lesson {
  constructor(on) {
    const team = (beat) => ({ glass: 0, left: RULES.glass, pace: 0, choked: false, beat, perfect: 0, kept: 0, drinker: 0, told: null });
    Object.assign(this, { on, rules: RULES, ready: true, lesson: true, side: 0, slot: 0, state: { over: false, start: 0 }, from: performance.now(), missed: false, over: false });
    this.teams = [team(RULES.countIn * RULES.paces[0]), team(NOT_YET)];
  }

  get mine() { return this.teams[0]; }
  get myTurn() { return this.mine.glass === 0; }
  // Which of the three things it is teaching.
  get teaches() { return this.mine.glass ? 2 : isLast(RULES, this.mine) ? 1 : 0; }
  tick(now) { return (now - this.from) / 1000 * RULES.rate; }

  tap(at, way) {
    if (!this.myTurn) return null;
    const { mine } = this, tick = Math.max(0, Math.round(this.tick(at)));
    if (way === UP && held(RULES, mine) && !this.missed && tap(RULES, mine, tick, UP).told.passed === false) { // one more try, on the next beat
      this.missed = true;
      this.teams[0] = { ...mine, told: null, beat: beatOf(RULES, mine, tick) + RULES.paces[mine.pace] };
      this.on.missed();
      return null;
    }
    return this.sip(tick, way);
  }

  sip(tick, way) {
    const before = this.mine, after = tap(RULES, before, tick, way);
    if (after === before) return null;
    this.teams[0] = after;
    this.on.told(0, after.told, before);
    return after.told;
  }

  // The neighbour drinks by themselves. True once there is nothing more to learn.
  step(now) {
    const tick = this.tick(now), { mine } = this;
    if (!this.myTurn && !isDone(RULES, mine)) {
      const beat = beatOf(RULES, mine, Math.round(tick));
      if (beat !== null && tick >= beat && mine.told?.tick !== beat) {
        if (isLast(RULES, mine)) return true;
        this.sip(beat, DOWN);
      }
    }
    return tick > LONGEST;
  }

  close() {}
}
