// One visit to the table: the lesson the first time, then as many races as one likes. Loaded when somebody plays (index.js).
import * as THREE from '/vendor/three.module.js';
import { dressed, hasBody, peopleReady, visitorReady } from '../../render/players.js';
import { LOOKS } from '/shared/campus.js';
import { CLOSE_IDLE } from '/shared/constants.js';
import { Race } from './race.js';
import { Lesson, TEXTS } from './lesson.js';
import { Stage } from './stage.js';
import { LEVELS, Screen, advice, handover } from './screen.js';
import { Sounds } from './sounds.js';
import { PLACE } from './index.js';
import { CHOKED, DOWN, PERFECT, UP, beatOf, blocked, isDone, missed, overdue } from './rules.js';

const WAIT = 12000;      // ms at most for one's own body to come
const FACES = 6, MORE = 5000; // so many different people around the table, and ms at most to wait for them once one is there oneself
const SHOWN = [1200, 2400]; // ms from the end of a race to its panel: lost, and won, for one to see the glass on the head
const LEARNT = 'relais.learnt', LEVEL = 'relais.level', WON = 'relais.won', BLOCKED = 'relais.glotte';
const START = 46; // ticks between two beats of the band during the lesson: the pace a race starts at
const KEYS = ['Space', 'ArrowDown']; // the screen says the first
const saved = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private browsing */ } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REFUSED = { notfound: 'Ce relais est terminé.', roomfull: 'Il n’y a plus de place à cette table.', full: 'Toutes les tables sont prises.', nametaken: 'Ce pseudo est réservé : change-le ou connecte-toi à l’accueil.' };
const STUDENTS = LOOKS.map(([l]) => l).filter((l) => !/^prof/.test(l));

export class Play {
  // on: { enter(), out(message) }: the player is in, and out by the doing of the game
  constructor(game, table, code, on) {
    Object.assign(this, { game, table, code, on, race: null, stage: null, humans: [], waits: [], pressed: null, ending: null, wish: null, offs: [], misses: [], level: Math.min(LEVELS.length - 1, Number(saved(LEVEL)) || 0), closed: false, in: false, tick: 0, tapping: false });
    this.sounds = new Sounds(game.audio, [PLACE.at[0], PLACE.at[1], PLACE.at[2] + 50]);
    this.screen = new Screen(game.root, {
      leave: () => on.out(),
      again: () => this.again(),
      invite: () => game.invite(`${location.origin}/?game=relais&code=${this.race.code}`, 'Viens boire ton verre au Trophée Ricard'),
      level: (n) => { this.level = n; save(LEVEL, n); this.screen.choose(n); },
      skip: () => this.learnt(),
    }, game.phone);
    this.listen();
    this.open().catch((e) => { console.error(e); if (!this.closed) on.out('Le relais est fermé pour le moment.'); });
  }

  get playing() { return this.in; }
  get cut() { return !!this.race?.link?.lost; }

  // The bodies first: a race does not wait for them. Whoever comes by a link has only their own: the others are asked for.
  async open() {
    this.screen.veil.classList.add('on');
    const hello = this.game.hello(), until = performance.now() + WAIT;
    let there = null; // since when one is there oneself
    this.enter();
    for (let now; !this.closed && (now = performance.now()) < until; await sleep(60)) {
      if (!there && !(peopleReady() && visitorReady(hello.look, 0) && dressed(hello.look))) continue;
      there ??= now;
      const ready = STUDENTS.filter((l) => hasBody(l) && dressed(l)).length;
      if (ready >= FACES || now - there > MORE) break;
      STUDENTS.filter((l) => !hasBody(l)).slice(0, FACES - ready).forEach(dressed);
    }
    if (this.closed) return;
    if (this.code || saved(LEARNT)) this.sit(hello); else this.learn(hello);
  }

  enter() { this.in = true; this.on.enter(); }

  learn(hello) {
    this.race = new Lesson({
      told: (...a) => this.told(...a),
      missed: () => { this.sounds.slam(0.6); this.screen.shake = 1; this.screen.say('Encore !', this.game.phone ? 'Garde le doigt jusqu’au bout de la barre' : 'Garde espace jusqu’au bout de la barre', 1500, 'missed'); },
    });
    this.hello = hello;
    this.seats([hello.look], [0]);
    this.stage.start(this.race.teams);
  }

  // The lesson is over, or passed: now the real one.
  learnt() {
    if (!this.race?.lesson) return;
    save(LEARNT, '1');
    this.race = null;
    this.screen.teach(null);
    this.screen.veil.classList.add('on');
    this.sounds.hush();
    this.stage.dispose(); this.stage = null;
    this.sit(this.hello);
  }

