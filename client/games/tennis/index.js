// The game of serves on the tennis court: ten points against the star of the campus, who gets nearly everything back. One aims,
// chooses an effect and lets go of a gauge. Alone, so without a server: nothing of it is kept but one's best, on this device.
// It is a mini-game like the others: ../README.md says what the campus asks of it, and what `game` gives. This file is all that
// is downloaded to walk on the campus; the rest comes when one is near the court.

import { late } from '../../page.js';
import { Vector3 } from '/vendor/three.module.js';
import { GROUNDS } from '/shared/places.js';

// The court on the map, the one nearer to the school: its middle, its ground. Then the middle of the other one, across.
export const PLACE = GROUNDS.tennis;
const HALF = [230, 640];   // units: half of a court and what is around it, across and along
const SEEN = 1500;         // from the middle of the court, to see the star at all
const AGAIN = 10000;       // ms before asking again for a file that did not come

export default class Tennis {
  doing = 'sert au tennis';
  awaits = 'la star du campus t’attend sur le court de tennis';
  opening = false;
  court = null;
  under = new Vector3();
  turn = 0; // goes up when one leaves the campus: what comes too late is thrown away

  init(game) { this.game = game; this.failed = -Infinity; }

  // What draws and plays it, once it has come.
  load() {
    const { turn } = this;
    return this.coming ??= late('./play.js', import.meta.url).then(({ Court }) => { if (turn === this.turn) this.court = new Court(this.game); })
      .catch((e) => { if (turn === this.turn) { this.coming = null; this.failed = performance.now(); } throw e; });
  }

  get playing() { return !!this.court?.playing; }
  // One of the two courts, whichever.
  near([x, y, z]) { return [PLACE.at[0], PLACE.other].some((c) => Math.abs(x - c) < HALF[0]) && Math.abs(y - PLACE.at[1]) < HALF[1] && Math.abs(z - PLACE.at[2]) < 90; }
  label() { return 'Défier la star du tennis'; }
  // The inhabitants leave the court to the players, and the camera sees over the back of it.
  clears([x, y]) { return this.playing && Math.abs(x - PLACE.at[0]) < 300 && Math.abs(y - PLACE.at[1]) < 1080; }

  async play() {
    if (this.playing || this.opening) return;
    const { turn } = this;
    this.opening = true;
    try { await this.load(); } catch (e) {
      console.warn('no tennis', e);
      if (turn === this.turn) this.game.toast('Le court de tennis est fermé pour le moment.');
    }
    if (turn !== this.turn || !this.opening) return;
    this.opening = false;
    this.court?.play();
  }

  update(dt) {
    const at = this.game.at(), there = !!at && Math.hypot(at[0] - PLACE.at[0], at[1] - PLACE.at[1]) < SEEN;
    if (this.court) this.court.update(dt, there);
    else if (there && !this.coming && performance.now() - this.failed > AGAIN) this.load().catch((e) => console.warn('no tennis', e));
  }

  end() { this.opening = false; this.court?.stop(); }
  score() { return this.court?.score() ?? null; }
  film(camera, dt) { this.court.film(camera, dt); }
  // What hides behind what is only known from where one can walk: the camera is too high, so somebody who stands below it.
  get eye() { const { x, z } = this.game.camera.position; return this.under.set(x, PLACE.at[2] + 64, z); }

  dispose() {
    this.turn++;
    this.opening = false;
    this.court?.dispose();
    this.court = this.coming = null;
  }
}
