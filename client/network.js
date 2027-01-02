// What comes from the server and goes to it, and what is played here before its answer.

import * as THREE from '/vendor/three.module.js';
import { WORDS } from '/shared/places.js';
import { TICK_DT, WEAPONS } from '/shared/constants.js';
import { currentItem, simulateCmd, unpackSimState } from '/shared/sim.js';
import { playerBox, rayPlayer } from '/shared/hitzones.js';
import { q2t } from './render/world.js';
import { LandingDip, StepSmoother } from './feel.js';
import { hasBody, loadPlayers } from './render/players.js';
import { holdOn } from './render/marks.js';
import { beyond, openTo, throughPane } from './render/fragile.js';
import { renderBuyMenu, WEAPON_LABEL } from './hud.js';
import { isNewcomer } from './guide.js';
import { newsOf } from './link.js';
import { setAddress } from './page.js';
import { $, CT, DEG, params, playerName, playerTeam, quality, renderTime, S, serverNow, store, T } from './state.js';
import { arms, audio, bodyNormals, chase, effects, fallen, hud, people, renderer, scene, utility, viewModel } from './stage.js';
import { muzzleOf, sayAloud, spawnCorpse, viewMuzzleWorld } from './others.js';
import {
  account, back, buy, campus, deeds, guide, homeAddress, isCut, lobbyBusy, lobbyMsg, memory, onMatch, onNewGame, onNewPlay,
  onOffer, onOffered, onUnoffer, openTeamMenu, quests, refreshPresent, savedName, showScreen, startDoing, toast, VISIT,
} from './lobby.js';
import { answers, autoFire, currentButtons, facing, lockPointer, showScores, touch } from './controls.js';


// ------------------------------------------------------------------ networking

export function send(obj) {
  S.link?.send(obj);
}
// For what the player expects to arrive, now or once the network is back.
export function sendSurely(obj) {
  if (!(S.link?.keep(obj) ?? true)) toast('Trop de messages en attente : celui-ci ne partira pas');
  else if (isCut()) toast('Ce sera envoyé dès le retour du réseau');
}

// Tells the server that someone is there: it shows as away, then removes, those who touch nothing (RULES.awayAfter, idleKick).
const INPUT_EVERY = 2000;
let inputSent = 0;
export function reportInput(now = performance.now()) {
  if (!S.connected || now - inputSent < INPUT_EVERY) return;
  inputSent = now;
  send({ t: 'input' });
}


export function onMessage(m) {
  switch (m.t) {
    case 'welcome': onWelcome(m); break;
    case 'error': {
      const msgs = { notfound: 'Partie introuvable. Vérifiez le code.', full: 'Le serveur est plein.', roomfull: 'La partie est pleine.', nametaken: 'Ce pseudo est réservé.' };
      lobbyMsg(msgs[m.k] || 'Erreur.');
      if (m.k === 'nametaken') account.refused();
      S.link?.leave();
      quality.leave(); // refused: it no longer arrives, and whoever reads that may stay on this screen
      lobbyBusy(false);
      break;
    }
    case 's': onSnapshot(m); break;
    case 'r': onRoster(m); break;
    case 'heard': if (m.no) toast('Trop de messages d’un coup : le dernier n’est pas parti'); break;
    case 'chat': {
      if (m.c <= S.said) break; // told again after a cut, in case it had not arrived
      S.said = m.c;
      const p = { name: m.n, team: m.tm };
      if (S.stroll && !m.old) sayAloud(m.id, p.name, m.m);
      hud.chat(p.name, S.stroll ? 0 : p.team, m.m, { teamOnly: !!m.to, dead: !!m.d });
      break;
    }
    case 'newgame': onNewGame(m); break;
    case 'newplay': onNewPlay(m); break;
    case 'exam': quests.onExam(m); break;
    case 'grade': quests.onGrade(m); break;
    case 'pong': {
      if (Number.isFinite(m.c)) S.rtt = performance.now() - m.c;
      break;
    }
    default: break;
  }
}

