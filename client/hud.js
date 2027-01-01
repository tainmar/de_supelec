// DOM heads-up display, menus and scoreboard. All user-provided strings go through textContent.

import { WEAPONS, EQUIP, TEAM, RULES, equipPrice } from '/shared/constants.js';

const $ = (id) => document.getElementById(id);

export const BUY_LIST = [
  { key: '1', id: 'glock', cat: 'Pistolets' },
  { key: '2', id: 'usp', cat: 'Pistolets' },
  { key: '3', id: 'deagle', cat: 'Pistolets' },
  { key: '4', id: 'mp5', cat: 'Mitraillettes' },
  { key: '5', id: 'ak47', cat: 'Fusils' },
  { key: '6', id: 'm4a1', cat: 'Fusils' },
  { key: '7', id: 'awp', cat: 'Précision' },
  { key: 'P', id: 'p228', cat: 'Pistolets' },
  { key: 'F', id: 'fiveseven', cat: 'Pistolets' },
  { key: 'E', id: 'elite', cat: 'Pistolets' },
  { key: 'M', id: 'm3', cat: 'Fusils à pompe' },
  { key: 'X', id: 'xm1014', cat: 'Fusils à pompe' },
  { key: 'C', id: 'mac10', cat: 'Mitraillettes' },
  { key: 'T', id: 'tmp', cat: 'Mitraillettes' },
  { key: 'U', id: 'ump45', cat: 'Mitraillettes' },
  { key: 'N', id: 'p90', cat: 'Mitraillettes' },
  { key: 'G', id: 'galil', cat: 'Fusils' },
  { key: 'H', id: 'famas', cat: 'Fusils' },
  { key: 'A', id: 'aug', cat: 'Fusils' },
  { key: 'S', id: 'sg552', cat: 'Fusils' },
  { key: 'L', id: 'scout', cat: 'Précision' },
  { key: 'K', id: 'sg550', cat: 'Précision' },
  { key: 'J', id: 'g3sg1', cat: 'Précision' },
  { key: 'I', id: 'm249', cat: 'Soutien' },
  { key: 'V', id: 'hegrenade', cat: 'Grenades' },
  { key: 'Y', id: 'flashbang', cat: 'Grenades' },
  { key: 'O', id: 'smokegrenade', cat: 'Grenades' },
  { key: 'D', id: 'shield', cat: 'Protection' },
  { key: '8', id: 'vest', cat: 'Équipement' },
  { key: '9', id: 'vesthelm', cat: 'Équipement' },
  { key: '0', id: 'defuser', cat: 'Équipement' },
];

const BUY_ERR = {
  dead: 'Vous devez être en vie pour acheter.',
  time: 'Le temps d’achat est écoulé.',
  zone: 'Vous n’êtes pas dans une zone d’achat.',
  team: 'Cet objet n’est pas disponible pour votre équipe.',
  money: 'Vous n’avez pas assez d’argent.',
  incompatible: 'Lâchez d’abord l’arme incompatible avec G.',
  busy: 'Terminez l’action en cours avant d’acheter.',
  owned: 'Vous possédez déjà cet objet.',
  unknown: 'Achat impossible.',
};

// armor: the player's, which changes the price of the helmet
export function itemInfo(id, armor = 0) {
  if (WEAPONS[id]) return { name: WEAPONS[id].name, price: WEAPONS[id].price, team: WEAPONS[id].team || 0 };
  if (EQUIP[id]) return { name: EQUIP[id].name, price: equipPrice(id, armor), team: EQUIP[id].team || 0 };
  return { name: id, price: 0, team: 0 };
}

export const WEAPON_LABEL = {
  ...Object.fromEntries(Object.values(WEAPONS).map(({ id, name }) => [id, name])), bomb: 'Bombe', fall: 'Chute', world: 'Suicide',
};

export class Hud {
  constructor() {
    window.addEventListener('resize', () => { this.measure(); this.fitChat(); });
    this.el = {
      hud: $('hud'), hp: $('hpVal'), armor: $('armorVal'), helmet: $('helmetIcon'), money: $('money'), timer: $('timer'),
      scoreT: $('scoreT'), scoreCT: $('scoreCT'), clip: $('clip'), reserve: $('reserve'), weapon: $('weaponName'),
      killfeed: $('killfeed'), center: $('center'), sub: $('subcenter'), chatLog: $('chatLog'), chatInput: $('chatInput'),
      progress: $('progress'), progressBar: $('progressBar'), progressLabel: $('progressLabel'), scope: $('scope'),
      crosshair: $('crosshair'), hit: $('hitMarker'), damage: $('damage'), aim: $('aimName'), spectate: $('spectate'), badge: $('roomBadge'),
      bomb: $('bombIcon'), kit: $('kitIcon'), net: $('netinfo'), slots: $('slots'), round: $('roundInfo'), dir: $('dmgDir'),
      moneyDelta: $('moneyDelta'),
    };
    this.centerUntil = 0;
    this.lastMoney = null;
  }

