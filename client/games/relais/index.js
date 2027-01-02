// The « Trophée Ricard »: two teams of three face each other over a table, two full glasses in front of each, and nobody drinks
// before their neighbour's glass has hit the table. On the beat, or the beat slows down. For adults, and only on a screen.
// It is a mini-game like the others: ../README.md says what the campus asks of it, and what `game` gives.

// Where its table stands on the map: the middle of it on the floor, and how much it is turned. In the « coopé », on the free
import { late } from '../../page.js';

// floor between the low seats and the bar, which is behind our team in the picture.
export const PLACE = { at: [-5842, 3265, 64], yaw: 180 };
// A point of the map, seen from the table: x along it, y across it, towards the camera.
export function besideTable([x, y]) {
  const a = PLACE.yaw * Math.PI / 180, dx = x - PLACE.at[0], dy = y - PLACE.at[1];
  return [dx * Math.cos(a) + dy * Math.sin(a), dx * Math.sin(a) - dy * Math.cos(a)];
}

const NEAR = 118;        // units from the middle of the table: close enough to play
const SEEN = 1500;       // and to see it at all
const V = new URL('./style.css', import.meta.url).href;

export default class Relais {
  news = 'lance un Trophée Ricard à la coopé';
  offer = 'un Trophée Ricard';
  doing = 'dispute un Trophée Ricard';
  awaits = 'le Trophée Ricard t’attend à la coopé';
  opening = false;
  visit = null; // the one going on: play.js
  turn = 0;     // goes up at each visit: one that opens too late is thrown away

  init(game) { Object.assign(this, { game, table: null, laid: null }); }

  // Its table and its style are fetched once one comes close enough to see them: most visitors never go there.
  lay() {
    const { game } = this;
    return this.laid ??= late('./table.js', import.meta.url).then(async ({ Table }) => {
      if (this.game !== game) return; // they have left the campus meanwhile
      this.table = new Table();
      game.scene.add(this.table.root);
      const css = document.createElement('link');
      const dressed = new Promise((done) => { css.onload = css.onerror = done; });
      css.rel = 'stylesheet'; css.href = V;
      game.root.append(css);
      await dressed;
    });
  }

  get playing() { return !!this.visit?.playing; }
  get cut() { return this.playing && this.visit.cut; }

  from([x, y]) { return Math.hypot(x - PLACE.at[0], y - PLACE.at[1]); }
  near(at) { return this.from(at) < NEAR && at[2] > PLACE.at[2] && at[2] < PLACE.at[2] + 90; }
  label() { return 'Faire un relais'; }

  async play(code) {
    if (this.playing || this.opening) return;
    const turn = ++this.turn;
    this.opening = true;
    try {
      const [{ Play }] = await Promise.all([late('./play.js', import.meta.url), this.lay()]);
      if (turn !== this.turn) return;
      this.visit = new Play(this.game, this.table, code, {
        enter: () => { this.opening = false; this.game.enter(); },
        out: (message) => { if (this.stop()) this.game.left(message); },
      });
    } catch (e) {
      console.error(e);
      if (turn !== this.turn) return;
      this.stop();
      this.game.toast('Le relais est fermé pour le moment.');
    }
  }

  end() { this.stop(); }

  // Whether there was somebody to take out.
  stop() {
    const { visit } = this, was = this.playing;
    this.turn++;
    this.opening = false;
    this.visit = null;
    visit?.close();
    if (was) { history.replaceState(null, '', '/'); this.game.lost(); }
    return was;
  }

  score() { return this.visit?.score() ?? null; }

  update(dt) {
    const at = this.game.at(), seen = this.playing || (!!at && this.from(at) < SEEN);
    if (seen && !this.laid) this.lay().catch((e) => console.error(e)); // the coopé without its table, until one comes back
    if (this.table) this.table.root.visible = seen;
    this.visit?.update(dt);
  }

  film(camera, dt) { this.visit?.film(camera, dt); }
  get halves() { return this.visit?.stage?.halves ?? null; } // the picture is in two: the camera of each
  show(half) { this.visit?.stage?.show(half); }
  get eye() { return this.table.root.localToWorld(this.table.root.position.clone().set(0, 55, 0)); }

  hides(room, id) { return this.visit?.hides(room, id) ?? false; }
  // While one plays, the inhabitants of the campus rest: the room belongs to those who watch the race (crowd.js), and a
  // phone has nobody else to move nor to look for behind the walls.
  clears() { return this.playing; }

  dispose() {
    this.stop();
    this.table?.dispose();
    this.game = this.table = this.laid = null;
  }
}