function onWelcome(m) {
  try { sessionStorage.setItem(VISIT, m.key); } catch { /* storage unavailable */ }
  if (m.back) { // the same visit goes on: the next snapshot says where everything is
    S.pending = []; S.snaps = []; S.clockOffset = m.tm - performance.now();
    inputSent = -Infinity;
    reportInput();
    return;
  }
  S.connected = true;
  // only now: whoever left while it loaded has never been here
  try { localStorage.setItem('desupelec.name', $('nameInput').value.trim().slice(0, 20) || 'Joueur'); } catch { /* ignore */ }
  inputSent = -Infinity; S.idleWarned = false;
  reportInput();
  S.myId = m.id;
  S.seed = m.seed;
  S.said = m.c;
  S.tick = m.tk;
  S.code = m.code;
  S.name = m.name;
  S.stroll = !!m.stroll;
  S.clockOffset = m.tm - performance.now();
  setAddress(S.stroll ? homeAddress() : '/?r=' + encodeURIComponent(m.code));
  back.arrive();
  lobbyMsg('');
  lobbyBusy(false);
  document.documentElement.classList.toggle('campus', S.stroll);
  hud.show(true);
  hud.badge(m.code);
  $('pauseCode').textContent = m.code;
  if (!S.stroll) { openTeamMenu(); return; }
  startDoing();
  people.setRoster(m.people);
  chase.reset();
  showScreen(null);
  lockPointer();
  if (S.invited) { S.games.play(S.invited.name, S.invited.code); S.invited = null; return; }
  deeds.tell();
  memory.tell();
  if (WORDS[campus].welcome) { hud.center(...WORDS[campus].welcome, 5000); return; }
  const met = isNewcomer(store, { name: savedName, progress: quests.progress, measuring: params.has('bench') });
  if (met) guide.start();
  hud.center('Supélec, Gif-sur-Yvette', met ? '' : S.touch ? 'Promène-toi, parle aux gens' : 'Promène-toi, parle aux gens (E)', met ? 3000 : 5000);
}

function onRoster(m) {
  const seen = new Set();
  for (const r of m.l) {
    const [id, name, team, kills, deaths, alive, ping, bomb, away, look, doing] = r;
    seen.add(id);
    S.roster.set(id, { id, name, team, kills, deaths, alive: !!alive, ping, bomb: !!bomb, away: !!away, look, doing });
    if (look && !hasBody(look)) loadPlayers(renderer, { normals: bodyNormals(), teams: [], looks: [look] }).catch(() => { /* asked again with the next list */ });
  }
  for (const id of [...S.roster.keys()]) if (!seen.has(id)) S.roster.delete(id);
  if (S.idleWarned && !S.roster.get(S.myId)?.away) { S.idleWarned = false; hud.center('', '', 0); }
  if (!$('scoreboard').classList.contains('hidden')) showScores();
  if (S.stroll) refreshPresent();
  if (S.teamOpen) {
    let t = 0, ct = 0;
    for (const p of S.roster.values()) { if (p.team === T) t++; else if (p.team === CT) ct++; }
    $('countT').textContent = t; $('countCT').textContent = ct;
  }
}

function predictCtx() {
  const g = S.game;
  const phase = g ? g.ph : 'warmup';
  return {
    world: S.world,
    boxes: latestBoxes(),
    unarmed: S.stroll,
    frozen: phase === 'freeze' || phase === 'matchover',
    seed: S.seed,
    inBombTarget: S.team === T && phase === 'live' ? (o) => !!S.world.inBombTarget(o) : null,
    bomb: S.team === CT && g && g.b.s === 'planted' && phase === 'live' ? g.b.p : null,
  };
}

function latestBoxes() {
  const snap = S.snaps[S.snaps.length - 1];
  if (!snap || !S.pred) return [];
  const out = [];
  const o = S.pred.origin;
  for (const [id, b] of snap.bodies) {
    if (id === S.myId || S.bodies.get(id)?.posed) continue; // in a mini-game, nobody is in the way where they stood
    if (Math.abs(b[1] - o[0]) > 200 || Math.abs(b[2] - o[1]) > 200 || Math.abs(b[3] - o[2]) > 200) continue;
    const box = playerBox([b[1], b[2], b[3]], (b[6] & 1) === 1);
    box.id = id;
    out.push(box);
  }
  return out;
}

