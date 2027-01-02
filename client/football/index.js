// Five-a-side football in the gym of the school, the "Cratère". One walks in, presses E and plays; those who stay on the
// campus see the match from the edge of the court or from the railings of the first floor.
// It is a mini-game like the others: ../games/README.md says what the campus asks of it, and what `game` gives.
import * as THREE from '/vendor/three.module.js';
import { PITCH, toMap } from './floor.js';
import { floodlight } from '../render/evening.js';
import { setAddress, late } from '../page.js';
import { CLOSE_IDLE } from '/shared/constants.js';

const $ = (id) => document.getElementById(id);
const NEAR = 1900;       // units from the pitch: closer, one watches the match
const POLL = 10000;      // ms between two looks at the list of matches
const DOZE = 10000;      // as in crates/football-server/src/lib.rs
const SEEN = 3000;       // units from the pitch: closer, its goals may be in sight

// What a match is made of. Most visitors never go there: it comes when they get near the pitch, or play.
let ACT, PHASE, FootballMatch, Stage, TEAMS, ground, Controls, Flow, MOVES, here = false, coming = null;
const fetched = () => coming ??= Promise.all([late('./match.js', import.meta.url), late('./stage.js', import.meta.url), late('./controls.js', import.meta.url), late('./flow.js', import.meta.url)]).then(([match, stage, controls, flow]) => {
  ({ ACT, PHASE, FootballMatch } = match); ({ Stage, TEAMS, ground } = stage); ({ Controls } = controls); ({ Flow } = flow);
  MOVES = { [ACT.NUTMEG]: 'Petit pont !', [ACT.ELASTICO]: 'Crochet !', [ACT.ROULETTE]: 'Roulette !', [ACT.FLICK]: 'Sombrero !' };
  here = true;
}).catch((e) => { coming = null; throw e; }); // cut off on the way: one may ask again

export default class Football {
  news = 'lance un match de foot dans le Cratère : viens, il reste des places';
  offer = 'un match de foot';
  doing = 'joue au foot';
  awaits = 'le match de foot t’attend dans le Cratère';
  playing = false;
  opening = false;
  turn = 0; // goes up when a match is put away: one that opens too late is not kept

  // Its screen was drawn before the mini-games had a folder each: it is in index.html and style.css, not in game.root.
  init(game) {
    Object.assign(this, { game, match: null, stage: null, last: null, list: [], polled: 0, asked: -Infinity, humans: [], names: [], sayTimer: 0, controls: null, flow: null });
  }

  // The commands and the screen of a match, once per visit of the campus.
  setUp() {
    const { game } = this;
    if (this.controls) return;
    this.controls = new Controls($('foot'), game.on);
    $('footA').textContent = TEAMS[0].name; $('footB').textContent = TEAMS[1].name;
    this.flow = new Flow({ on: game.on, send: (m) => this.match?.send(m), leave: () => this.leave(), touched: () => { this.controls.used = performance.now(); } });
    game.on($('footMenu'), 'click', () => this.pause(true));
    game.on($('footResume'), 'click', () => this.pause(false));
    game.on($('footLeave'), 'click', () => this.leave());
    game.on($('footInvite'), 'click', () => game.invite(`${location.origin}/?foot=${this.match.code}`, 'Rejoins mon match de foot dans le Cratère'));
    game.on(document, 'keydown', (e) => {
      const paused = !$('footPause').classList.contains('hidden');
      if (!this.playing || !(e.code === 'Escape' || (e.code === 'Enter' && !e.repeat && !paused && !e.target.closest?.('button') && this.flow.ready()))) return;
      e.preventDefault(); e.stopPropagation();
      if (e.code === 'Escape') this.pause(!paused);
    }, true);
  }

  // Is this place of the map on the pitch?
  near([x, y, z]) {
    return Math.abs(y - PITCH.y) < PITCH.wall[0] * PITCH.unit && Math.abs(x - PITCH.x) < PITCH.wall[1] * PITCH.unit && z > PITCH.z && z < PITCH.z + 120;
  }

  // The inhabitants leave the pitch to a match.
  clears(pos) { return !!this.match?.ready && this.near(pos); }

  // Is the match being played cut off from the server for the moment?
  get cut() { return this.playing && this.match.link.lost; }

  label() { return this.list.length ? 'Rejoindre le match de foot' : 'Jouer au foot'; }

