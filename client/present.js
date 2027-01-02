// Who is on the campus, and what one may propose to each: the list that the people button and Tab open.
import { LOOKS } from '/shared/campus.js';

const $ = (id) => document.getElementById(id);
function el(tag, className = '', ...children) {
  const e = Object.assign(document.createElement(tag), { className });
  e.append(...children);
  return e;
}
const capital = (text) => text[0].toUpperCase() + text.slice(1);

let open = null, shown = ''; // the person whose games are unfolded; what was last drawn

// people: [{ id, name, look, me, note, free }]. games: [[name, 'un match de foot']]. waiting: whom one has asked, until they answer.
// propose(id, name of the game). fresh: the list has just been opened
export function drawPresent({ people, games, waiting, propose, fresh }) {
  if (fresh) { open = null; $('presentList').scrollTop = 0; }
  const others = people.filter((p) => !p.me);
  if (!others.some((p) => p.id === open && p.free)) open = null;
  const key = JSON.stringify([people, games, waiting, open]);
  if (key === shown && $('presentList').childElementCount) return; // no redraw under the finger
  shown = key;
  const again = () => drawPresent({ people, games, waiting, propose });
  $('presentAbout').textContent = others.length ? `${people.length} personnes sur le campus, toi compris.` : 'Personne d’autre pour l’instant. Envoie l’adresse à quelqu’un !';
  $('presentList').replaceChildren(...people.map((p) => {
    const face = el('i'), name = el('b', '', p.name), note = el('small', '', waiting === p.id ? 'Proposition envoyée, on attend la réponse…' : p.note);
    face.style.setProperty('--at', Math.max(0, LOOKS.findIndex(([id]) => id === p.look)));
    face.style.setProperty('--many', LOOKS.length);
    const line = el('div', 'who', face, el('span', '', name, note)), row = el('li', p.me ? 'me' : '', line);
    if (p.me) return row;
    const ask = Object.assign(el('button', open === p.id ? '' : 'primary', open === p.id ? 'Annuler' : 'Proposer un jeu'), { disabled: !p.free || waiting !== null });
    ask.addEventListener('click', () => {
      open = open === p.id ? null : p.id;
      again();
      $('presentList').querySelector('.games')?.parentElement.scrollIntoView({ block: 'nearest' }); // the last ones unfold below the edge
    });
    if (p.free && waiting !== p.id) line.append(ask);
    if (open === p.id && waiting === null) {
      row.append(el('div', 'games', ...games.map(([game, what]) => {
        const b = el('button', 'primary', capital(what));
        b.addEventListener('click', () => { open = null; propose(p.id, game); });
        return b;
      })));
    }
    return row;
  }));
}