function onSnapshot(m) {
  const now = performance.now();
  const sample = m.tm - now;
  if (S.clockOffset === null || Math.abs(sample - S.clockOffset) > 250) S.clockOffset = sample;
  else S.clockOffset += (sample - S.clockOffset) * 0.04;

  const bodies = new Map();
  for (const b of m.pl) bodies.set(b[0], b);
  S.snaps.push({ tm: m.tm, bodies });
  while (S.snaps.length > 2 && S.snaps[1].tm < renderTime() - 500) S.snaps.shift();
  if (S.snaps.length > 64) S.snaps.shift();

  const before = S.game;
  S.game = m.g;
  S.priv = { hp: m.hp, ar: m.ar, hm: m.hm, mn: m.mn, kit: m.kit, al: m.al, tm2: m.tm2 };
  const wasAlive = S.alive;
  S.alive = !!m.al;
  S.team = m.tm2;
  if (wasAlive && !S.alive) { fallen.reset(); S.deathTime = now; S.deathPos = S.pred ? [...S.pred.origin] : null; }
  if (!S.alive) S.pred = null;

  if (m.np) people.news(m.tm, m.np);
  if (S.stroll) S.games.see(m.play);
  if (m.ws) applyWorldState(m.ws);
  S.lastSnapTm = m.tm;
  // private events first: 'spawn' resets prediction before the new authoritative state is applied. With them, on a slow
  // network, what happened to everybody in the snapshots that were skipped. After a cut some are told again, with their tick
  const news = newsOf(m, S.tick), won = news.find(({ ev, late }) => ev.k === 'matchwin' && late > 1000);
  for (const { ev, late } of news) if (ev !== won?.ev) handleEvent(ev, true, late);
  S.tick = m.tk;
  if (m.me && S.alive) reconcile(m.me, m.ack);
  else S.pending = S.pending.filter((c) => c.seq > m.ack);

  utility?.sync(m.gr || [], m.tm, S.world);
  for (const ev of m.ev) handleEvent(ev);
  if (before?.be !== m.g.be) newRound();
  if (before?.ph !== m.g.ph) onPhase(before?.ph, m.g.ph);
  if (won) wonMeanwhile(won.ev, m);

  if (S.buyOpen) {
    const key = S.team + ':' + S.priv.mn + ':' + S.priv.ar;
    if (key !== S.buyKey) {
      S.buyKey = key;
      renderBuyMenu(S.team, S.priv.mn, S.priv.ar, buy, S.pred?.slots);
    }
  }
}

function reconcile(me, ack) {
  const st = unpackSimState(me);
  S.pending = S.pending.filter((c) => c.seq > ack);
  const ctx = predictCtx();
  for (const c of S.pending) simulateCmd(st, c, ctx);
  if (S.pred) {
    const d = [S.pred.origin[0] - st.origin[0], S.pred.origin[1] - st.origin[1], S.pred.origin[2] - st.origin[2]];
    const dist = Math.hypot(d[0], d[1], d[2]);
    if (dist > 0 && dist < 64) {
      S.corr[0] += d[0]; S.corr[1] += d[1]; S.corr[2] += d[2];
      if (S.prevOrigin) { S.prevOrigin[0] -= d[0]; S.prevOrigin[1] -= d[1]; S.prevOrigin[2] -= d[2]; }
    } else if (dist >= 64) {
      S.corr = [0, 0, 0];
      S.prevOrigin = [...st.origin];
    }
  } else {
    S.corr = [0, 0, 0];
    S.prevOrigin = [...st.origin];
    S.prevViewOfs = st.viewOfs;
  }
  S.pred = st;
}