  // code: of a friend's match; without it, the one being played or a new one
  async play(code) {
    if (this.playing || this.opening) return;
    this.stop();
    this.opening = true;
    const { turn } = this;
    try {
      if (!here) this.game.toast('Le match arrive…');
      await fetched();
      if (turn !== this.turn) return;
      this.setUp();
      await this.open({ t: 'play', ...this.game.hello(), code: code || undefined });
    } catch (e) {
      console.error(e);
      if (turn !== this.turn) return;
      this.opening = false;
      this.game.toast('Le terrain de foot est fermé pour le moment.');
    }
  }

  async open(hello) {
    const { turn } = this, match = await FootballMatch.open(hello, {
      text: (m) => { if (this.match === match) this.hear(m); },
      event: (...e) => this.happen(...e),
      lost: () => { this.controls.tapped = 0; this.game.lost(); }, // a tap meanwhile is not a late pass; what is still held counts
      close: (code) => { if (this.match === match) this.lost(code); },
    });
    if (turn !== this.turn) { match.close(); return; }
    this.match = match;
  }

  hear(m) {
    if (m.t === 'welcome' && m.back) { this.flow.back(); return; } // the same match goes on
    if (m.t === 'welcome') {
      this.ended = null;
      this.stage = new Stage(this.game.scene, this.game.renderer, this.game.phone);
      if (m.slot === null) return;
      this.opening = false;
      this.playing = true;
      floodlight(true);
      this.controls.reset(); this.controls.on = true; this.controls.used = performance.now();
      $('footPause').classList.add('hidden');
      $('foot').classList.remove('hidden');
      this.said = '';
      this.flow.enter(m.slot);
      this.game.enter();
      setAddress('/?foot=' + m.code);
    } else if (m.t === 'roster') {
      this.humans = this.flow.humans = m.humans.map((h) => ({ ...h, ready: m.ready.includes(h.slot) })); this.names = m.names;
      this.stage?.setRoster(m.looks, new Map(m.humans.map((h) => [h.slot, h.name])));
    } else if (m.t === 'goal') {
      this.stage?.celebrate(m.team);
      this.say(m.own ? 'Contre son camp !' : 'BUT !', `${m.who}${m.assist ? `, sur une passe de ${m.assist}` : ''}  ·  ${m.score[0]} – ${m.score[1]}`, 3600, TEAMS[m.team].color, true);
      if (this.playing) this.game.audio.football('crowd');
    } else if (m.t === 'end') {
      if (m.n === this.ended) return; // told again to whoever comes back after a cut
      this.ended = m.n;
      const [a, b] = m.score;
      if (!m.late) { this.flow.result = m; return; } // shown by the next frames, and until the next match
      this.say(a === b ? 'Match nul' : `Victoire des ${TEAMS[a > b ? 0 : 1].name}`, `${a} – ${b} au match d’avant`, 6000, a === b ? '#fff' : TEAMS[a > b ? 0 : 1].color);
    } else if (m.t === 'quest') this.game.quest(m.q);
    else if (m.t === 'idle') this.say('Tu es toujours là ?', `Touche quelque chose, ou tu sors du match dans ${m.s} s`, 9000);
    else if (m.t === 'error') {
      this.stop();
      this.game.toast({ notfound: 'Ce match de foot est terminé.', roomfull: 'Ce match est complet : 4 joueurs de chaque côté.', full: 'Tous les terrains sont pris.', nametaken: 'Ce pseudo est réservé : change-le ou connecte-toi à l’accueil.' }[m.k] ?? 'Impossible de jouer.');
    }
  }

  happen(kind, player, v) {
    const { audio } = this.game, s = this.match.scene(), at = (p) => toMap(p.x, p.y, 20);
    if (kind === 'kick') audio.football('kick', at(s.ball), v);
    else if (kind === 'bounce' && v > 1.5) audio.football('bounce', at(s.ball), Math.min(1, v / 9));
    else if (kind === 'post') { audio.football('post', at(s.ball), Math.min(1, v / 14)); this.stage?.bits.sparks(s.ball); }
    else if (kind === 'net' || kind === 'save' || kind === 'tackle') audio.football(kind, at(s.ball));
    else if (kind === 'whistle' && this.playing) audio.football('whistle', null, s.phase === PHASE.HALF_TIME ? 2 : s.phase === PHASE.END ? 3 : 1);
    else if (kind === 'trick') {
      audio.football('trick', at(s.ball));
      if (v >= 100) { this.flair(MOVES[v % 100], TEAMS[player < 5 ? 0 : 1].color); if (this.playing) audio.football('ooh'); }
    } else if (kind === 'super') {
      audio.football('super', at(s.ball));
      this.stage?.thunder(s.ball);
      this.flair('SUPER TIR !', '#ffb52e');
    }
    if (kind === 'net') this.ground?.hit(s.ball);
    else if (kind === 'tackle') this.stage?.bits.dust(s.ball);
    if (kind === 'halftime') this.say('Mi-temps', `${s.score[0]} – ${s.score[1]}`, 4200);
    else if (kind === 'end') this.say('Terminé !', '', 1300);
  }

