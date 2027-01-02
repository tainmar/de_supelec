// The lobby and every screen: who one is, the games in progress, going in and out, the menus and the settings.
// Like controls.js and network.js, it is loaded before the quality is known: what it does at once waits in startLobby().

import { DEFAULT_MAP, MAPS, WORDS } from '/shared/places.js';
import { isLook, LOOKS } from '/shared/campus.js';
import { CLOSE_IDLE, RULES } from '/shared/constants.js';
import { renderBuyMenu } from './hud.js';
import { onTap } from './touch.js';
import { Account } from './account.js';
import { Quests } from './quests.js';
import { ListsMenu } from './lists.js';
import { Guide } from './guide.js';
import { Deeds, Memory } from './answers.js';
import { Link } from './link.js';
import { asked } from './games/index.js';
import { Back, setAddress, Version } from './page.js';
import { $, CT, params, quality, S, saveSettings, serverNow, settings, SPEC, store, T, visit } from './state.js';
import {
  applyQuality, audio, camera, drawAtLevel, hud, labels, people, radar, renderer, resolution, scene, sharpness,
  utility,
} from './stage.js';
import { answers, closeChat, facing, held, inGame, keys, lockPointer, pauseGame, setAutoFire, touch, unlockPointer } from './controls.js';
import { onMessage, reportInput, send, sendSurely } from './network.js';

const version = new Version(visit); // of the server this page came from

let loadMap = null; // of main.js, given to startLobby()
export const quests = new Quests({ send: (m) => sendSurely(m), onDone: () => audio.notice(), close: () => closeMenus() });
export const listsMenu = new ListsMenu({ onSound: (on) => audio.setVolume(on ? 0 : settings.volume), stillHere: () => reportInput(), close: () => closeMenus() });

// ------------------------------------------------------------------ lobby

// Map of an existing room; null when there is no such room.
async function mapOfRoom(code) {
  const res = await fetch('/room?code=' + encodeURIComponent(code), { cache: 'no-store' });
  const { map } = await res.json();
  return map && Object.hasOwn(MAPS, map) ? map : null;
}
const aboutMap = () => { $('mapAbout').textContent = MAPS[$('mapInput').value].about + '.'; };