function applyWorldState(ws) {
  const cafe = S.cafe, next = ws.cafe || {}, now = serverNow();
  for (const { id, min, max } of cafe.targets) {
    const key = id === 'door' ? 'slide' : id;
    if (next[key] !== cafe.state[key] && now - next[key] < 200) {
      audio.service(id, min.map((v, i) => (v + max[i]) / 2));
    }
  }
  cafe.state = next;
  cafe.move(now);
  const { doors } = S, moved = ws.doors || {};
  for (const { name, min, max } of doors.all.values()) {
    const s = moved[name];
    if (s && s.at !== doors.state[name]?.at && now - s.at < 200) audio.door(s.open, min.map((v, i) => (v + max[i]) / 2));
  }
  doors.state = moved;
  doors.move(now);
  const broken = new Set(ws.broken);
  for (const b of S.world.brushEnts) {
    if (!b.breakable) continue;
    const isBroken = broken.has(b.index);
    b.broken = isBroken;
    S.worldRenderer.setBroken(b.index, isBroken);
  }
  S.broken = broken;
  const seen = new Set();
  for (const [id, wid, x, y, z, sil] of ws.items) {
    seen.add(id);
    if (S.items.has(id)) continue;
    const dropped = arms.studioDropped(wid);
    const g = dropped || arms.gunMesh(wid, !!sil) || arms.weaponMesh(wid);
    const holder = new THREE.Group();
    holder.add(g);
    if (wid === 'shield') g.rotation.x = Math.PI / 2;
    else if (!dropped) g.rotation.set(0, 0, Math.PI / 2);
    q2t([x, y, z + (dropped ? -1.9 : wid === 'shield' ? 2 : 1)], holder.position);
    holder.rotation.y = (id * 2.3) % (Math.PI * 2);
    scene.add(holder);
    S.items.set(id, holder);
  }
  for (const [id, obj] of S.items) if (!seen.has(id)) { scene.remove(obj); S.items.delete(id); }
}

// Corpses and decals disappear, like in CS. Each round has its own end of the purchases (be), which tells it from the others even
// when the network was away during the freeze time, or the match started again from round 1.
function newRound() {
  for (const c of S.corpses) scene.remove(c.root);
  S.corpses = [];
  effects.clearDecals();
  S.worldRenderer?.fragile.mend();
}

function onPhase(prev, ph) {
  if (ph === 'freeze') {
    hud.center('Manche ' + S.game.rn, S.touch ? 'Achetez votre équipement' : 'Achetez votre équipement (B)', 2500);
  }
  if (ph === 'live' && prev === 'freeze') audio.radio('go');
}

// ------------------------------------------------------------------ events

function bodyPos(id) {
  const b = S.bodies.get(id);
  if (b && b.pos) return b.pos;
  return null;
}

const MSG = {
  commencing: () => ['La partie commence !', 'Les deux équipes ont des joueurs'],
  warmup: () => ['Échauffement', 'En attente d’au moins un joueur dans chaque équipe'],
  go: () => ['C’est parti !', ''],
  planted: () => ['La bombe a été posée !', ''],
};

function bleed(pos, dir) {
  effects.blood(pos, dir);
  // splat on a wall behind the victim
  const end = [pos[0] + dir[0] * 96, pos[1] + dir[1] * 96, pos[2] + dir[2] * 96 - 20];
  const tr = S.world.traceLine(pos, end);
  if (tr.fraction < 1 && !tr.sky) effects.bloodSplat(tr.endpos, tr.normal, S.worldRenderer.leafOf(tr.ent));
}

const winners = (team) => team === T ? 'Les Terroristes' : 'Les Anti-Terroristes';
// The match ended while the network was away. In the chat too: the next round may already be calling.
function wonMeanwhile({ w }, { g, tm }) {
  const title = `${winners(w)} ont remporté le match !`, left = Math.ceil((g.pe - tm) / 1000);
  hud.center(title, g.ph === 'matchover' ? `Nouvelle partie dans ${left} seconde${left > 1 ? 's' : ''}` : 'La partie suivante a commencé', 6000, w === T ? 't1' : 't2');
  hud.chat('', 0, title, { system: true });
}

