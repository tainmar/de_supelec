// The quests on screen: the list, the exam and its correction, and the banner when one is achieved.
// The server draws the questions and grades them (crates/server/src/quests.rs); the browser keeps the progress,
// and so does the server for somebody signed in.
import { EXAMS, QUESTS, cleanProgress, errandTarget, passed, questDone, questState } from '../shared/quests.js';

const KEY = 'desupelec.quests';
const $ = (id) => document.getElementById(id);
function el(tag, className = '', text = '', ...children) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  e.append(...children);
  return e;
}

export class Quests {
  // send(message); onDone(): a quest or an exam was just achieved; close(): back to the game
  constructor({ send, onDone, close }) {
    Object.assign(this, { send, onDone, close });
    this.load();
    this.errands = [];
    this.sheet = null; // the exam in progress: { subject, questions, answers }
    // another tab may have played meanwhile
    window.addEventListener('storage', (e) => { if (e.key === KEY) { this.load(); this.render(); } });
    $('questClose').addEventListener('click', close);
    this.render();
  }

  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage unavailable */ }
    this.progress = cleanProgress(saved);
  }

  // Changes the progress, and announces the quests it completes.
  update(change) {
    this.load();
    const before = QUESTS.filter((q) => questDone(q, this.progress));
    change(this.progress);
    try { localStorage.setItem(KEY, JSON.stringify(this.progress)); } catch { /* kept until the page closes */ }
    this.render();
    for (const q of QUESTS) if (!before.includes(q) && questDone(q, this.progress)) this.banner('Mission accomplie', q.title);
  }

  // What the server remembers of somebody who signs in, on top of what this browser does. No banner: it is not news.
  merge(done) {
    this.load();
    const theirs = cleanProgress(done);
    for (const { id, steps } of QUESTS) {
      if (!steps) { if (theirs[id]) this.progress[id] = true; continue; }
      for (const [s, g] of Object.entries(theirs[id])) this.progress[id][s] = Math.max(this.progress[id][s] ?? 0, g);
    }
    try { localStorage.setItem(KEY, JSON.stringify(this.progress)); } catch { /* kept until the page closes */ }
    this.render();
  }

  // The server says that a quest without steps is achieved.
  achieved(id) {
    if (QUESTS.some((q) => q.id === id && !q.steps)) this.update((p) => { p[id] = true; });
  }

  banner(title, text) {
    $('questDone').replaceChildren(el('b', '', title), el('span', '', text));
    $('questDone').classList.remove('hidden');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => $('questDone').classList.add('hidden'), 7000);
    this.onDone();
  }

  render() {
    const done = QUESTS.filter((q) => questDone(q, this.progress)).length;
    this.count = `Missions ${done + this.errands.filter((q) => q.badge).length}/${QUESTS.length + this.errands.length}`;
    if (!this.followed) $('questCount').textContent = this.count;
    $('questList').replaceChildren(...QUESTS.map((q) => el('li', questDone(q, this.progress) ? 'done' : '', '',
      el('span', '', q.title), el('small', '', q.where), el('b', '', questState(q, this.progress)))));
  }

  // ---------------------------------------------------------------- errands around Gif

  // Like the roster, a badge belongs to the visit. The server sends the same book after a network cut.
  arrive(errands = [], back = false) {
    const keep = back && this.followed?.q;
    this.errands = errands;
    this.followed = errands.find((q) => q.q === keep && !q.badge);
    this.render();
    $('switchMissions').classList.toggle('hidden', !errands.length);
    if (!errands.length) {
      // The PC reuses this menu in the match, where only the classic objectives apply.
      $('errands').classList.add('hidden');
      $('errands').replaceChildren();
      $('switchMissions').onclick = null;
      this.target(null);
      return;
    }
    if (back && !keep && $('errands').classList.contains('hidden')) return;
    if (!$('questMenu').classList.contains('hidden')) this.open();
  }

  open() {
    if (!this.errands.length) return;
    if (this.followed) this.visit(this.followed);
    else this.listErrands();
  }

  listErrands(classic = false) {
    this.followed = null;
    const list = $('errands'), tab = $('switchMissions');
    list.classList.toggle('hidden', classic);
    tab.textContent = classic ? 'Missions courtes' : 'Matchs et examens';
    tab.onclick = () => this.listErrands(!classic);
    if (classic) return;
    const buttons = this.errands.map((stop) => {
      const b = el('button', '', '', el('b', '', stop.title), stop.badge
        ? el('span', 'finished', '✓ ' + stop.badge)
        : el('small', '', `${stop.place} · ${stop.n + 1}/4`));
      b.disabled = !!stop.badge;
      b.onclick = () => this.visit(stop);
      return b;
    });
    list.replaceChildren(el('p', 'hint', 'En solo · 2 à 5 min · Badges pour cette visite'), el('div', 'stops', '', ...buttons));
    list.parentElement.scrollTop = 0;
  }

  visit(stop) {
    this.followed = stop;
    $('errands').classList.remove('hidden');
    $('switchMissions').textContent = 'Toutes les missions';
    $('switchMissions').onclick = () => this.listErrands();
    this.showStop(stop);
    this.send({ t: 'errand', q: stop.q });
  }

  onErrand(page) {
    const stop = this.errands.find((q) => q.q === page.q);
    if (!stop || page.n < stop.n) return;
    const gained = page.badge && !stop.badge;
    Object.assign(stop, { n: page.n, place: page.place, at: page.at, badge: page.badge });
    if (gained) {
      this.banner('Badge obtenu', page.badge);
      this.render();
    }
    if (this.followed !== stop) {
      // The player may have gone back to the list before the reply arrived.
      if (!this.followed && !$('errands').classList.contains('hidden') && !$('questMenu').classList.contains('hidden')) this.listErrands();
      return;
    }
    if (page.badge) this.listErrands();
    else this.showStop(stop, page);
  }

  showStop(stop, page = {}) {
    const list = $('errands');
    list.replaceChildren(el('p', 'hint', `${stop.title} · ${stop.n + 1}/4`));
    if (page.choices) {
      list.append(el('b', 'speaker', page.who), el('p', 'speech', page.line));
      if (page.hint) list.append(el('p', 'hint', page.hint));
      const buttons = page.choices.map((text, pick) => {
        const b = el('button', '', text);
        b.onclick = () => {
          for (const other of buttons) other.disabled = true;
          this.send({ t: 'errand', q: stop.q, n: page.n, pick });
        };
        return b;
      });
      list.append(el('div', 'answers', '', ...buttons));
    } else {
      list.append(el('b', 'speech', stop.place), el('p', '', 'Suis le repère jaune du plan. Sur place, rouvre les missions pour parler.'));
    }
    list.parentElement.scrollTop = 0;
  }

  // Called as the plan turns. Change the text only when the destination or the floor changes.
  target(me) {
    const goal = errandTarget(this.followed, me);
    const label = goal ? goal.near ? 'Parler' : `${goal.text} ${goal.level}`.trim() : '';
    if ($('errandTouch').textContent !== label) {
      $('errandTouch').textContent = label;
      $('errandTouch').parentElement.classList.toggle('arrived', !!goal?.near);
      $('questCount').textContent = label || this.count;
    }
    return goal;
  }

  // ---------------------------------------------------------------- exams

  // The page of the exam: its title, what it holds, its buttons.
  page(title, about, body, buttons) {
    $('examTitle').textContent = title;
    $('examAbout').textContent = about;
    $('examBody').replaceChildren(...body);
    $('examButtons').replaceChildren(...buttons.map(([text, action, className = '']) => {
      const b = el('button', className, text);
      b.addEventListener('click', action);
      return b;
    }));
    $('examMenu').querySelector('.panel').scrollTop = 0;
  }

  chooseExam(note = '') {
    this.sheet = null;
    this.page('Examens', note || 'Dix questions à choix multiple, 2 points chacune. Une seule bonne réponse, pas de point négatif. Il faut plus de 10.',
      [el('div', 'subjects', '', ...Object.entries(EXAMS).map(([id, title]) => {
        const g = this.progress.exams[id], b = el('button', g !== undefined && passed(g) ? 'done' : '', '', el('b', '', title), el('span', '', g === undefined ? 'Jamais passé' : `Meilleure note : ${g}/20`));
        b.addEventListener('click', () => this.send({ t: 'exam', s: id }));
        return b;
      }))], [['Sortir de l’amphi', this.close]]);
  }

  onExam(m) {
    if (m.no) { this.chooseExam(m.no === 'place' ? 'Les examens se passent en Mesny, Ferrié, Blondel ou Boucherot.' : 'Cet examen n’existe pas.'); return; }
    this.sheet = { number: m.n, subject: m.s, questions: m.q, answers: m.q.map(() => -1) };
    const { answers } = this.sheet;
    this.page(EXAMS[m.s], 'Une seule bonne réponse par question.', m.q.map(({ q, c }, i) => {
      const box = el('fieldset', 'question', '', el('legend', '', `${i + 1}. ${q}`));
      c.forEach((text, k) => {
        const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'q' + i });
        input.addEventListener('change', () => { answers[i] = k; label(); });
        box.append(el('label', '', '', input, el('span', '', text)));
      });
      return box;
    }), [['Rendre la copie', () => this.hand(), 'primary'], ['Abandonner', () => this.chooseExam()]]);
    const hand = $('examButtons').firstChild;
    const label = () => { const blank = answers.filter((a) => a < 0).length; hand.textContent = blank ? `Rendre la copie (${blank} sans réponse)` : 'Rendre la copie'; };
    label();
  }

  // Is there a sheet that would be lost by leaving now?
  get writing() { return !!this.sheet && !this.sheet.handed; }

  hand() {
    if (!this.writing) return;
    this.sheet.handed = true;
    for (const e of $('examMenu').querySelectorAll('input, .primary')) e.disabled = true; // one may still leave: the grade can be long to come
    this.send({ t: 'answers', a: this.sheet.answers });
  }

  onGrade(m) {
    if (this.sheet?.handed && this.sheet.number === m.n) this.correct(m); // otherwise they are elsewhere, but it counts
    const first = m.ok && !passed(this.progress.exams[m.s] ?? 0);
    if (first) this.banner('Matière validée', `${EXAMS[m.s]}, ${m.g}/20`);
    this.update((p) => { p.exams[m.s] = Math.max(p.exams[m.s] ?? 0, m.g); }); // after: the whole quest is worth more than one exam
  }

  correct(m) {
    const { questions, answers } = this.sheet;
    this.sheet = null;
    this.page(`${EXAMS[m.s]} : ${m.g}/20`, m.ok ? 'Validé.' : 'Pas validé : il faut plus de 10. Le rattrapage est ouvert.', questions.map(({ q, c }, i) => {
      const right = m.r[i], mine = answers[i], box = el('div', mine === right ? 'question right' : 'question wrong', '', el('b', '', `${i + 1}. ${q}`));
      box.append(el('p', 'yes', '✓ ' + c[right]));
      if (mine !== right) box.append(el('p', 'no', mine < 0 ? 'Sans réponse' : '✗ ' + c[mine]));
      box.append(el('p', 'why', m.w[i]));
      return box;
    }), [['Un autre examen', () => this.chooseExam(), 'primary'], ['Sortir de l’amphi', this.close]]);
  }
}