  show(v) { this.el.hud.classList.toggle('hidden', !v); }

  setVitals(hp, armor, helmet) {
    this.el.hp.textContent = String(Math.max(0, hp | 0));
    this.el.hp.parentElement.classList.toggle('low', hp <= 25);
    this.el.armor.textContent = String(armor | 0);
    this.el.helmet.classList.toggle('hidden', !helmet);
  }

  setMoney(m) {
    if (this.lastMoney !== null && m !== this.lastMoney) {
      const d = m - this.lastMoney;
      this.el.moneyDelta.textContent = (d > 0 ? '+' : '−') + '$' + Math.abs(d);
      this.el.moneyDelta.className = d > 0 ? 'up show' : 'down show';
      clearTimeout(this._md);
      this._md = setTimeout(() => { this.el.moneyDelta.className = ''; }, 1800);
    }
    this.lastMoney = m;
    this.el.money.textContent = '$ ' + m;
  }

  // mode: weapon mode shown next to its name ('Silencieux', 'Rafale')
  setAmmo(weapon, clip, reserve, mode = '') {
    this.el.weapon.textContent = (WEAPON_LABEL[weapon] || '') + (mode ? ' · ' + mode : '');
    const gun = clip !== undefined && clip !== null;
    this.el.clip.textContent = gun ? String(clip) : '';
    this.el.reserve.textContent = gun ? '/ ' + reserve : '';
    this.el.clip.classList.toggle('low', gun && WEAPONS[weapon] && clip <= Math.ceil(WEAPONS[weapon].clip * 0.2));
  }

  // short: compact names for the touch weapon bar
  setSlots(slots, current, short = false) {
    const parts = [];
    for (const k of [1, 2, 3, 4, 5]) {
      const it = slots && slots[k];
      if (!it) continue;
      if (k === 4) {
        const name = Object.entries(it.counts).filter(([,n])=>n).map(([id,n]) => {
          const label = {hegrenade:'HE', flashbang:'Flash', smokegrenade:'Fum.'}[id];
          return (it.id===id?'›':'') + label + (n>1?' ×'+n:'');
        }).join(' ');
        parts.push({ k, name: short ? WEAPON_LABEL[it.id]+' ×'+it.counts[it.id] : name, active: it.id===current });
        continue;
      }
      parts.push({ k, name: short && it.id === 'deagle' ? 'Deagle' : WEAPON_LABEL[it.id], active: it.id === current });
    }
    const key = JSON.stringify(parts);
    if (key === this._slotsKey) return;
    this._slotsKey = key;
    this.el.slots.replaceChildren(...parts.map((p) => {
      const d = document.createElement('div');
      d.className = 'slot' + (p.active ? ' active' : '');
      d.dataset.slot = p.k;
      const n = document.createElement('b'); n.textContent = String(p.k === 5 ? 5 : p.k);
      const s = document.createElement('span'); s.textContent = p.name;
      d.append(n, s);
      return d;
    }));
  }

  setTimer(text, urgent) {
    this.el.timer.textContent = text;
    this.el.timer.classList.toggle('urgent', !!urgent);
  }

  setScore(t, ct, roundText) {
    this.el.scoreT.textContent = String(t);
    this.el.scoreCT.textContent = String(ct);
    this.el.round.textContent = roundText;
  }

  setIcons(bomb, kit) {
    this.el.bomb.classList.toggle('hidden', !bomb);
    this.el.kit.classList.toggle('hidden', !kit);
  }

  center(text, sub = '', ms = 3500, cls = '') {
    this.el.center.textContent = text;
    this.el.sub.textContent = sub;
    this.el.center.className = cls;
    this.centerUntil = performance.now() + ms;
    this.el.center.parentElement.classList.add('show');
  }

  update(now) {
    if (this.centerUntil && now > this.centerUntil) {
      this.el.center.parentElement.classList.remove('show');
      this.centerUntil = 0;
    }
  }