// late: how long ago it happened, in milliseconds
function handleEvent(ev, priv = false, late = 0) {
  switch (ev.e) {
    case 'idle':
      S.idleWarned = true;
      hud.center(S.stroll ? 'Tu es toujours là ?' : 'Vous êtes toujours là ?', `${S.touch ? 'Touche' + (S.stroll ? '' : 'z') + ' l’écran' : 'Bouge' + (S.stroll ? '' : 'z') + ' la souris'} pour rester : sortie dans ${ev.s} s`, 10500);
      break;
    case 'ask': if (ev.until > serverNow()) answers.ask(ev, ev.until - serverNow(), performance.now()); break;
    case 'offer': onOffer(ev); break;
    case 'unoffer': onUnoffer(ev); break;
    case 'offered': onOffered(ev); break;
    case 'match': onMatch(ev); break;
    case 'say':
      people.say(ev.n, ev.s, { then: ev.then, other: ev.with ?? null, stays: answers.says(ev.n, ev.s, performance.now()), mine: ev.to === S.myId });
      break;
    case 'scene': people.silence(); facing.play(ev, people.all.get(ev.n), performance.now()); memory.keep(ev.k); break;
    case 'news': people.haveNews(ev.n); quests.told(ev.q); break;
    case 'letgo': answers.letGo(ev.n); people.hush(ev.n); break;
    case 'told': deeds.spokenOf(ev.d); break;
    case 'pizza': S.meals.set(ev.p, performance.now() - late); break;
    case 'blind':
      if (S.alive) utility?.flash(ev);
      break;
    case 'lob':
      if (ev.p !== S.myId && bodyPos(ev.p)) audio.utility('lob', bodyPos(ev.p));
      if (playerTeam(ev.p) === S.team) hud.chat('', 0, playerName(ev.p) + ' · ' + WEAPON_LABEL[ev.w] + ' !', { system:true });
      break;
    case 'bounce': audio.utility('bounce', ev.at); break;
    case 'block':
      if (!ev.quiet) audio.utility('block', ev.at);
      for (let i=0;i<5;i++) effects.sprite(effects.sparkMat,ev.at,2.4,0.18,[Math.random()*180-90,Math.random()*180-90,Math.random()*130],480);
      break;
    case 'detonation':
      audio.utility(ev.w,ev.at);
      if (ev.w === 'hegrenade') { effects.grenadeBlast(ev.at); smashAround(ev.at, 220); }
      if (ev.w === 'flashbang') effects.sprite(effects.flashMat,ev.at,94,0.13);
      break;
    case 'shot': {
      if (ev.p === S.myId) { // predicted locally, but for what is behind a pane, which only the server knows to be broken
        const dir = norm3(ev.d.map((v, i) => v - ev.s[i]));
        if (!throughPane(S.paneShots, ev.q, dir)) break;
        smashAlong(ev.s, ev.d);
        if (ev.h === 1) shotMark(ev, dir);
        break;
      }
      if (!ev.pellet) audio.shot(ev.w, ev.s, !!ev.sl);
      const b = S.bodies.get(ev.p);
      const muzzle = b && b.model ? muzzleOf(b) : ev.s;
      if (b && b.soldier) b.model.fired();
      effects.tracer(muzzle, ev.d);
      smashAlong(ev.s, ev.d);
      if (b && !ev.sl && !ev.pellet) effects.muzzle(muzzle); // silencers hide the flash
      if (ev.h === 1) {
        const dir = norm3([ev.d[0] - ev.s[0], ev.d[1] - ev.s[1], ev.d[2] - ev.s[2]]);
        shotMark(ev, dir);
        if (!ev.pellet) audio.impact(ev.d);
      }
      break;
    }
    case 'blood': {
      const hit = S.bodies.get(ev.v);
      if (hit && hit.soldier) hit.model.hurt();
      if (ev.a === S.myId && S.bloodShown.delete(ev.q)) break; // already shown when we fired
      bleed(ev.p, ev.d);
      break;
    }
    case 'glass': {
      const b = S.world.brushEnts[ev.i];
      if (b) {
        b.broken = true;
        S.worldRenderer.setBroken(ev.i, true);
        effects.glass(b.mins, b.maxs);
        audio.glass(ev.p);
      }
      break;
    }
    case 'kill': {
      const kn = ev.k ? playerName(ev.k) : '';
      const mine = ev.k === S.myId || ev.v === S.myId;
      hud.kill(ev.k && ev.k !== ev.v ? kn : '', playerTeam(ev.k), playerName(ev.v), playerTeam(ev.v), ev.w, ev.hs, mine);
      spawnCorpse(ev.v);
      S.killed.set(ev.v, S.lastSnapTm || 0);
      if (ev.v === S.myId) {
        S.lastKiller = ev.k;
        S.deathTime = performance.now();
        hud.center('Vous êtes mort', ev.k && ev.k !== S.myId ? 'Tué par ' + kn + ' (' + (WEAPON_LABEL[ev.w] || ev.w) + ')' : '', 3000);
      }
      break;
    }
    case 'msg': {
      if (ev.k === 'elim' || ev.k === 'bombed' || ev.k === 'defused' || ev.k === 'time') {
        const winT = ev.w === T;
        const title = winT ? 'Les Terroristes gagnent !' : 'Les Anti-Terroristes gagnent !';
        const sub = { elim: '', bombed: 'Cible détruite', defused: 'Bombe désamorcée', time: 'Cible protégée' }[ev.k];
        hud.center(title, sub, 4500, winT ? 't1' : 't2');
        if (S.team === T || S.team === CT) audio.radio(ev.w === S.team ? 'win' : 'lose');
        else audio.radio('win');
      } else if (ev.k === 'matchwin') {
        hud.center(winners(ev.w) + ' remportent le match !', 'Nouvelle partie dans 10 secondes', 9000, ev.w === T ? 't1' : 't2');
      } else if (MSG[ev.k]) {
        const [a, b] = MSG[ev.k]();
        hud.center(a, b, 3000);
        if (ev.k === 'planted') audio.radio('planted');
      }
      break;
    }
    case 'round': break;
    case 'play': S.games.hear(ev); break;
    case 'quest': quests.achieved(ev.q); deeds.did(ev.q); break;
    case 'guide': guide.stage(ev.s, ev.n); break;
    case 'way': guide.way(ev.p); break;
    case 'bomb': {
      if (ev.s === 'exploded') {
        effects.explosion(ev.p);
        smashAround(ev.p, 700);
        audio.explosion(ev.p);
        S.shake = 1;
      } else if (ev.s === 'defused') {
        audio.defuse(ev.p);
      } else if (ev.s === 'dropped' && S.team === T) {
        hud.chat('', 0, 'La bombe a été lâchée !', { system: true });
      } else if (ev.s === 'pickup' && S.team === T) {
        hud.chat('', 0, 'La bombe a été ramassée.', { system: true });
      }
      break;
    }
    case 'snd': {
      if (ev.p === S.myId && ['reload', 'dry', 'knife', 'plant', 'land', 'silencer', 'pin', 'shield'].includes(ev.s)) break; // already played by prediction
      const pos = ev.p === S.myId ? null : bodyPos(ev.p);
      if (ev.p !== S.myId && !pos) break;
      switch (ev.s) {
        case 'pin': case 'shield': audio.utility(ev.s, pos); break;
        case 'reload': audio.reload(pos, ev.w); break;
        case 'dry': audio.dry(pos); break;
        case 'land': audio.land(pos); break;
        case 'knife': audio.knife(pos); if (S.bodies.get(ev.p)?.soldier) S.bodies.get(ev.p).model.fired(); break;
        case 'knifehit': audio.knifeHit(pos); if (S.bodies.get(ev.p)?.soldier) S.bodies.get(ev.p).model.fired(); break;
        case 'knifewall': audio.knifeWall(pos); break;
        case 'plant': audio.plant(pos); break;
        case 'defuse': audio.defuse(pos); break;
        case 'silencer': audio.silencer(pos); break;
        default: break;
      }
      break;
    }
    case 'info': {
      const texts = {
        join: () => `${ev.n} ${S.stroll ? 'arrive sur le campus' : 'a rejoint la partie'}.`,
        leave: () => `${ev.n} ${S.stroll ? 'est parti ailleurs' : 'a quitté la partie'}.`,
        idle: () => `${ev.n} ${S.stroll ? 'a quitté le campus' : 'est sorti de la partie'} : absent depuis trop longtemps.`,
        team: () => `${ev.n} rejoint ${ev.t === T ? 'les Terroristes' : ev.t === CT ? 'les Anti-Terroristes' : 'les spectateurs'}.`,
        teamfull: () => 'Cette équipe est pleine.',
      };
      if (texts[ev.k]) hud.chat('', 0, texts[ev.k](), { system: true });
      break;
    }
    case 'spawn': {
      utility?.clearFlash();
      if (Number.isFinite(ev.yaw)) { S.yaw = S.face = ev.yaw; S.pitch = S.stroll ? 6 : 0; }
      S.pred = null;
      stairs.reset();
      landing.reset();
      touch.setDuck(false);
      autoFire.reset();
      S.everSpawned = true;
      S.spectateId = 0;
      break;
    }
    case 'unstuck': {
      if (!ev.ok) { toast(`Pas tout de suite : réessayez dans ${ev.s} s.`); break; }
      S.pred = null; // start again from what the server says
      stairs.reset();
      landing.reset();
      chase.reset();
      toast('Vous voilà débloqué.');
      break;
    }
    case 'hurt': {
      audio.hurt();
      let dir = null;
      if (ev.f && S.pred) {
        const dx = ev.f[0] - S.pred.origin[0], dy = ev.f[1] - S.pred.origin[1];
        const ang = Math.atan2(dy, dx) / DEG;
        dir = -(ang - S.yaw); // 0 = in front
      }
      hud.damageFlash(dir);
      break;
    }
    case 'dealt': audio.hitConfirm(!!ev.hs, !!ev.k); hud.hitMarker(!!ev.hs, !!ev.k); break;
    case 'buy': if (ev.ok) audio.pickup(); else hud.buyResult(ev); break;
    case 'pickup': audio.pickup(); break;
    default: break;
  }
}

