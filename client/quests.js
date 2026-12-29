// The quests on screen: the list, the exam and its correction, and the banner when one is achieved.
// The server draws the questions and grades them (crates/server/src/quests.rs); the browser keeps the progress.
import { EXAMS, QUESTS, cleanProgress, passed, questDone } from '/shared/quests.js';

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
    $('questCount').textContent = `Missions ${done}/${QUESTS.length}`;
    $('questList').replaceChildren(...QUESTS.map((q) => {
      const ok = questDone(q, this.progress), box = el('section', ok ? 'quest done' : 'quest', '', el('h3', '', (ok ? '✓ ' : '') + q.title), el('p', '', q.about));
      if (q.steps) box.append(el('ul', '', '', ...Object.entries(q.steps).map(([id, title]) => {
        const g = this.progress[q.id][id], good = g !== undefined && passed(g);
        return el('li', good ? 'done' : '', '', el('span', '', (good ? '✓ ' : '') + title), el('b', '', g === undefined ? '–' : `${g}/20`));
      })));
      return box;
    }));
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
    if (m.no) { this.chooseExam(m.no === 'place' ? 'Les examens se passent dans un amphi.' : 'Cet examen n’existe pas.'); return; }
    this.sheet = { subject: m.s, questions: m.q, answers: m.q.map(() => -1) };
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

  hand() {
    if (!this.sheet) return;
    for (const b of $('examMenu').querySelectorAll('button, input')) b.disabled = true;
    this.send({ t: 'answers', a: this.sheet.answers });
  }

  onGrade(m) {
    if (!this.sheet || this.sheet.subject !== m.s) return;
    const { questions, answers } = this.sheet;
    this.sheet = null;
    this.page(`${EXAMS[m.s]} : ${m.g}/20`, m.ok ? 'Validé.' : 'Pas validé : il faut plus de 10. Le rattrapage est ouvert.', questions.map(({ q, c }, i) => {
      const right = m.r[i], mine = answers[i], box = el('div', mine === right ? 'question right' : 'question wrong', '', el('b', '', `${i + 1}. ${q}`));
      box.append(el('p', 'yes', '✓ ' + c[right]));
      if (mine !== right) box.append(el('p', 'no', mine < 0 ? 'Sans réponse' : '✗ ' + c[mine]));
      box.append(el('p', 'why', m.w[i]));
      return box;
    }), [['Un autre examen', () => this.chooseExam(), 'primary'], ['Sortir de l’amphi', this.close]]);
    const first = m.ok && !passed(this.progress.exams[m.s] ?? 0);
    if (first) this.banner('Matière validée', `${EXAMS[m.s]}, ${m.g}/20`);
    this.update((p) => { p.exams[m.s] = Math.max(p.exams[m.s] ?? 0, m.g); }); // after: the whole quest is worth more than one exam
  }
}