  sit(hello) {
    this.race = new Race({ t: 'play', ...hello, code: this.code || undefined, level: this.level }, {
      text: (m) => this.hear(m),
      told: (...a) => this.told(...a),
      changed: (told) => { if (told?.passed === false) this.told(this.race.side, told, null); }, // the server has the last word
      start: () => this.start(),
      lost: () => { this.pressed = null; this.game.lost(); },
      close: (code) => { if (!this.closed) this.on.out(code === CLOSE_IDLE ? 'Sorti du relais : plus personne au verre.' : 'Connexion au relais perdue.'); },
    });
  }

  hear(m) {
    const { race } = this;
    if (m.t === 'welcome') {
      history.replaceState(null, '', '/?game=relais&code=' + m.code);
    } else if (m.t === 'roster') {
      this.humans = m.humans;
      this.waits = m.waits; // the places of those who came during the race: they play the next one
      if (!this.ending) this.level = m.level;
      this.wear(m.looks);
      this.names();
    } else if (m.t === 'start') { this.level = m.level; this.ending = this.wish = null; this.waits = []; this.wear(m.looks); this.sounds.pour(); }
    else if (m.t === 'end') this.ending = { m, at: performance.now() + (m.again ? 0 : SHOWN[m.won === race.side ? 1 : 0]) };
    else if (m.t === 'asked') this.wish = m.slot === race.slot ? null : { name: this.humans.find((h) => h.slot === m.slot)?.name ?? 'Quelqu’un', until: performance.now() + m.in * 1000 };
    else if (m.t === 'quest') { this.quest = m.q; this.first ??= !saved(WON); }
    else if (m.t === 'idle') this.screen.say('Tu es toujours là ?', `Touche l’écran, ou tu quittes la table dans ${m.s} s`, 6000);
    else if (m.t === 'error') this.on.out(REFUSED[m.k] ?? 'Impossible de jouer.');
  }

  // Who drinks on a side, by place.
  team(side) { return this.humans.filter((h) => h.team === side && !this.waits.includes(h.slot)).sort((a, b) => a.slot - b.slot); }
  get waiting() { return this.waits.includes(this.race.slot); }

  names() {
    const { side } = this.race, [us, them] = [side, 1 - side].map((s) => this.team(s).map((h) => h.name));
    this.alone = !them.length;
    this.screen.names(us.join(', ') || 'Nous', them.join(', ') || `Adversaires · ${LEVELS[this.level] ?? ''}`);
  }

  // Everybody's clothes. Those of people come from afar if they must; a computer makes do with what is there.
  wear(looks) {
    const { side } = this.race, own = [];
    for (const s of [0, 1]) this.team(s).forEach((h, i) => own.push(s * 3 + i));
    this.seats(looks, own, side);
  }

  seats(looks, own, side = 0) {
    const there = STUDENTS.filter((l) => hasBody(l) && dressed(l)), used = new Set(own.map((i) => looks[i])), all = [];
    for (let i = 0; i < 6; i++) {
      const free = there.filter((l) => !used.has(l));
      all[i] = own.includes(i) || (there.includes(looks[i]) && !all.includes(looks[i])) ? looks[i] : free[(i * 2) % free.length] ?? there[i % there.length] ?? 'etudiant1';
      used.add(all[i]);
    }
    if (this.stage && this.stage.side !== side) { this.stage.dispose(); this.stage = null; }
    this.stage ??= new Stage(this.game.scene, this.table, this.race.rules, side, this.game.phone);
    this.stage.dress(all, own);
  }

  start() {
    const { race } = this;
    this.ending = race.state.over ? this.ending : null;
    this.pressed = null;
    this.offs = []; this.misses = [];
    this.drank = false; // whether it has been their turn
    this.stage.start(race.teams);
    this.screen.start();
    this.sounds.hush();
    this.names();
    this.greeted = null;
  }

  // A tap has been judged. before: the team as it was; null when it has only just been told.
  told(side, told, before) {
    const { race, screen, sounds, stage } = this, mine = side === race.side, now = performance.now();
    if (told.verdict === CHOKED) { if (mine) sounds.cough(); } else sounds.gulp(told.verdict, mine ? 1 : 0.3);
    if (!mine) return;
    if (before) screen.verdict(race.rules, before, told, now);
    if (this.tapping && told.verdict !== CHOKED && told.passed === null) this.offs.push(told.tick - (beatOf(race.rules, before, told.tick) ?? told.tick));
    if (told.verdict === PERFECT) stage?.perfect();
    if (told.held && before && blocked(race.rules, before) && !race.lesson) { // the whole glass in one gulp: said how, the first time
      screen.say('Glotte bloquée !', saved(BLOCKED) ? 'Le verre d’un trait' : `Garde ${this.game.phone ? 'le doigt' : 'espace'}, lâche au bout de la barre`, 1600, 'kept');
      save(BLOCKED, '1');
      stage?.perfect();
    }
    if (told.passed === null || race.lesson) return;
    if (told.passed === false) this.misses.push(before ? missed(race.rules, before, told) : 'late');
    const [title, sub, kind] = handover(race.rules, before, race.teams[side], !this.game.phone);
    screen.say(title, sub, told.passed ? 1100 : 1700, kind);
  }

