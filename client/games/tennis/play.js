// Everything of the game of serves but its entry (index.js): loaded once somebody comes near the court, or plays.
import { Game } from './rules.js';
import { Stage, STAR_LOOK, itches, toMap } from './stage.js';
import { Screen, TIPS } from './screen.js';
import { Sounds } from './sounds.js';

const INTRO = 4.4;         // seconds with the star, before the first ball
const PATIENCE = 30000;    // ms for the bodies to come
const BEST = 'tennis.best', PLAYED = 'tennis.played';
const saved = (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private browsing */ } };
const CSS = new URL('./style.css', import.meta.url).href;

const WHY = { net: 'Dans le filet', long: 'Trop long', wide: 'À côté' };
const BACK = ['Coup droit au-dessus de la tête', '¡Vamos!', 'La star a tout lu', 'Même pas essoufflé', 'Retour dans les pieds', 'Tu l’as pris pour un 3A ?'];
const ACE = ['La star n’a pas bougé', 'Sur la ligne', 'Le pantacourt n’a rien vu', 'On t’a entendu jusqu’au RU', 'Propre'];
const END = [[7, 'La star te demande un autographe.'], [5, 'La star change de cordage.'], [4, 'La star transpire, enfin.'], [2, 'Honnête. La star t’a repéré.'], [1, 'La star a gardé ses balles neuves.'], [0, 'Zéro ace. La star te conseille le ping-pong.']];

export class Court {
  playing = false;

  constructor(game) {
    Object.assign(this, { game, stage: new Stage(game.scene, game.renderer, game.phone), screen: null, match: null, intro: 0, ready: false, learnt: 0 });
    this.sounds = new Sounds(game.audio);
    const css = this.css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = CSS;
    game.root.append(css);
  }

  play() {
    if (this.playing) return;
    this.playing = true;
    const { game, stage } = this;
    this.screen = new Screen(game, {
      press: () => this.ready && !this.intro && this.match.press(),
      release: () => this.match.release(),
      cancel: () => this.match.cancel(),
      slide: (dx, dy) => { const { target, phase } = this.match; if (phase !== 'toss') return; this.match.aim(target[0] + dx, target[1] + dy); if (Math.abs(target[0] - this.match.target[0]) > 0.02) this.learn(1); },
      choose: (effect) => { this.match.choose(effect); this.tip = 2.5; },
      skip: () => { if (!this.ready) return true; if (!this.intro) return false; if (this.intro < INTRO - 0.4) this.intro = 0.001; return true; },
      pause: (on) => this.pause(on),
      leave: () => this.leave(),
      again: () => { this.screen.restart(); this.start(); },
      used: () => game.touched(performance.now()),
    });
    stage.open(game.hello().look);
    stage.asked = false; stage.ask([game.hello().look, STAR_LOOK]);
    this.ready = false; this.asked = performance.now();
    this.start();
    this.intro = INTRO;
    game.enter();
  }

  // Another ten points. The chance of a game is that of its number.
  start() {
    const played = saved(PLAYED) + 1;
    save(PLAYED, played);
    this.tip = 0;
    this.match = new Game({ seed: played * 7919, tell: (kind, what) => this.happen(kind, what) });
  }

  learn(step) { if (this.learnt === step - 1) this.learnt = step; }

  happen(kind, what) {
    const { screen, sounds, stage, match } = this, late = match ?? {}; // the first word comes while the game is made
    if (kind === 'ready') { if (what.second) screen.say('Deuxième balle', 'Joue-la plus sûre', 1300); else screen.speed(0, ''); }
    else if (kind === 'toss') screen.speed(0, '');
    else if (kind === 'swing') { this.learn(2); if (what.perfect) sounds.play('perfect'); }
    else if (kind === 'hit') {
      sounds.play('hit', what.path[0], what.speed / 200); sounds.play('effort', what.path[0]);
      screen.speed(what.speed, what.perfect ? 'Pile dans le vert' : what.early ? 'Lâché trop tôt' : 'Lâché trop tard');
    } else if (kind === 'bounce') { sounds.play('bounce', [what.x, what.y, 0]); stage.bounce(what); }
    else if (kind === 'net') sounds.play('net', [0, 0, 1]);
    else if (kind === 'struck') sounds.play(what.how === 'back' ? 'back' : 'frame', [what.x, 12, 1]);
    else if (kind === 'fault') { sounds.play('fault'); screen.say('Faute', WHY[what.why], 1000, 'bad'); }
    else if (kind === 'point') {
      const n = late.points.length;
      if (what.how === 'ace') { screen.say('ACE !', ACE[n % ACE.length], 2000, 'ace'); sounds.play('crowd'); stage.party(); }
      else if (what.how === 'touched') { screen.say('Service gagnant', 'La star la touche, sans plus', 1800, 'good'); sounds.play('crowd', null, 0.5); }
      else if (what.how === 'double') { screen.say('Double faute', WHY[what.why], 1500, 'bad'); sounds.play('ooh'); }
      else { screen.say('Retour gagnant', BACK[n % BACK.length], 1900, 'bad'); sounds.play('ooh'); }
    } else if (kind === 'over') this.finish();
  }

