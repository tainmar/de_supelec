// The leaderboards: Counter-Supélec, football, exams. The server counts (crates/server/src/results.rs).
import { EXAMS } from '/shared/quests.js';

const $ = (id) => document.getElementById(id);
const n = (count, one, many = one + 's') => `${count} ${count > 1 ? many : one}`;
const SUBJECTS = Object.keys(EXAMS).length;
const BOARDS = [
  ['cs', 'Counter-Supélec', (l) => [n(l.won, 'victoire'), `${n(l.points, 'élimination')} · ${n(l.played, 'match', 'matchs')}`]],
  ['foot', 'Foot dans le Cratère', (l) => [n(l.won, 'victoire'), `${n(l.points, 'but')} · ${n(l.played, 'match', 'matchs')}`]],
  ['exams', 'Tronc commun', (l) => [l.average.toLocaleString('fr', { maximumFractionDigits: 1 }) + '/20', `${l.passed}/${SUBJECTS} matières validées`]],
];
function el(tag, className, ...children) {
  const e = Object.assign(document.createElement(tag), { className });
  e.append(...children);
  return e;
}

// me: the nickname of whoever looks, if it is reserved
export async function loadRanks(me) {
  $('ranksBody').replaceChildren(el('p', 'hint', 'Chargement…'));
  let boards;
  try {
    const res = await fetch('/leaderboards');
    if (!res.ok) throw new Error(res.status);
    boards = await res.json();
  } catch {
    $('ranksBody').replaceChildren(el('p', 'hint', 'Les classements ne répondent pas pour le moment.'));
    return;
  }
  $('ranksBody').replaceChildren(...BOARDS.map(([id, title, say]) => {
    const lines = boards[id].map((line) => {
      const [main, more] = say(line);
      return el('li', line.name === me ? 'me' : '', el('span', '', line.name), el('b', '', main), el('small', '', more));
    });
    return el('section', '', el('h3', '', title), lines.length ? el('ol', '', ...lines) : el('p', 'hint', 'Personne encore : la place est libre.'));
  }));
}