  kill(killerName, killerTeam, victimName, victimTeam, weapon, hs, mine) {
    const row = document.createElement('div');
    row.className = 'kf' + (mine ? ' mine' : '');
    if (killerName) {
      const k = document.createElement('span'); k.className = 't' + killerTeam; k.textContent = killerName;
      row.append(k);
    }
    const w = document.createElement('em'); w.textContent = ' ' + (WEAPON_LABEL[weapon] || weapon) + (hs ? ' ✦' : '') + ' ';
    const v = document.createElement('span'); v.className = 't' + victimTeam; v.textContent = victimName;
    row.append(w, v);
    this.el.killfeed.prepend(row);
    while (this.el.killfeed.children.length > 6) this.el.killfeed.lastChild.remove();
    setTimeout(() => row.remove(), 7000);
  }

  chat(name, team, text, { teamOnly = false, dead = false, system = false } = {}) {
    const row = document.createElement('div');
    row.className = 'chatline';
    if (system) {
      row.classList.add('sys');
      row.textContent = text;
    } else {
      const n = document.createElement('span');
      n.className = 't' + team;
      n.textContent = (dead ? '*MORT* ' : '') + (teamOnly ? '(Équipe) ' : '') + name;
      const m = document.createElement('span');
      m.textContent = ' : ' + text;
      row.append(n, m);
    }
    this.el.chatLog.append(row);
    while (this.el.chatLog.children.length > 8) this.el.chatLog.firstChild.remove();
    this.fitChat();
    setTimeout(() => row.classList.add('fade'), 9000);
  }

  // On a phone in a match, the last lines that have room above the stick (style.css); the last four once the chat is open.
  fitChat() {
    const log = this.el.chatLog, rows = [...log.children];
    for (const row of rows) row.classList.remove('over');
    for (const row of rows.slice(0, -1)) {
      if (log.scrollHeight <= log.clientHeight) break;
      row.classList.add('over');
    }
  }

  // Somewhere else: what was said and shown in the place one leaves stays there.
  forget() {
    this.el.chatLog.replaceChildren();
    this.el.killfeed.replaceChildren();
    this.el.center.parentElement.classList.remove('show');
    this.centerUntil = 0;
  }

  progress(label, frac) {
    if (frac === null) { this.el.progress.classList.add('hidden'); return; }
    this.el.progress.classList.remove('hidden');
    this.el.progressLabel.textContent = label;
    this.el.progressBar.style.width = (Math.max(0, Math.min(1, frac)) * 100).toFixed(1) + '%';
  }

  crosshair(gap, visible) {
    this.el.crosshair.style.setProperty('--gap', gap.toFixed(1) + 'px');
    this.el.crosshair.classList.toggle('hidden', !visible);
  }

  // A bullet of ours touched an enemy: white, yellow for the head, larger and red when it kills.
  hitMarker(head, kill) {
    const el = this.el.hit;
    if (!kill && el.classList.contains('kill') && performance.now() - this.killAt < 350) return; // do not cut a kill short
    if (kill) this.killAt = performance.now();
    el.className = '';
    void el.offsetWidth;
    el.className = 'show' + (kill ? ' kill' : head ? ' head' : '');
  }

  scope(on) { this.el.scope.classList.toggle('hidden', !on); }

  damageFlash(dirDeg) {
    this.el.damage.classList.remove('flash');
    void this.el.damage.offsetWidth;
    this.el.damage.classList.add('flash');
    if (dirDeg !== null && dirDeg !== undefined) {
      this.el.dir.style.setProperty('--rot', dirDeg.toFixed(0) + 'deg');
      this.el.dir.classList.remove('show');
      void this.el.dir.offsetWidth;
      this.el.dir.classList.add('show');
    }
  }

  aimName(name, team, friendly) {
    if (!name) { this.el.aim.textContent = ''; return; }
    this.el.aim.textContent = (friendly ? 'Allié : ' : 'Ennemi : ') + name;
    this.el.aim.className = 't' + team;
  }

  useHint(label) {
    const el = this.el.aim, text = label ? '[E]  ' + label : '';
    if (el.textContent === text) return;
    el.textContent = text;
    el.className = label ? 'use' : '';
    this.measure();
  }
  // where it is, for what is drawn around it
  measure() { this.hintBox = this.el.aim.className === 'use' ? this.el.aim.getBoundingClientRect() : null; }

  spectate(text) { this.el.spectate.textContent = text || ''; }

  badge(code) { this.el.badge.textContent = 'Partie ' + code; }

  net(text) { this.el.net.textContent = text; }

  buyResult(ev) {
    if (ev.ok) return;
    this.chat('', 0, BUY_ERR[ev.r] || BUY_ERR.unknown, { system: true });
  }
}

// ------------------------------------------------------------------ scoreboard