  finish() {
    const { match: g, screen } = this, was = saved(BEST), plural = (n, a, b) => `${n} ${n > 1 ? b : a}`;
    const lost = g.points.filter((p) => p === 'double').length;
    if (g.aces > was) save(BEST, g.aces);
    screen.drop();
    screen.finish({
      title: END.find(([n]) => g.aces >= n)[1],
      facts: [plural(g.aces, 'ace', 'aces') + ` sur ${g.total}`, plural(g.won - g.aces, 'service gagnant', 'services gagnants'), plural(lost, 'double faute', 'doubles fautes')].join(' · '),
      record: g.aces > was ? 'Nouveau record !' : [g.best && `Ace le plus rapide : ${Math.round(g.best)} km/h`, was && `record : ${plural(was, 'ace', 'aces')}`].filter(Boolean).join(' · '),
    });
  }

  // Once the game is over, the way back is out.
  pause(on) { if (on && !this.screen.panel.classList.contains('hidden')) this.leave(); else this.screen.pause(on); }

  leave(message) { if (this.stop()) this.game.left(message); }
  stop() {
    if (!this.playing) return false;
    this.playing = false;
    this.screen.dispose();
    this.stage.close();
    this.screen = this.match = null;
    this.game.camera.updateProjectionMatrix();
    return true;
  }

  score() { return this.playing ? { points: [this.match.won, this.match.points.length - this.match.won], side: 0, over: this.match.over } : null; }

  hint() {
    const { match: g, learnt, screen: { touch } } = this;
    if (g.phase !== 'ready' || this.screen.wordEnds || this.screen.paused) return '';
    if (this.tip > 0) return TIPS[g.effect];
    if (learnt === 0) return touch ? 'Maintiens SERVIR et glisse vers la ligne' : 'Maintiens le clic et glisse vers la ligne';
    if (learnt === 1) return 'Vise pendant que ça monte, lâche dans le vert';
    return g.second ? '' : TIPS[g.effect];
  }

  // there: whether one is near enough to see the star
  update(dt, there) {
    const { stage, match: g, screen } = this;
    if (!this.playing) {
      stage.group.visible = there;
      if (there) stage.wait(dt, this.game.camera);
      return;
    }
    stage.group.visible = true;
    if (!this.ready) {
      this.ready = stage.ready();
      screen.veil.classList.toggle('on', !this.ready);
      screen.draw(g, dt, { intro: true });
      if (!this.ready) { if (performance.now() - this.asked > PATIENCE) this.leave('La star est introuvable : réessaie dans un moment.'); return; }
      screen.say('La star du campus', 'Dix points pour lui mettre des aces', 3000, 'title');
    }
    if (this.game.phone && screen.serving !== null) this.game.touched(performance.now());
    let run = screen.paused ? 0 : dt;
    if (g.phase === 'flight' && g.fate?.how === 'ace' && g.t > g.fate.t - 0.2) run *= 0.4; // the time to see it go by
    if (this.intro) { this.intro = Math.max(0, this.intro - run); if (!this.intro) { g.t = 0; screen.wordEnds = 1; } } else g.update(run);
    if (!this.playing) return;
    this.tip = Math.max(0, this.tip - run);
    stage.draw(g, run, !!this.intro, (p) => this.game.audio.step(toMap(p), 0.2));
    const last = g.points.at(-1), after = (g.phase === 'after' || g.phase === 'over') && !g.again;
    this.show = this.intro ? (this.intro > INTRO - 1.25 ? 'behind' : 'close') : !after || g.t < 0.45 ? 'court' : itches(g) ? 'behind' : last === 'ace' ? 'server' : g.t > 1 && last !== 'double' ? 'star' : 'court';
    screen.box.classList.toggle('close', this.show !== 'court');
    screen.draw(g, run, { intro: !!this.intro, hint: this.hint() });
  }

  film(camera, dt) { if (this.ready) this.stage.film(camera, this.match, dt, this.show ?? 'star'); }

  dispose() {
    this.stop();
    this.stage.dispose();
    this.css.remove();
  }
}