const urlCode = (params.get('r') || location.hash.replace('#', '') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export let savedName = '';

// Whom one is on the campus: kept from one visit to the next, and through the games of Counter-Strike.
let lookChosen = false, arriveAt; // arriveAt: where the campus button leads, see connect
function chooseLook(name) {
  S.look = name;
  lookChosen = true;
  try { localStorage.setItem('desupelec.look', name); } catch { /* ignore */ }
}

function suggestJoin(code) {
  $('codeInput').value = code;
  $('joinBtn').classList.add('primary');
  $('createBtn').classList.remove('primary');
}
function forgetRoom() {
  $('codeInput').value = '';
  $('joinBtn').classList.remove('primary');
  $('createBtn').classList.add('primary');
  lobbyMsg('Déconnecté du serveur. La partie n’existe plus : créez-en une nouvelle.');
}
export function lobbyMsg(t) { $('lobbyMsg').textContent = $('pcMsg').textContent = t; }

function inviteUrl() {
  return `${location.origin}/?r=${S.code}`;
}

export function lobbyBusy(busy) {
  for (const id of ['campusBtn', 'createBtn', 'joinBtn', 'mapInput', 'botsInput', 'roundsInput', 'privateInput', 'pcClose']) $(id).disabled = busy;
  $('looks').disabled = busy;
  for (const input of qualityInputs) input.disabled = busy;
  for (const b of $('roomList').children) b.disabled = busy || 'full' in b.dataset;
}

// Games in progress. The server sleeps when nobody calls it, so a lobby left open must stop asking:
// the list is only refreshed while the page is visible and was used in the last few minutes.
const ROOMS_EVERY = 5000, ROOMS_IDLE = 3 * 60 * 1000;
let lobbyUsed = performance.now(), roomsShown = '';
const roomState = (r) => (r.phase === 'warmup' ? 'Échauffement' : r.phase === 'matchover' ? 'Fin du match' : `Manche ${r.round} · ${r.score[0]}-${r.score[1]}`) + (r.rounds === RULES.shortMatch ? ' · court' : '');

export async function refreshRooms() {
  const lobbyOpen = () => !document.hidden && !$('pcMenu').classList.contains('hidden') && !$('createBtn').disabled;
  if (!lobbyOpen() || performance.now() - lobbyUsed > ROOMS_IDLE) return;
  let list;
  try { list = await (await fetch('/rooms', { cache: 'no-store' })).json(); } catch { return; } // keep the last list
  if (!lobbyOpen()) return;
  list = list.filter((r) => Object.hasOwn(MAPS, r.map));
  const key = JSON.stringify(list);
  if (key === roomsShown) return; // no redraw under the finger
  roomsShown = key;
  $('rooms').classList.toggle('hidden', !list.length);
  $('roomList').replaceChildren(...list.map((r) => {
    const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
    const b = document.createElement('button'), who = el('span', 'who', r.host), full = r.players >= r.max;
    who.append(el('span', '', ' · ' + MAPS[r.map].name));
    b.append(who, el('span', 'state', full ? 'Complet' : roomState(r)), el('span', 'count', `${r.players}/${r.max}`));
    if (full) b.dataset.full = b.disabled = true;
    b.addEventListener('click', () => { $('codeInput').value = r.code; connect('join', b.querySelector('.state')); });
    return b;
  }));
}
export const useLobby = () => {
  const idle = performance.now() - lobbyUsed > ROOMS_EVERY;
  lobbyUsed = performance.now();
  if (idle) refreshRooms();
};


// Someone starts a game: offers everyone else to join it. With the mouse captured, by pressing J.
export let notice = null, noticeTimer = 0; // { code, sure }, with game for a mini-game, and agreed when somebody waits there; { from }: somebody proposes one to this player alone

export const personal = () => !!(notice?.from || notice?.agreed); // for this player alone: what is told to everybody does not take its place, nor shows over a conversation

export function onNewGame(m) {
  if (!Object.hasOwn(MAPS, m.map) || personal()) return;
  notice = { code: m.code, sure: false };
  $('noticeName').textContent = m.n;
  showNotice(`lance une partie de Counter-Supélec (${MAPS[m.map].name})`);
}
export function onNewPlay(m) {
  const what = S.games.news?.(m);
  if (!what || personal()) return;
  notice = { game: m.g, code: m.code, sure: false };
  $('noticeName').textContent = m.n;
  showNotice(what);
}
function showNotice(what, ms = 15000) {
  $('noticeWhat').textContent = what;
  labelNotice();
  $('gameNotice').classList.toggle('personal', personal());
  $('gameNotice').classList.remove('hidden');
  audio.notice();
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(hideNotice, ms);
}
function labelNotice() { $('noticeJoin').textContent = (notice.from ? 'Accepter' : notice.sure ? 'Quitter mon match ?' : 'Rejoindre') + (S.touch ? '' : ' (J)'); }
export function hideNotice() {
  notice = null;
  clearTimeout(noticeTimer);
  $('gameNotice').classList.add('hidden');
}
// The cross: whoever proposed a game is told, and does not wait for nothing.
function closeNotice() {
  if (notice?.from) sendSurely({ t: 'answer', p: notice.from });
  hideNotice();
}
export function joinNotice() {
  if (notice.from) {
    sendSurely({ t: 'answer', p: notice.from, yes: true });
    hideNotice();
    return;
  }
  if (!S.stroll && S.team !== SPEC && !notice.sure) { // leaving a match takes a second press
    notice.sure = true;
    labelNotice();
    return;
  }
  const { code, game } = notice;
  hideNotice();
  goPlay(game, code);
}
// To a mini-game, or without one to a match of the old computer.
function goPlay(game, code) {
  if (S.chatOpen) closeChat(false);
  if (facing.on) { facing.leave(); facing.drop(); }
  if (game && S.stroll && S.mapId === 'campus') { S.games.play(game, code); return; }
  if (game) { // the mini-games are on the campus of Gif
    chooseCampus('campus');
    S.invited = { name: game, code };
    unlockPointer();
    keys.clear();
    showScreen('lobby');
    connect('campus');
    return;
  }
  $('codeInput').value = code;
  unlockPointer();
  keys.clear();
  showScreen('pcMenu'); // shows the loading, or why one cannot enter
  connect('join');
}

// Who is there, and the games they propose to one another: crates/server/src/offers.rs.
let waiting = null, waitingTimer = 0; // whom this player has asked
function waitFor(id) {
  waiting = id;
  clearTimeout(waitingTimer);
  if (id !== null) waitingTimer = setTimeout(() => { waitFor(null); refreshPresent(); }, 40000); // the server answers before: it is that nothing came
}
const gamesToOffer = () => [['cs', 'un Counter'], ...[...S.games.all].filter(([, g]) => g.offer).map(([name, g]) => [name, g.offer])];
const offerOf = (game) => gamesToOffer().find(([name]) => name === game)?.[1];

// What one is doing, for the list of the others: a mini-game from the moment it opens, or an exam. Nobody is asked meanwhile.
let told = null;
export const startDoing = () => { told = null; };
export function tellDoing() {
  const doing = quests.writing ? 'exam' : S.games.doing;
  if (doing === told) return;
  told = doing;
  S.link?.keep({ t: 'doing', g: doing });
}

export function refreshPresent(fresh = false) {
  const others = S.roster.size - 1;
  $('presentBadge').textContent = others > 0 ? others : '';
  $('presentCount').textContent = others > 0 ? `${others} autre${others > 1 ? 's' : ''} personne${others > 1 ? 's' : ''} ici` : 'Personne d’autre ici';
  if ($('presentMenu').classList.contains('hidden')) return;
  const people = [...S.roster.values()].map(({ id, name, look, away, doing }) => {
    const me = id === S.myId;
    return { id, name, look, me, free: !away && !doing, note: me ? 'c’est toi' : doing === 'exam' ? 'passe un examen' : doing ? S.games.get(doing)?.doing ?? 'est en train de jouer' : away ? 'n’est pas devant son écran' : 'se promène' };
  }).sort((a, b) => a.me - b.me || b.free - a.free || a.name.localeCompare(b.name));
  import('./present.js').then(({ drawPresent }) => drawPresent({ people, games: gamesToOffer(), waiting, propose, fresh }), () => { $('presentAbout').textContent = 'La liste ne répond pas pour le moment.'; });
}
export function openPresent() {
  unlockPointer();
  keys.clear();
  showScreen('presentMenu');
  refreshPresent(true);
}
function propose(id, game) {
  waitFor(id);
  sendSurely({ t: 'offer', p: id, g: game });
  refreshPresent();
}

export function onOffer(ev) {
  const what = offerOf(ev.g), left = ev.until - serverNow();
  if (!what || left < 1000) return;
  if (notice?.agreed) { sendSurely({ t: 'answer', p: ev.p }); return; } // somebody waits already
  notice = { from: ev.p, sure: false };
  $('noticeName').textContent = ev.n;
  showNotice(`te propose ${what}`, left);
}
export function onUnoffer(ev) { if (notice?.from === ev.p) hideNotice(); }
const BECAME = {
  sent: (n) => `C’est proposé à ${n}`, no: (n) => `${n} ne peut pas pour le moment`, late: (n) => `${n} n’a pas répondu`, busy: (n) => `${n} est déjà en pleine partie`,
  gone: (n) => `${n || 'Cette personne'} n’est plus sur le campus`, away: (n) => `${n} n’est pas devant son écran`, crossed: (n) => `${n} vient de te proposer un jeu : à toi de répondre`, soon: (n) => `Tu viens de demander à ${n} : laisse-lui une minute`, full: () => 'Plus de place pour une nouvelle partie. Réessaie dans un instant',
};
export function onOffered(ev) {
  if (ev.k !== 'sent') waitFor(null);
  if (Object.hasOwn(BECAME, ev.k)) toast(BECAME[ev.k](ev.n), 3500);
  refreshPresent();
}
// Both have said yes. One leaves the mini-game one has just started for the one that was agreed on, but not the sheet of an exam.
export function onMatch(ev) {
  const game = ev.g === 'cs' ? undefined : ev.g;
  waitFor(null);
  if (quests.writing) {
    notice = { game, code: ev.code, sure: false, agreed: true };
    $('noticeName').textContent = ev.n;
    showNotice(`t’attend pour ${offerOf(ev.g)}`, 45000);
    return;
  }
  toast(`C’est parti avec ${ev.n} !`, 3500);
  S.games.stop();
  if (anyMenuOpen()) closeMenus();
  goPlay(game, ev.code);
}

// Which place one walks in, or goes back to. A reload stays there: the address says so (/?rennes).
const [HOME, ...ELSEWHERE] = Object.keys(WORDS);
export let campus = ELSEWHERE.find((id) => params.has(id)) ?? HOME;
export const homeAddress = () => (campus === HOME ? '/' : '/?' + campus);
function chooseCampus(id) {
  campus = id;
  $('lobbyTag').textContent = WORDS[id].tag;
  $('campusBtn').textContent = WORDS[id].enter;
  $('toGif').classList.toggle('hidden', id === HOME);
  $('questPlace').classList.toggle('hidden', id === HOME);
}

// Through a gate, to another place: one comes out of the one that leads back.
export function travel(gate) {
  const from = S.mapId;
  chooseCampus(gate.to);
  unlockPointer();
  keys.clear();
  $('lobby').classList.add('travel');
  showScreen('lobby');
  connect('campus', $('campusBtn'), 'gate:' + from).finally(() => $('lobby').classList.remove('travel'));
}

// mode: 'campus' (at: 'pc' to arrive in front of the old computer), 'create' or 'join'. button: where to show the loading progress
export async function connect(mode, button = $(mode + 'Btn'), at = undefined) {
  if ($('createBtn').disabled) return; // already on its way
  audio.init();
  const name = $('nameInput').value.trim().slice(0, 20) || 'Joueur';
  const code = $('codeInput').value.trim().toUpperCase();
  if (mode === 'join' && !code) { lobbyMsg('Entrez un code de partie.'); return; }
  if (mode === 'campus') { chooseLook(S.look); arriveAt = undefined; }
  lobbyMsg('Connexion…');
  lobbyBusy(true);
  if (!S.connected && await version.old()) { renew(mode, code); return; }
  // The map is only loaded now that it is known: the chosen one, or the one of the room.
  const label = button.textContent;
  try {
    const id = mode === 'campus' ? campus : mode === 'join' ? await mapOfRoom(code) : $('mapInput').value;
    if (!id) { lobbyMsg('Partie introuvable. Vérifiez le code.'); lobbyBusy(false); return; }
    leaveRoom();
    quality.arrive();
    await loadMap(id, (text) => { button.textContent = text; });
  } catch (e) {
    if (!e.offline) console.error(e);
    quality.leave();
    lobbyMsg(e.offline ? 'Pas de réseau pour le moment. Réessaie dans un instant.' : 'Erreur de chargement de la carte : ' + e.message);
    lobbyBusy(false);
    return;
  } finally {
    button.textContent = label;
  }
  const hello = mode === 'campus' ? { t: 'campus', name, at, look: S.look, map: campus } : mode === 'create' ? { t: 'create', name, map: S.mapId, bots: $('botsInput').value, rounds: Number($('roundsInput').value), private: $('privateInput').checked } : { t: 'join', code, name };
  const link = S.link = new Link('/ws', { ...hello, was: lastVisit() }, { message: onMessage, lost: onLost, over });
  function over(ended) {
    const wasConnected = S.connected, { stroll, code: lost } = S;
    S.connected = false;
    quality.leave(); // put out of the campus, or refused: it no longer arrives
    showCut();
    lobbyBusy(false);
    if (wasConnected) {
      unlockPointer();
      hud.show(false);
      hideNotice();
      resetGameState();
      showScreen(stroll ? 'lobby' : 'pcMenu');
      // phones drop the connection whenever the app goes to the background: make coming back one tap
      const min = RULES.idleKick / 60;
      if (ended === CLOSE_IDLE) lobbyMsg(stroll ? `Tu as quitté le campus après ${min} minutes sans rien toucher.` : `Sorti de la partie après ${min} minutes sans rien toucher. « Rejoindre » vous y ramène.`);
      else lobbyMsg(stroll ? 'Déconnecté du serveur.' : 'Déconnecté du serveur. « Rejoindre » vous ramène dans la partie.');
      if (!stroll) {
        suggestJoin(lost);
        // after a restart of the server, the game is gone: do not send the player back to it
        mapOfRoom(lost).then((map) => { if (!map && S.link === link) forgetRoom(); }).catch(() => { /* offline: it may still be there */ });
      }
      useLobby();
      if (ended !== CLOSE_IDLE) version.old().then((old) => { if (old && S.link === link) renew(stroll ? 'campus' : 'create'); });
    } else if ($('lobbyMsg').textContent === 'Connexion…') { // otherwise it says why the server refused
      lobbyMsg('Impossible de se connecter au serveur.');
    }
  }
}

// The server has been updated since this page was opened: opens the new one, on the same screen.
function renew(mode, code) {
  version.renew({ map: $('mapInput').value, alone: $('privateInput').checked });
  try { localStorage.setItem('desupelec.name', $('nameInput').value.trim().slice(0, 20)); } catch { /* ignore */ }
  if (mode === 'campus') location.reload(); else location.href = mode === 'join' ? '/?r=' + encodeURIComponent(code) : '/?cs';
}

// The key of the last visit. If its connection broke and one comes in anew, the server takes away the body left there.
export const VISIT = 'desupelec.visit';
function lastVisit() {
  try { return sessionStorage.getItem(VISIT) ?? undefined; } catch { return undefined; }
}

// No news from the server, for now: nothing moves, and the screen says why.
export const isCut = () => !!S.link?.lost;
export function showCut() { $('cut').classList.toggle('hidden', !(S.connected && (isCut() || S.games.cut))); }
// Where it says so, and where one is invited to a match: the bubbles leave these places free. The size of the picture, each
// other and an open chat move them.
export let banners = [];
const banner = new ResizeObserver(() => { banners = [$('cut'), $('gameNotice'), ...document.querySelectorAll('#guideHint.high')].map((el) => el.getBoundingClientRect()).filter((box) => box.width); });
// Nobody walks on alone meanwhile. What is still held when the network is back counts, but not what was only tapped: no late shot.
function onLost(lost) {
  if (lost && S.pred) S.pred.velocity = [0, 0, 0];
  held.clicks = touch.clicks = 0;
  held.tap = false;
  showCut();
}

// Out of the campus or of a game, on the way to another one.
function leaveRoom() {
  hideNotice();
  quality.leave();
  S.link?.leave();
  S.link = null;
  if (!S.connected) return;
  S.connected = false;
  showCut();
  unlockPointer();
  hud.show(false);
  resetGameState();
  updateClickToPlay();
  $('pcMenu').classList.add('alone');
}

// Back on the campus, in front of the computer.
function backToCampus() {
  chooseCampus('campus');
  showScreen('lobby');
  if (lookChosen) { connect('campus', $('campusBtn'), 'pc'); return; }
  leaveRoom(); // came by an invitation: they have yet to choose a character
  arriveAt = 'pc';
}

// Signed in or out at the old computer: the campus must know who is there from now on.
export const account = new Account({
  onChange: () => { if (S.connected && S.stroll) backToCampus(); },
  onDone: (done) => quests.merge(done),
});

function resetGameState() {
  if (S.chatOpen) closeChat(false); // put out while writing: elsewhere, the keys walk
  hud.forget();
  S.games.dispose();
  utility?.clear();
  for (const b of S.bodies.values()) scene.remove(b.model.root);
  S.bodies.clear();
  for (const c of S.corpses) scene.remove(c.root);
  S.corpses = [];
  for (const it of S.items.values()) scene.remove(it);
  S.items.clear();
  if (S.bombMesh) { scene.remove(S.bombMesh); S.bombMesh = null; }
  if (S.self) { scene.remove(S.self.root); S.self = null; }
  if (S.ownBody) { scene.remove(S.ownBody.root); S.ownBody = null; }
  waitFor(null);
  guide.leave(); answers.close(); facing.drop(); people.clear(); labels.clear(); S.person = null; S.stroll = false; S.meals.clear(); S.slice?.update(camera, null);
  document.documentElement.classList.remove('campus', 'eyes');
  S.pred = null; S.pending = []; S.snaps = []; S.roster.clear(); S.game = null;
  // player ids and the clock start again in another game: a death left here would hide a player there
  S.killed.clear(); S.spectateId = 0; S.lastKiller = 0; S.deathPos = null;
  S.myId = 0; S.team = SPEC; S.alive = false; S.everSpawned = false;
  if (S.wakeLock) S.wakeLock.release().catch(() => {});
  setAddress(homeAddress());
}

// ------------------------------------------------------------------ screens

// The back button of a phone: see page.js.
export const back = new Back(() => {
  const open = (id) => !$(id).classList.contains('hidden');
  if (!S.connected) return null;
  if (facing.on) facing.leave();
  else if (S.games.taken) document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', cancelable: true })); // the game has the keys
  else if (S.chatOpen) closeChat(false);
  else if (open('plan')) radar.toggle();
  else if (open('scoreboard')) $('scoreboard').classList.add('hidden');
  else if (quests.writing) toast('Finis d’abord ta copie');
  else if (anyMenuOpen() && !(S.teamOpen && S.team === SPEC)) closeMenus();
  else {
    $('teamMenu').classList.add('hidden'); // open, it means that one has no team yet: the pause menu has the way out, and the teams
    pauseGame();
    return false;
  }
  return true;
});

const MENUS = ['lobby', 'pcMenu', 'teamMenu', 'buyMenu', 'pauseMenu', 'questMenu', 'presentMenu', 'ranksMenu', 'examMenu', 'projectionMenu', 'listsMenu'];
// A second tap in the same place as the one that opened them would begin a match, or an exam, that nobody has read the name of.
const TWICE = 600, SAME = 40; // ms, px
let opened = null; // { at, x, y }: when a menu came up, and where the last finger was
const finger = { x: 0, y: 0 };
export function showScreen(name) {
  if (name && $(name).classList.contains('hidden')) opened = { at: performance.now(), ...finger };
  if (name === 'lobby' || name === 'pcMenu') $(name).querySelector('.nameSlot').append($('nameBox')); // the same field on both
  if (name !== 'listsMenu') listsMenu.closed();
  if (name !== 'examMenu') quests.forget();
  for (const id of MENUS) $(id).classList.toggle('hidden', id !== name);
  S.teamOpen = name === 'teamMenu';
  S.buyOpen = name === 'buyMenu';
  updateClickToPlay();
  if (name !== 'pauseMenu') back.stay(); // whoever goes on playing stays
}

export function anyMenuOpen() {
  return MENUS.some((id) => !$(id).classList.contains('hidden'));
}

export function updateClickToPlay() {
  const show = S.connected && !anyMenuOpen() && !inGame() && !S.chatOpen && !S.games.taken && !facing.on;
  $('clickToPlay').classList.toggle('hidden', !show);
  document.documentElement.classList.toggle('playing', S.connected && inGame());
}

export function toast(text, ms = 1800) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

export async function copyInvite(url = inviteUrl(), text = 'Rejoins ma partie de_supelec') {
  if (S.touch && navigator.share) {
    try { await navigator.share({ title: 'de_supelec', text, url }); return; } catch (e) {
      if (e.name === 'AbortError') return; // the player closed the share sheet
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Lien copié : ' + url);
  } catch {
    if (!S.games.taken) $('inviteLink').select();
    toast('Copiez le lien : ' + url);
  }
}
export const closeRanks = () => { if (S.connected) closeMenus(); else showScreen('lobby'); };

const sensInput = $('sensInput'), volInput = $('volInput'), fovInput = $('fovInput');
const touchSensInput = $('touchSensInput'), autoFireInput = $('autoFireInput'), aimAssistInput = $('aimAssistInput');
export const syncSettingsLabels = () => {
  $('sensVal').textContent = Number(settings.sens).toFixed(1);
  $('touchSensVal').textContent = Number(settings.touchSens).toFixed(1);
  autoFireInput.checked = settings.autoFire;
  aimAssistInput.checked = settings.aimAssist;
  $('volVal').textContent = Math.round(settings.volume * 100) + ' %';
  $('fovVal').textContent = settings.fov + '°';
};
// The same choice before entering and in the menu.
const qualityInputs = [...document.querySelectorAll('.qualityInput')], LEVEL_NAMES = { low: 'basse', medium: 'moyenne', high: 'haute' };
export const showQuality = () => { for (const input of qualityInputs) { input.value = quality.chosen; input.options[0].textContent = `Automatique (${LEVEL_NAMES[quality.automatic]})`; } };
let lostBefore = false;
// Phones take the graphics card back, mostly from a page left in the background. What it held is gone (render/memory.js).
export let drawingLost = false;

// Keys are read by their place on the keyboard, so moving works the same on both. The layout matters for the keys
// that carry another letter: M is elsewhere, and the help must name what is printed on the keys.
export const LAYOUTS = {
  azerty: { team: 'Semicolon', move: 'ZQSD', last: 'A' },
  qwerty: { team: 'KeyM', move: 'WASD', last: 'Q' },
};
const LAYOUT_SIGNS = { KeyQ: { a: 'azerty', q: 'qwerty' }, KeyA: { q: 'azerty', a: 'qwerty' }, KeyW: { z: 'azerty', w: 'qwerty' }, KeyZ: { w: 'azerty', z: 'qwerty' } };
export let layout;
function setLayout(name) {
  if (layout === name) return;
  layout = name;
  for (const el of document.querySelectorAll('[data-key]')) el.textContent = LAYOUTS[name][el.dataset.key];
  $('keyboardInput').value = name;
  $('keyboardAbout').textContent = `${LAYOUTS[name].move} pour se déplacer, ${LAYOUTS[name].last} pour l’arme précédente`;
}

// The players of each team. Those of the computer leave their place to whoever comes.
export function countTeams() {
  const many = (team) => [...S.roster.values()].filter((p) => p.team === team && !p.bot).length;
  $('countT').textContent = many(T); $('countCT').textContent = many(CT);
}

export function openTeamMenu() {
  unlockPointer();
  countTeams();
  $('inviteLink').value = inviteUrl();
  showScreen('teamMenu');
}

export function openBuyMenu() {
  if (!S.alive) { hud.chat('', 0, 'Vous devez être en vie pour acheter.', { system: true }); return; }
  unlockPointer();
  S.buyKey = S.team + ':' + S.priv.mn + ':' + S.priv.ar;
  renderBuyMenu(S.team, S.priv.mn, S.priv.ar, buy, S.pred?.slots);
  showScreen('buyMenu');
}

export function buy(id) {
  if (isCut()) { toast('Pas de réseau : achat impossible'); return; }
  send({ t: 'buy', i: id });
  audio.ui();
}

export function openQuests() {
  unlockPointer();
  keys.clear();
  showScreen('questMenu');
}

export function closeMenus() {
  showScreen(null);
  lockPointer();
}

export const memory = new Memory(store, (k) => { if (S.connected && S.stroll) S.link?.keep({ t: 'remind', facts: k }); });
export const deeds = new Deeds((d) => { if (S.connected && S.stroll) S.link?.keep({ t: 'deeds', d }); });

// The first minute of a newcomer, see guide.js.
export const guide = new Guide({ store, send: (m) => S.link?.keep(m), people, labels, keys: () => LAYOUTS[layout].move, touch: () => S.touch, scene, floor: (x, y, z) => S.world.traceLine([x, y, z + 20], [x, y, z - 20]).endpos[2] });

const CHOICES = { botsInput: 'desupelec.bots', roundsInput: 'desupelec.rounds' }; // who takes the empty places of a match, and how long it is: the last choices

// load(id, show): loads a map, see main.js.
export function startLobby(load) {
  loadMap = load;
  for (const [id, m] of Object.entries(MAPS)) if (!m.stroll) $('mapInput').add(new Option(m.name, id));
  $('mapInput').value = DEFAULT_MAP;
  $('mapInput').addEventListener('change', aboutMap);
  aboutMap();
  for (const [id, key] of Object.entries(CHOICES)) {
    const input = $(id), usual = input.value;
    try { input.value = localStorage.getItem(key) ?? usual; } catch { /* ignore */ }
    input.value ||= usual; // one that no longer exists
    input.addEventListener('change', () => { try { localStorage.setItem(key, input.value); } catch { /* ignore */ } });
  }
  try { savedName = localStorage.getItem('desupelec.name') || ''; } catch { /* ignore */ }
  $('nameInput').value ||= savedName || 'Joueur' + Math.floor(100 + Math.random() * 900); // or what was typed before this file came
  try { S.look = localStorage.getItem('desupelec.look'); } catch { /* ignore */ }
  if (isLook(S.look)) lookChosen = true; else S.look = LOOKS[Math.floor(Math.random() * LOOKS.length)][0];
  $('looks').style.setProperty('--many', LOOKS.length);
  $('looks').append(...LOOKS.map(([name, title], i) => {
    const label = document.createElement('label'), input = document.createElement('input'), face = document.createElement('i'); // its place in looks.webp
    Object.assign(input, { type: 'radio', name: 'look', value: name, checked: name === S.look });
    face.setAttribute('role', 'img');
    face.setAttribute('aria-label', title);
    face.style.setProperty('--at', i);
    label.title = title;
    label.append(input, face);
    input.addEventListener('change', () => chooseLook(name));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('campusBtn').click(); });
    return label;
  }));
  setInterval(refreshRooms, ROOMS_EVERY);
  for (const type of ['pointerdown', 'pointermove', 'keydown']) $('pcMenu').addEventListener(type, useLobby);
  document.addEventListener('visibilitychange', useLobby);
  refreshRooms();
  onTap($('noticeJoin'), joinNotice);
  onTap($('noticeClose'), closeNotice);
  chooseCampus(campus);
  $('toGif').addEventListener('click', () => { chooseCampus('campus'); setAddress(homeAddress()); });
  for (const id of ['game', 'cut', 'gameNotice', 'chat', 'guideHint']) banner.observe($(id));

  $('campusBtn').onclick = $('nameInput').onkeydown = null; // those of early.js
  $('campusBtn').addEventListener('click', () => connect('campus', $('campusBtn'), arriveAt));
  $('pcClose').addEventListener('click', () => { if (S.connected) closeMenus(); else backToCampus(); });
  $('createBtn').addEventListener('click', () => connect('create'));
  $('joinBtn').addEventListener('click', () => connect('join'));
  $('codeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') connect('join'); });
  $('nameInput').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (!$('lobby').classList.contains('hidden')) $('campusBtn').click(); else connect($('codeInput').value.trim() ? 'join' : 'create');
  });
  document.addEventListener('pointerdown', (e) => { finger.x = e.clientX; finger.y = e.clientY; }, { capture: true, passive: true });
  for (const id of ['pcMenu', 'examMenu']) $(id).addEventListener('click', (e) => { if (opened && performance.now() - opened.at < TWICE && Math.hypot(e.clientX - opened.x, e.clientY - opened.y) < SAME) e.stopPropagation(); }, true);
  $('copyInvite').addEventListener('click', () => copyInvite());
  $('copyInvite2').addEventListener('click', () => copyInvite());
  $('inviteLink').addEventListener('focus', (e) => e.target.select());

  for (const btn of document.querySelectorAll('#teamMenu [data-team]')) {
    btn.addEventListener('click', () => {
      audio.init();
      sendSurely({ t: 'team', team: btn.dataset.team });
      showScreen(null);
      lockPointer();
    });
  }

  $('resumeBtn').addEventListener('click', () => { showScreen(null); lockPointer(); });
  $('unstuckBtn').addEventListener('click', () => {
    // also lets go of anything the page believes is still held down
    keys.clear(); touch.reset(); touch.setDuck(false);
    held.buttons = held.clicks = 0;
    sendSurely({ t: 'unstuck' });
    closeMenus();
  });
  $('projectionClose').addEventListener('click', closeMenus);
  $('presentBtn').addEventListener('click', openPresent);
  $('presentClose').addEventListener('click', closeMenus);
  $('presentShare').addEventListener('click', () => copyInvite(location.origin + homeAddress(), 'Rejoins-moi sur le campus'));
  $('questBtn').addEventListener('click', () => showScreen('questMenu'));
  for (const b of document.querySelectorAll('.ranksBtn')) b.addEventListener('click', () => {
    showScreen('ranksMenu');
    import('./ranks.js').then(({ loadRanks }) => loadRanks(account.name), () => { $('ranksBody').textContent = 'Les classements ne répondent pas pour le moment.'; });
  });
  $('ranksClose').addEventListener('click', closeRanks);
  $('pauseTeamBtn').addEventListener('click', () => openTeamMenu());
  $('leaveBtn').addEventListener('click', () => {
    if (!S.stroll) { backToCampus(); return; }
    const cut = isCut();
    leaveRoom();
    if (cut) showScreen('lobby'); else back.leave(() => location.replace('/')); // without a network, the browser would only show an error of its own
  });
  // ?game=football starts a mini-game once on the campus, ?game=football&code=CODE joins the one of a friend (games/index.js).
  S.invited = asked(params);

  // An invitation goes straight to the game; ?cs opens the computer without walking to it.
  $('pcMenu').classList.add('alone');
  if (urlCode || params.has('cs')) { showScreen('pcMenu'); if (urlCode) suggestJoin(urlCode); }

  $('buyClose').addEventListener('click', () => closeMenus());
  sensInput.value = settings.sens; volInput.value = settings.volume; fovInput.value = settings.fov;
  syncSettingsLabels();
  sensInput.addEventListener('input', () => { settings.sens = Number(sensInput.value); syncSettingsLabels(); saveSettings(); });
  touchSensInput.value = settings.touchSens;
  touchSensInput.addEventListener('input', () => { settings.touchSens = Number(touchSensInput.value); syncSettingsLabels(); saveSettings(); });
  autoFireInput.addEventListener('change', () => { setAutoFire(autoFireInput.checked); saveSettings(); });
  aimAssistInput.addEventListener('change', () => { settings.aimAssist = aimAssistInput.checked; saveSettings(); });
  volInput.addEventListener('input', () => { settings.volume = Number(volInput.value); audio.setVolume(settings.volume); syncSettingsLabels(); saveSettings(); });
  fovInput.addEventListener('input', () => { settings.fov = Number(fovInput.value); syncSettingsLabels(); saveSettings(); });
  showQuality();
  for (const input of qualityInputs) input.addEventListener('change', () => {
    quality.choose(input.value);
    resolution.again(); sharpness.again(); // measure again from here
    applyQuality();
    showQuality();
    if (!S.worldRenderer) {
      drawAtLevel();
      if (quality.ended) lobbyMsg(quality.notice);
    } else if ((quality.level === 'low') !== (quality.start === 'low')) toast('Les textures changeront à ta prochaine visite');
  });
  try { lostBefore = sessionStorage.getItem('desupelec.lost') !== null; sessionStorage.removeItem('desupelec.lost'); } catch { /* storage unavailable */ }
  if (quality.ended) lobbyMsg(quality.notice);
  else if (version.renewed) {
    const { map, alone } = version.renewed;
    if (MAPS[map] && !MAPS[map].stroll) { $('mapInput').value = map; aboutMap(); }
    $('privateInput').checked = !!alone;
    lobbyMsg('Le jeu vient d’être mis à jour. C’est reparti !');
    $('pcMsg').scrollIntoView({ block: 'nearest' }); // at the bottom of the window, out of a phone held sideways
  }
  else if (lostBefore) lobbyMsg('L’affichage 3D s’est coupé et la page s’est rechargée. Tu peux revenir.');
  document.addEventListener('visibilitychange', () => quality.show(!document.hidden));
  window.addEventListener('pagehide', () => quality.show(false));
  renderer.domElement.addEventListener('webglcontextlost', () => {
    drawingLost = true;
    const again = () => {
      if (document.hidden) return;
      try { sessionStorage.setItem('desupelec.lost', '1'); } catch { /* storage unavailable */ }
      location.reload();
    };
    if (!document.hidden) quality.failed();
    document.addEventListener('visibilitychange', again);
    setTimeout(again, 500);
  });
  setLayout(settings.keyboard ?? (/^fr(?!-(CA|CH))/i.test(navigator.language) ? 'azerty' : 'qwerty'));
  $('keyboardInput').addEventListener('change', () => { settings.keyboard = $('keyboardInput').value; setLayout(settings.keyboard); saveSettings(); });
  // Until the player chooses, the letters they type tell which one it is.
  document.addEventListener('keydown', (e) => {
    const seen = !settings.keyboard && LAYOUT_SIGNS[e.code]?.[e.key.toLowerCase()];
    if (seen) setLayout(seen);
  }, true);
}
