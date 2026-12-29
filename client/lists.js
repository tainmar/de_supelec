// The student lists on screen: every year, then the videos of the list chosen, in the player of YouTube.
import { LIPDUB, LISTS, TEASER, YEARS } from '/shared/lists.js';

const $ = (id) => document.getElementById(id);
function el(tag, className = '', text = '', ...children) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  e.append(...children);
  return e;
}
function button(text, action, className = '') {
  const b = el('button', className, text);
  b.addEventListener('click', action);
  return b;
}

const ALIVE_FOR = 10 * 60000; // longer than any of the videos

export class ListsMenu {
  // onSound(quiet): a video starts or stops; stillHere(): the player is watching, and touches nothing; close(): back to the game
  constructor({ onSound, stillHere, close }) {
    Object.assign(this, { onSound, stillHere, close });
  }

  page(title, about, body, buttons, playing = false) {
    this.stop();
    $('listsMenu').classList.toggle('playing', playing);
    $('listsTitle').textContent = title;
    $('listsAbout').textContent = about;
    $('listsBody').replaceChildren(...body);
    $('listsButtons').replaceChildren(...buttons, button('Fermer', this.close, 'primary'));
    $('listsMenu').querySelector('.panel').scrollTop = 0;
  }

  // Every year, the one given in sight.
  showYears(year) {
    this.year = year;
    const card = (id, tag, y) => {
      const { name, logo, videos } = LISTS[id], b = button('', () => this.showList(id, tag, y), 'list' + (tag === 'BDE' ? ' won' : ''));
      const picture = el('span', 'logo');
      if (logo) picture.append(Object.assign(new Image(), { src: `/client/assets/listes/${id}.webp`, alt: '', loading: 'lazy' }));
      b.append(picture, el('span', 'about', '', el('b', '', name), el('small', '', `${tag ? tag + ' · ' : ''}${videos ? '▶ ' + (videos.length > 1 ? videos.length + ' vidéos' : 'chorée') : 'pas de vidéo retrouvée'}`)));
      b.disabled = !videos;
      return b;
    };
    const rows = YEARS.toReversed().map(({ year: y, won, lost, open }) => {
      const row = el('section', y === year ? 'year here' : 'year', '', el('h3', '', String(y)));
      if (open) row.append(...open.map((id) => card(id, '', y)), el('p', '', open.length > 1 ? 'Qui a gagné ? Résultat pas retrouvé.' : 'Résultat et adversaire pas retrouvés.'));
      else row.append(card(won, 'BDE', y), ...(lost ? [card(lost, 'BDL', y)] : []));
      return row;
    });
    this.page('Les listes BDE', 'Chaque année, deux listes font campagne : la gagnante devient le BDE, l’autre le BDL. 2010, c’est l’année 2009-2010.', rows,
      [button('▶ Toutes les listes en une vidéo (1993-2013)', () => this.play('Toutes les listes, de 1993 à 2013', '', [[TEASER, 'Présentation des listes']]))]);
    $('listsBody').querySelector('.here')?.scrollIntoView({ block: 'center' });
  }

  showList(id, tag, year) {
    const { name, videos } = LISTS[id];
    this.year = year;
    this.play(name, `${tag ? tag + ' ' : 'Campagne '}${year}`, videos);
  }

  showLipdub() {
    this.play('Lipdub Supélec 2010', '', [[LIPDUB, 'Le lipdub']], false);
  }

  // videos: [[YouTube id, title]]. Nothing is asked of YouTube before this.
  play(title, about, videos, back = true) {
    const frame = el('div', 'video'), link = el('a', 'watchLink', 'Ouvrir dans YouTube ↗');
    link.target = '_blank';
    link.rel = 'noopener';
    const tabs = videos.map(([id, text]) => button(text, () => start(id)));
    const start = (id) => {
      const player = document.createElement('iframe');
      player.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&hl=fr`;
      player.title = title;
      player.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      player.allowFullscreen = true;
      player.referrerPolicy = 'strict-origin-when-cross-origin'; // the player refuses to run without knowing the site
      frame.replaceChildren(player);
      link.href = 'https://www.youtube.com/watch?v=' + id;
      tabs.forEach((b, i) => b.classList.toggle('on', videos[i][0] === id));
      this.watch();
    };
    this.page(title, about, [frame, el('div', 'row videos', '', ...(videos.length > 1 ? tabs : []), link)],
      back ? [button('← Toutes les listes', () => this.showYears(this.year))] : [], true);
    start(videos[0][0]);
  }

  // Clicks inside the player never reach the page: without this, whoever watches to the end is taken for absent.
  watch() {
    this.stop();
    this.onSound(true);
    const until = performance.now() + ALIVE_FOR;
    this.timer = setInterval(() => { if (performance.now() < until && !document.hidden) this.stillHere(); }, 20000);
  }

  stop() {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = 0;
    this.onSound(false);
  }

  // The menu was hidden, by whatever means: the video stops with it.
  closed() {
    this.stop();
    $('listsBody').replaceChildren();
  }
}