  // band: a strip in that colour across the bottom of the picture, for a goal
  say(title, sub = '', ms = 2500, color = '#fff', band = false) {
    if (!this.playing) return;
    const el = $('footSay'), [a, b] = el.children;
    a.textContent = title; b.textContent = sub;
    el.style.setProperty('--c', color);
    el.classList.toggle('band', band);
    el.classList.add('on');
    clearTimeout(this.sayTimer);
    this.sayTimer = setTimeout(() => el.classList.remove('on'), ms);
  }

  // The name of a move, thrown on the picture.
  flair(text, color) {
    if (!this.playing) return;
    const el = $('footFlair');
    el.textContent = text; el.style.color = color;
    el.classList.remove('on');
    void el.offsetWidth; // starts the animation again
    el.classList.add('on');
  }

  pause(on) {
    $('footPause').classList.toggle('hidden', !on);
    this.controls.reset();
    this.controls.on = !on;
    this.controls.used = performance.now();
  }

  // The campus takes the player out.
  end() { this.stop(); }

  // The match as it stands for whoever plays it, or null.
  score() {
    const s = this.playing && this.last;
    return s ? { points: [...s.score], side: s.me < 5 ? 0 : 1, over: s.phase === PHASE.END } : null;
  }

  // Out of the campus: the other maps have no pitch. The goals are kept for the next visit.
  dispose() {
    this.stop();
    clearTimeout(this.sayTimer);
    this.ground?.removeFromParent();
  }

  // Ends the match for this page, watched or played.
  stop() {
    this.turn++;
    this.match?.close();
    this.stage?.dispose();
    this.match = this.stage = this.last = null;
    this.humans = [];
    this.opening = false;
    if (!this.playing) return false;
    this.playing = false;
    floodlight(false);
    this.game.camera.updateProjectionMatrix();
    this.controls.on = false; this.controls.reset();
    $('foot').classList.add('hidden'); $('footPause').classList.add('hidden');
    this.flow.hide();
    $('footSay').classList.remove('on'); $('footFlair').classList.remove('on');
    this.game.lost();
    setAddress('/');
    return true;
  }

  leave(message) { if (this.stop()) this.game.left(message); this.polled = 0; }

  lost(code) {
    if (this.playing) this.leave(code === CLOSE_IDLE ? 'Sorti du match : plus personne aux commandes.' : 'Connexion au match perdue.');
    else { if (this.opening) this.game.toast('Le terrain de foot est fermé pour le moment.'); this.stop(); }
  }

  // Bodies of the campus whose owner is on the pitch: [room code, player id]
  hides(room, id) { return this.humans.some((h) => h.campus?.[0] === room && h.campus[1] === id); }

  async poll(now) {
    if (document.hidden || now - this.polled < POLL) return;
    this.polled = now;
    try { this.list = await (await fetch('/foot/matches', { cache: 'no-store' })).json(); } catch { return; }
  }

  // Every frame on the campus.
  update(dt) {
    const now = performance.now(), at = this.game.at(); // where one is, in units
    if (!here) {
      if (at && now - this.asked > POLL && Math.hypot(at[0] - PITCH.x, at[1] - PITCH.y) < SEEN) { this.asked = now; fetched().catch(() => {}); }
      return;
    }
    this.setUp();
    this.poll(now);
    if (at && !this.ground?.parent) this.game.scene.add(this.ground ??= ground());
    this.ground?.swing(dt);
    if (!this.playing && !this.opening && at) {
      const d = Math.hypot(at[0] - PITCH.x, at[1] - PITCH.y);
      if (!this.match && this.list.length && d < NEAR && !this.watching) {
        this.watching = true;
        this.open({ t: 'watch', code: this.list[0].code }).catch(() => {}).finally(() => { this.watching = false; });
      } else if (this.match && d > NEAR * 1.25) this.stop();
    }
    const { match, stage } = this;
    if (!match || !stage) return;
    match.update(dt, () => this.controls.read());
    if (!match.ready) return;
    const s = this.last = match.scene();
    stage.draw(s, dt, this.playing, (p) => {
      if (this.playing || Math.hypot(p.vx, p.vy) > 2) this.game.audio.step(toMap(p.x, p.y), 0.25);
    });
    if (this.playing) this.hud(now, s);
  }