// The mark of a shot the server tells of.
function shotMark(ev, dir) {
  const tr = S.world.traceLine(ev.s, ev.d.map((v, i) => v + dir[i] * 4));
  struck(ev.s, ev.d, tr, tr.fraction < 1 ? tr.normal : dir.map((v) => -v), ev.w, ev.pellet);
}

// What a bullet from an eye does where it stops: its mark, as large as the bullet.
function struck(from, at, tr, normal, weapon, pellet) {
  at = at.map((v) => Math.round(v * 100) / 100); // as the server tells it to the others, who draw the same mark
  const solid = !tr.sky && tr.fraction < 1, brush = S.world.brushEnts[tr.ent - 100000];
  if (solid && brush?.breakable) return; // a pane that resists for now: its mark would stay in the air once it breaks
  const w = WEAPONS[weapon], kind = solid ? S.worldRenderer.surfaceAt(tr) : null, board = solid && kind === null && S.worldRenderer.covers.onBoard(at);
  // the box that stops bullets around a low table is higher than what stands on it
  if (solid && kind === null && !board) smashAlong(at, beyond(from, at));
  const { spot, edge } = kind ? holdOn(S.world, at, normal) : { spot: at, edge: false };
  const scale = (edge ? 0.55 : 1) * (pellet ? 0.6 : w?.slot === 2 && weapon !== 'deagle' ? 0.8 : weapon === 'awp' ? 1.35 : 1);
  effects.impact(board ? board.at : spot, board ? board.normal : normal, { sky: tr.sky, onto: S.worldRenderer.leafOf(tr.ent), kind: board ? board.kind : kind, scale });
}