// Who is on the open campus.
export function renderPresent(roster, myId) {
  const list = document.createElement('div');
  list.className = 'sbteam';
  const table = document.createElement('table');
  for (const p of [...roster.values()].sort((a, b) => a.name.localeCompare(b.name))) {
    const tr = document.createElement('tr');
    if (p.id === myId) tr.className = 'me';
    for (const c of [p.name, p.away ? 'Absent' : '', p.ping + ' ms']) { const td = document.createElement('td'); td.textContent = c; tr.append(td); }
    table.append(tr);
  }
  list.append(table);
  $('scoreboardBody').replaceChildren(list);
  $('scoreboardSpecs').textContent = roster.size > 1 ? `${roster.size} personnes sur le campus` : 'Personne d’autre pour l’instant : envoie l’adresse du site à quelqu’un.';
}

export function renderScoreboard(roster, myId, scores) {
  const teams = { [TEAM.T]: [], [TEAM.CT]: [], [TEAM.SPEC]: [] };
  for (const p of roster.values()) (teams[p.team] || teams[TEAM.SPEC]).push(p);
  for (const k of Object.keys(teams)) teams[k].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  const build = (team, title, score) => {
    const wrap = document.createElement('div');
    wrap.className = 'sbteam t' + team;
    const h = document.createElement('div');
    h.className = 'sbhead';
    const ht = document.createElement('span'); ht.textContent = title;
    const hs = document.createElement('span'); hs.textContent = score !== null ? String(score) : '';
    h.append(ht, hs);
    wrap.append(h);
    const table = document.createElement('table');
    const thead = document.createElement('tr');
    for (const c of ['Joueur', '', 'Frags', 'Morts', 'Ping']) { const th = document.createElement('th'); th.textContent = c; thead.append(th); }
    table.append(thead);
    for (const p of teams[team]) {
      const tr = document.createElement('tr');
      if (p.id === myId) tr.className = 'me';
      if (!p.alive && team !== TEAM.SPEC) tr.classList.add('dead');
      const cells = [p.name, (p.bomb ? 'Bombe' : '') + (!p.alive && team !== TEAM.SPEC ? ' Mort' : '') + (p.away ? ' Absent' : ''), p.kills, p.deaths, p.ping];
      for (const c of cells) { const td = document.createElement('td'); td.textContent = String(c); tr.append(td); }
      table.append(tr);
    }
    wrap.append(table);
    return wrap;
  };
  const root = $('scoreboardBody');
  root.replaceChildren(
    build(TEAM.CT, 'Anti-Terroristes', scores ? scores[1] : 0),
    build(TEAM.T, 'Terroristes', scores ? scores[0] : 0),
  );
  const specs = teams[TEAM.SPEC].map((p) => p.name + (p.away ? ' (absent)' : '')).join(', ');
  $('scoreboardSpecs').textContent = specs ? 'Spectateurs : ' + specs : '';
}

export function renderBuyMenu(team, money, armor, onBuy, slots = {}) {
  const root = $('buyList');
  const cats = new Map();
  for (const b of BUY_LIST) {
    const info = itemInfo(b.id, armor);
    if (!cats.has(b.cat)) cats.set(b.cat, []);
    cats.get(b.cat).push({ ...b, ...info });
  }
  const layout = [['Pistolets', 'Fusils à pompe'], ['Mitraillettes', 'Soutien', 'Protection'], ['Fusils','Grenades'], ['Précision', 'Équipement']];
  const frag = layout.map(() => document.createElement('div'));
  for (const [cat, list] of cats) {
    const col = document.createElement('div');
    col.className = 'buycat';
    const h = document.createElement('h3'); h.textContent = cat;
    col.append(h);
    for (const it of list) {
      const btn = document.createElement('button');
      btn.className = 'buyitem';
      btn.dataset.buy = it.id;
      const wrongTeam = it.team && it.team !== team;
      const count = slots[4]?.counts[it.id] || 0;
      const limit = WEAPONS[it.id]?.limit;
      const owned = (limit && count >= limit) || (it.id === 'shield' && slots[1]?.id === 'shield');
      btn.disabled = !!wrongTeam || money < it.price || !!owned;
      const k = document.createElement('b'); k.textContent = it.key;
      const n = document.createElement('span'); n.textContent = it.name + (count ? ' · ' + count + '/' + limit : '');
      const p = document.createElement('i'); p.textContent = '$' + it.price;
      btn.append(k, n, p);
      if (wrongTeam) btn.title = it.team === TEAM.T ? 'Terroristes uniquement' : 'Anti-Terroristes uniquement';
      btn.addEventListener('click', () => onBuy(it.id));
      col.append(btn);
    }
    frag[layout.findIndex((column) => column.includes(cat))].append(col);
  }
  root.replaceChildren(...frag);
  $('buyMoney').textContent = '$ ' + money;
}

export { RULES };