  // Where one listens from: between the camera and the play.
  get ear() { return this.game.camera.position.clone().lerp(this.stage.ball.getWorldPosition(new THREE.Vector3()), 0.75); }
  // What the eye gets used to: the camera of a match is behind a wall.
  get eye() { return this.stage.middle(); }

  film(camera, dt) {
    if (this.last) this.stage?.look(camera, this.last, dt);
    this.stage.apron.visible = true;
  }

  hud(now, s) {
    const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    const c = Math.max(0, Math.ceil(s.clock));
    const warm = s.phase === PHASE.WARMUP;
    $('foot').classList.toggle('warm', warm);
    text('footClock', warm ? `Coup d’envoi dans ${Math.ceil(s.left)} s` : `${s.half ? '2e' : '1re'}  ${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`);
    text('footGoals', `${s.score[0]} – ${s.score[1]}`);
    $('foot').classList.toggle('still', s.phase === PHASE.GOAL || s.phase === PHASE.HALF_TIME || s.phase === PHASE.END); // nothing to do: the picture is left clear
    const team = s.me < 5 ? 0 : 1, theirs = s.owner >= 0 && (s.owner < 5 ? 0 : 1) !== team;
    const full = s.style[team] >= 1, [ours, , others] = $('footStyle').children;
    [ours, others].forEach((e, i) => { e.style.setProperty('--k', Math.round(s.style[i] * 100) + '%'); e.classList.toggle('full', s.style[i] >= 1); });
    $('foot').classList.toggle('super', full && !theirs);
    $('foot').classList.toggle('rest', s.rest > 0 && !theirs); // no move for a moment
    if (theirs !== this.theirs || full !== this.full) {
      Object.assign(this, { theirs, full });
      const does = theirs ? [['Changer', 'switch'], ['Tacle', 'tackle'], ['Presser', 'press'], ['Glissade', 'slide']] : [['Passe', 'pass'], full ? ['SUPER', 'super'] : ['Tir', 'shoot'], ['Profondeur', 'through'], ['Geste', 'trick']];
      ['b-pass', 'b-shoot', 'b-through', 'b-trick'].forEach((b, i) => {
        const button = $('foot').querySelector('.' + b), [name, icon] = does[i];
        button.lastElementChild.textContent = name;
        button.querySelector('use').setAttribute('href', '#f-' + icon);
      });
    }
    if (this.flow.draw(s, team)) this.controls.reset();
    const doze = now - this.controls.used > DOZE;
    const mates = this.humans.filter((h) => h.team === team).length, them = this.humans.length - mates;
    text('footHint', doze ? 'L’ordinateur joue pour toi : touche une commande pour reprendre'
      : warm ? 'Tout le campus est prévenu, les places vides vont aux ordinateurs'
      : s.phase === PHASE.KICKOFF ? `Tu joues avec les ${TEAMS[team].name}, vers la ${team ? 'gauche' : 'droite'}  ·  ${mates} contre ${them} et des ordinateurs`
        : document.documentElement.classList.contains('touch') ? '' : theirs ? 'J changer de joueur · K tacle · I glissade · L presser · Maj sprint' : full ? 'Style au maximum : tiens K pour un super tir' : 'J passe · K tir · L profondeur · I geste · Maj sprint');
    text('footNet', `${Math.round(this.match.rtt)} ms`);
    $('footPower').classList.toggle('on', s.charge > 0.02);
    if (s.charge > 0.02) $('footPower').firstElementChild.style.width = s.charge * 100 + '%';
    if (s.phase === PHASE.KICKOFF && s.left > 0) {
      const n = Math.ceil(s.left);
      if (this.count !== n) { this.count = n; this.say(String(n), '', 900); }
    } else if (this.count) { this.count = 0; this.say('C’est parti !', '', 700); }
    if (now - this.controls.used < 1000) this.game.touched(now);
  }
}