  // ---- the hands
  listen() {
    const box = this.screen.box, when = (e) => { const now = performance.now(); return Math.abs(now - e.timeStamp) < 1000 ? Math.min(now, e.timeStamp) : now; };
    box.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, .end') || e.button > 0) return;
      e.preventDefault();
      try { box.setPointerCapture(e.pointerId); } catch { /* gone already */ }
      this.down(when(e), e.pointerId);
    });
    // a finger that leaves, whatever the way: lifted, taken by the system, out of the screen
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(type, (e) => { if (this.pressed?.id === e.pointerId) this.up(when(e)); });
    // no zoom when one taps twice, no menu when one holds
    box.addEventListener('touchstart', (e) => { if (e.cancelable && !e.target.closest('button')) e.preventDefault(); }, { passive: false });
    box.addEventListener('contextmenu', (e) => e.preventDefault());
    box.addEventListener('selectstart', (e) => e.preventDefault());
    this.key = (e) => {
      if (!this.in || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const on = e.target.closest?.('button');
      if (e.code === 'Escape') this.on.out();
      else if (e.code === 'Enter' && !on && !this.screen.again.classList.contains('hidden')) this.again();
      else if (KEYS.includes(e.code) && !on) this.down(when(e), e.code);
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    this.keyup = (e) => { if (this.pressed?.id === e.code) this.up(when(e)); };
    this.tells = () => { this.drop(); this.tell(); }; // the page goes away
    this.drop = () => { if (this.pressed) this.up(performance.now()); }; // a call, another window, the page in the background: nothing stays down
    this.hidden = () => { if (document.hidden) this.drop(); };
    window.addEventListener('pagehide', this.tells);
    window.addEventListener('blur', this.drop);
    document.addEventListener('visibilitychange', this.hidden);
    document.addEventListener('keydown', this.key, true);
    document.addEventListener('keyup', this.keyup, true);
  }

  // id: the finger or the key, to know it when it leaves.
  down(at, id) {
    if (this.pressed) this.up(at);
    this.pressed = { id };
    this.sip(at, DOWN);
  }

  up(at) {
    this.pressed = null;
    this.sip(at, UP);
  }

  sip(at, way) {
    this.game.touched(performance.now());
    if (!this.race?.ready || this.screen.veil.classList.contains('on')) return;
    this.tapping = true; // the computer drinks too, for whoever sleeps
    this.race.tap(at, way);
    this.tapping = false;
  }

  again() {
    if (!this.race?.again || this.screen.again.disabled) return;
    this.race.again(this.level);
    const others = this.humans.filter((h) => h.slot !== this.race.slot).length;
    this.screen.asked(others ? 'On attend que tout le monde repose son verre…' : 'On remplit les verres…');
  }

  // ---- every picture
  update(dt) {
    const now = performance.now(), { race, stage, screen } = this;
    if (!race?.ready || !stage) return;
    if (race.lesson && race.step(now)) { this.learnt(); return; }
    const tick = this.tick = race.tick(now), { teams, rules, side } = race;
    if (race.myTurn && overdue(rules, race.mine, tick)) { this.tapping = true; race.tap(now, UP); this.tapping = false; this.pressed = null; } // too late whatever the finger does now
    if (stage.gather()) { screen.veil.classList.remove('on'); stage.spare(); }
    stage.draw(teams, tick, dt, (s, kept) => { this.sounds.slam(s === side ? 1 : 0.35); if (s === side && kept !== null) this.sounds.relay(kept); });
    const team = teams[side], over = race.state.over, begin = this.begin(rules);
    this.drank ||= !over && race.myTurn && tick > team.beat;
    // the band follows the gulps until the race ends; in the lesson, slower than any race, it plays at the pace of a start
    if (!over && !this.ending) this.sounds.play(this.sounds.next(race.lesson ? { beat: 0, every: START, tick, now, rate: rules.rate } : { beat: team.beat, every: rules.paces[team.pace], tick, now, rate: rules.rate }));
    if (this.ending && !stage.over) { stage.end(this.ending.m.won, tick); this.sounds.end(this.ending.m.won === side); }
    if (this.ending && now > this.ending.at && !this.ending.shown) { const idle = this.drank && !this.offs.length; this.ending.shown = true; screen.finish(this.ending.m, side, rules, this.alone, this.level, this.first, advice(rules, this.offs, !idle ? '' : `${this.game.phone ? 'Touche l’écran' : 'Appuie sur espace'} quand une gorgée arrive dans le rond.`, this.misses, !this.game.phone), idle); if (this.first) { save(WON, '1'); this.first = false; } }
    if (this.wish && this.ending?.shown) screen.wished(`${this.wish.name} veut sa revanche : départ dans ${Math.max(0, Math.ceil((this.wish.until - now) / 1000))} s`);
    this.words(race, team, tick, begin);
    screen.score(rules, [team, teams[1 - side]], !race.lesson);
    screen.track(rules, team, tick, now, dt, { turn: race.myTurn, tag: (glass) => this.whose(glass), drinks: (glass) => !race.lesson && this.holder(glass) === race.slot, over: over || screen.veil.classList.contains('on') || (!race.lesson && this.waiting), show: !!race.lesson });
  }

  begin(rules) { return this.race.state.start + rules.countIn * rules.paces[0]; }

  words(race, team, tick, begin) {
    const { screen } = this, { rules } = race, mates = race.lesson ? 1 : this.team(race.side).length, done = isDone(rules, team), over = race.state.over;
    screen.teach(race.lesson ? TEXTS[race.teaches].at(this.game.phone ? 0 : -1) : null);
    if (!race.lesson && !over && this.greeted !== race.state.start && !screen.veil.classList.contains('on')) {
      this.greeted = race.state.start;
      if (this.waiting) screen.say('La course est lancée', 'Tu bois à la prochaine', 2500);
      else if (tick < begin - 60) screen.say('À vos verres…', mates === 1 ? 'Tu bois pour trois.' : '', 2600);
    }
    const who = this.humans.find((h) => h.slot === team.drinker), after = !done && this.holder(team.glass + 1) === race.slot;
    const text = mates < 2 || over || done || this.waiting ? '' : race.myTurn ? 'À toi !' : `${who?.name ?? 'L’ordinateur'} boit${after ? ', prépare-toi' : ''}`;
    if (screen.turn.textContent !== text) screen.turn.textContent = text;
    screen.turn.classList.toggle('me', !race.lesson && race.myTurn);
    screen.hint.classList.toggle('hidden', this.game.phone || !!race.lesson || team.glass > 1 || over || this.waiting);
  }

  // Whose a glass of our team is, in a word for the track: alone one drinks them all, and counts them.
  whose(glass) {
    const { race } = this, slot = race.lesson ? null : this.holder(glass);
    if (race.lesson) return 'LE VOISIN';
    if (this.team(race.side).length < 2) return `VERRE ${glass + 1}`;
    return slot === race.slot ? 'À TOI' : (this.humans.find((h) => h.slot === slot)?.name ?? '').toUpperCase();
  }

  // Who drinks a glass of our team, as the server deals them (Table::holder in crates/relay-server).
  holder(glass) {
    const { rules, side } = this.race, all = this.team(side).map((h) => h.slot);
    return glass >= rules.drinkers.length ? null : all.length === 3 ? all[rules.drinkers[glass]] : all[glass % all.length];
  }

  film(camera, dt) {
    const { race, stage } = this;
    if (!stage || !race?.ready) return;
    stage.look(camera, dt);
    this.screen.box.classList.toggle('duel', !!stage.halves); // the seam comes with the picture it cuts, not one later
  }

  score() {
    const { race } = this;
    if (!this.in || !race?.ready || race.lesson) return null;
    return { points: race.teams.map((t) => t.glass), side: race.side, over: race.state.over };
  }

  hides(room, id) { return this.humans.some((h) => h.campus?.[0] === room && h.campus[1] === id); }

  // The campus shows a quest in the middle of the picture, where the next race would be: it is told once there is none.
  tell() { if (this.quest) this.game.quest(this.quest); this.quest = null; }

  close() {
    this.closed = true;
    this.tell();
    this.in = false;
    this.race?.close();
    this.sounds.close();
    this.stage?.dispose();
    this.screen.dispose();
    window.removeEventListener('pagehide', this.tells);
    window.removeEventListener('blur', this.drop);
    document.removeEventListener('visibilitychange', this.hidden);
    document.removeEventListener('keydown', this.key, true);
    document.removeEventListener('keyup', this.keyup, true);
    this.table.glasses.lay();
  }
}
