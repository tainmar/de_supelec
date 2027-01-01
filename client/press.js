// What a press of the button of the moment means: what it said while the thumb was on its way, not what somebody who passes
// by has just put under it. A door that another visitor opens becomes « Fermer », or « Écrire à » that visitor.
const READ = 350; // ms, from the moment one decides to the touch: what the button has said for less has not been read yet
const HEAVY = new Set(['write', 'close', 'game', 'gate']); // the keyboard, a door in somebody's face, a match, another campus. A menu is closed at a touch

export class Offer {
  said = [{ kind: null, since: -Infinity }]; // what the button did during the last READ ms, and since when; null when there was none

  get kind() { return this.said.at(-1).kind; } // what it does now

  // Each picture.
  is(kind, now) {
    if (kind !== this.kind) this.said.push({ kind, since: now });
    while (this.said.length > 1 && this.said[1].since <= now - READ) this.said.shift();
  }

  // What is pressed now, or null: what it does, if it did that already when the thumb left, or has done nothing else since. The
  // chat covers the screen and takes the keys: it only opens if nothing else came in between.
  pressed(now) {
    const { kind } = this, left = this.said.findLastIndex((one) => one.since <= now - READ), seen = this.said.slice(Math.max(0, left));
    const back = seen[0].kind === kind && kind !== 'write';
    return !HEAVY.has(kind) || back || seen.every((one) => one.kind === null || one.kind === kind) ? kind : null;
  }
}
