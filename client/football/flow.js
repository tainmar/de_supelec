// Around a match: during the warm-up one chooses the level and starts at once; at the end one sees how it went, and plays
// again in one tap. The server decides when everybody is ready (crates/football-server/src/room.rs); this only shows it.
import { ACT, PHASE, REMATCH } from './match.js';
import { TEAMS } from './stage.js';

const $ = (id) => document.getElementById(id);
export const LEVELS = [
  { name: 'Facile', says: 'Ils sortent de soirée' },
  { name: 'Moyen', says: 'Ils ont dormi' },
  { name: 'Difficile', says: 'Ils s’entraînent pendant les TD' },
];
const FIRST = 1; // for whoever never chose
const KEY = 'desupelec.football';
const WHISTLE = 1.4; // seconds between the last whistle and the result
const SURE = 400;    // ms: a thumb still on its way to a button of the match does not choose anything
const MOVES = { [ACT.NUTMEG]: 'petit pont', [ACT.ELASTICO]: 'crochet', [ACT.ROULETTE]: 'roulette', [ACT.FLICK]: 'sombrero' };

export const scorers = (all, team) => all.filter((s) => s.team === team).map((s) => s.who + (s.own ? ' (contre son camp)' : '') + (s.goals > 1 ? ` ×${s.goals}` : '')).join(', ');

// The best action, as crates/football-server/src/story.rs tells it.
export function best(b) {
  if (!b) return '';
  const what = {
    super: () => 'super tir',
    solo: () => `${MOVES[b.move]} puis but`,
    trick: () => MOVES[b.move] + (b.beaten > 1 ? `, ${b.beaten} adversaires d’un coup` : ''),
    far: () => `but à ${b.m} m`,
    pass: () => `but sur une passe de ${b.mate}`,
    goal: () => 'but',
  }[b.k]?.();
  return what ? `${b.who} : ${what}${b.late ? ', dans les dernières secondes' : ''}` : '';
}

export class Flow {
  // on: listens until the match is put away; send: to the server of the match; leave: back to the campus
  // touched: they have just chosen something, hence are there
  constructor({ on, send, leave, touched }) {
    Object.assign(this, { send, touched, humans: [], slot: null, result: null, seen: null, since: 0, asked: false, wants: false });
    for (const place of document.querySelectorAll('#foot .flevels')) {
      place.replaceChildren(...LEVELS.map(({ name }, i) => {
        const button = document.createElement('button');
        button.textContent = name;
        on(button, 'click', () => this.choose(i + 1));
        return button;
      }));
    }
    on($('footGo'), 'click', () => this.ready());
    on($('footAgain'), 'click', () => this.ready());
    on($('footHome'), 'click', () => { if (this.sure) leave(); });
  }

  // Let into a match, under this number.
  enter(slot) {
    Object.assign(this, { slot, humans: [], result: null, seen: null, wants: false });
    this.usual();
  }

  // Their own level, for whoever is alone before a match.
  usual() {
    try { this.level ??= Number(localStorage.getItem(KEY)) || FIRST; } catch { this.level = FIRST; /* storage unavailable */ }
    this.send({ t: 'level', n: this.level });
    this.asked = true;
  }

  // The connection is back: what one said meanwhile was heard by nobody.
  back() { if (this.wants) this.send({ t: 'ready' }); }

  hide() { $('footReady').classList.add('hidden'); $('footEnd').classList.add('hidden'); }

  get sure() { return performance.now() - this.since > SURE; }
  get open() { return !$('footEnd').classList.contains('hidden'); }

  choose(level) {
    if (this.open && !this.sure) return;
    this.level = level;
    try { localStorage.setItem(KEY, level); } catch { /* kept until the page closes */ }
    this.send({ t: 'level', n: level });
  }

  // Is there something to be ready for? Then so is this player.
  ready() {
    if ($('footReady').classList.contains('hidden') && !(this.open && this.sure)) return false;
    this.wants = true;
    this.touched();
    this.send({ t: 'ready' });
    return true;
  }

  // Every frame: s is the match (match.js), team the one of this player. Returns true when the result has just appeared.
  draw(s, team) {
    const before = s.phase === PHASE.WARMUP, over = s.phase === PHASE.END && !!this.result && s.left < REMATCH - WHISTLE;
    $('footReady').classList.toggle('hidden', !before);
    $('footEnd').classList.toggle('hidden', !over);
    if (!before && s.phase !== PHASE.END) this.wants = this.asked = false;
    if (over && this.seen !== this.result) this.tell(this.seen = this.result, team);
    else if (!before && !over) return false;
    const fresh = over && this.since === 0;
    if (fresh) this.since = performance.now();
    if (!over) this.since = 0;

    const alone = this.humans.length < 2, mine = !!this.humans.find((h) => h.slot === this.slot)?.ready, count = this.humans.filter((h) => h.ready).length;
    if (mine) this.wants = false;
    if (this.humans.length > 1) this.asked = false; // alone again, they choose again
    else if (!this.asked && this.humans.length) this.usual();
    const agreed = `${count} sur ${this.humans.length} d’accord`;
    for (const place of document.querySelectorAll('#foot .flevels')) {
      place.classList.toggle('hidden', !alone);
      [...place.children].forEach((b, i) => { b.classList.toggle('on', i + 1 === s.level); b.setAttribute('aria-pressed', i + 1 === s.level); });
    }
    const text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    text($('footSays'), alone ? LEVELS[s.level - 1].says : count ? `${agreed} pour commencer` : 'Dès que tout le monde est d’accord');
    text($('footLevelSays'), alone ? LEVELS[s.level - 1].says : agreed);
    const left = ` (${Math.max(0, Math.ceil(s.left))} s)`;
    text($('footGo').firstElementChild, mine ? 'On attend les autres' : alone ? 'Commencer' : 'On commence !');
    text($('footAgain').firstElementChild, (mine ? 'On attend les autres' : this.result?.others ? 'Jouer' : 'Revanche') + left);
    for (const b of [$('footGo'), $('footAgain')]) b.disabled = mine;
    return fresh;
  }

  // others: this player was not in that match
  tell({ score, scorers: all, best: action, others }, team) {
    const [ours, theirs] = [score[team], score[1 - team]];
    $('footEnd').dataset.how = others ? 'others' : ours > theirs ? 'won' : ours < theirs ? 'lost' : 'drawn';
    $('footEndTitle').textContent = others ? 'Match terminé' : ours > theirs ? 'Victoire !' : ours < theirs ? 'Défaite' : 'Match nul';
    $('footResult').textContent = `${score[0]} – ${score[1]}`;
    TEAMS.forEach(({ name }, i) => { const [b, p] = $('footSide' + i).children; b.textContent = name; p.textContent = scorers(all, i); });
    const said = best(action);
    $('footBest').classList.toggle('hidden', !said);
    $('footBest').lastElementChild.textContent = said;
  }
}