// The bottles and cups a bullet goes through, or that a blast throws down.
function smashThings(list, dirOf) {
  const { fragile } = S.worldRenderer;
  list.forEach(({ key, thing }, i) => {
    fragile.smash(key);
    effects.smash(thing, dirOf(thing), (p) => S.world.traceLine(p, [p[0], p[1], p[2] - 400]).endpos[2]);
    if (i < 3) audio.glass(thing.base);
  });
}
function smashAlong(from, to) {
  const dir = norm3(to.map((v, i) => v - from[i]));
  smashThings(S.worldRenderer.fragile.onRay(from, to), () => dir);
}
function smashAround(at, reach) {
  const clear = openTo(S.world, at, (tr) => S.worldRenderer.surfaceAt(tr));
  smashThings(S.worldRenderer.fragile.near(at, reach, clear), (t) => norm3(t.base.map((v, i) => v - at[i])));
}

function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// ------------------------------------------------------------------ local prediction & effects

function handlePredicted(evs) {
  for (const ev of evs) {
    switch (ev.type) {
      case 'fire': {
        audio.shot(ev.weapon, null, ev.sil);
        viewModel.fire(ev.sil, currentItem(S.pred)?.clip);
        for (const dir of ev.pellets ? [ev.dir, ...ev.pellets] : [ev.dir]) {
          const end = [ev.eye[0] + dir[0] * 8192, ev.eye[1] + dir[1] * 8192, ev.eye[2] + dir[2] * 8192];
          const tr = S.world.traceLine(ev.eye, end);
          // stop the tracer at the first remote player along the ray
          let dist = tr.fraction * 8192, touched = false;
          for (const b of S.bodies.values()) {
            if (!b.visible || !b.pos) continue;
            const h = rayPlayer(ev.eye, dir, b.pos, b.ducked, dist);
            if (h) { dist = h.t; touched = !b.guarding; }
          }
          const hit = [ev.eye[0] + dir[0] * dist, ev.eye[1] + dir[1] * dist, ev.eye[2] + dir[2] * dist];
          const muzzleStart = viewMuzzleWorld() || [ev.eye[0] + dir[0] * 20, ev.eye[1] + dir[1] * 20, ev.eye[2] + dir[2] * 20 - 4];
          effects.tracer(muzzleStart, hit);
          smashAlong(ev.eye, hit);
          if (touched) {
            if (S.bloodShown.size > 64) S.bloodShown.clear();
            S.bloodShown.add(ev.seq);
            bleed(hit, dir);
          }
          if (dist >= tr.fraction * 8192 - 0.01 && tr.fraction < 1) {
            const brush = tr.ent >= 100000 ? S.world.brushEnts[tr.ent - 100000] : null;
            if (brush?.breakable) { S.paneShots.push({ seq: ev.seq, dir }); if (S.paneShots.length > 40) S.paneShots.shift(); } else {
              struck(ev.eye, tr.endpos, tr, tr.normal, ev.weapon, !!ev.pellets);
              if (!tr.sky && dir === ev.dir) audio.impact(tr.endpos);
            }
          }
        }
        break;
      }
      case 'pin': case 'shield': audio.utility(ev.type, null); break;
      case 'throw': audio.utility('lob', null); break;
      case 'knife': viewModel.slash(ev.kind); audio.knife(null); break;
      case 'dry': audio.dry(null); break;
      case 'reload': audio.reload(null, ev.weapon); break;
      case 'zoom': audio.click(null, 2000, 0.25); break;
      case 'silencer': audio.silencer(null); break;
      case 'mode':
        audio.click(null, 2600, 0.3);
        hud.center(ev.burst ? 'Mode rafale' : ev.weapon === 'famas' ? 'Mode automatique' : 'Mode semi-automatique', '', 1500);
        break;
      case 'jump': break;
      case 'land':
        landing.land(ev.vel);
        if (ev.vel > 300) audio.land(null); else if (ev.vel > 150) audio.step(null, 0.4);
        break;
      case 'switch': audio.deploy(null); break;
      case 'plantStart': audio.plant(null); break;
      default: break;
    }
  }
}

