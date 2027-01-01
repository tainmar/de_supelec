// What a press of the button of the moment means: what it said while the thumb was on its way, not what somebody who passes
// by has just put under it. A door that another visitor opens becomes « Fermer », or « Écrire à » that visitor.
const READ = 350; // ms: an offer that replaced another one so recently has not been read yet
const MILD = new Set(['open', 'talk', 'pizza', 'espresso', 'filter']); // no harm done: whoever runs to a door presses before they have read

export class Offer {
  kind = null;   // what the button does now; null when there is none
  since = -Infinity;
  read = null;   // what it did before, long enough to be read

  // Each picture.
  is(kind, now) {
    if (kind === this.kind) return;
    if (now - this.since >= READ) this.read = this.kind;
    this.kind = kind;
    this.since = now;
  }

  // What is pressed now, or null. Where there was no button, nobody can have meant another one.
  pressed(now) {
    return now - this.since >= READ || this.read === null || this.read === this.kind || MILD.has(this.kind) ? this.kind : null;
  }
}