export const stairs = new StepSmoother();
export const landing = new LandingDip();

export function tick() {
  const cmd = {
    seq: ++S.seq,
    pitch: Math.round(S.pitch * 1000) / 1000,
    yaw: Math.round(S.yaw * 1000) / 1000,
    buttons: currentButtons(),
    slot: S.slotReq,
    rt: renderTime(),
  };
  S.slotReq = 0;
  if (S.pred && S.alive) {
    S.prevOrigin = [...S.pred.origin];
    S.prevViewOfs = S.pred.viewOfs;
    S.prevPunch = [...S.pred.punch];
    const { onground, usehull } = S.pred, z = S.pred.origin[2];
    const evs = simulateCmd(S.pred, cmd, predictCtx());
    stairs.tick(S.pred.origin[2] - z, onground !== -1 && S.pred.onground !== -1 && usehull === S.pred.usehull);
    handlePredicted(evs);
    // footsteps; on the campus, when the feet land (updateSelf)
    const sp = Math.hypot(S.pred.velocity[0], S.pred.velocity[1]);
    if (S.pred.onground !== -1 && !(S.stroll && S.self) && sp > (S.stroll ? 90 : 150)) {
      S.stepDist += sp * TICK_DT;
      if (S.stepDist > 72) { S.stepDist = 0; audio.step(null, 0.35); }
    }
  }
  S.pending.push(cmd);
  if (S.pending.length > 256) S.pending.shift();
  send({ t: 'c', c: [[cmd.seq, cmd.pitch, cmd.yaw, cmd.buttons, cmd.slot, Math.round(cmd.rt)]] });
}

// Tells the server that somebody is there.
export function startNetwork() {
  for (const type of ['keydown', 'pointerdown', 'wheel', 'input']) window.addEventListener(type, () => reportInput(), { capture: true, passive: true });
  // browsers also send mouse moves when only the page moved under the pointer
  window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.movementX || e.movementY) reportInput(); }, { capture: true, passive: true });
}
