// The hands of the player: keyboard, mouse and fingers, the button of the moment, the chat.

import { amphiAction, WORDS } from '/shared/places.js';
import { atGate, facesGate, GATES, PC_REACH, PIZZA_REACH, TALK_REACH } from '/shared/campus.js';
import { BTN, PLAYER_MINS, RULES, TICK_DT, VIEW_DUCK, WEAPONS } from '/shared/constants.js';
import { hasShield } from '/shared/sim.js';
import { assistStep, assistTarget, AutoFire, lookGain, nextShot, repeatTrigger, targetOnRay } from '/shared/touch-assist.js';
import { BUY_LIST, renderScoreboard } from './hud.js';
import { clickAlways, noDefault, TouchControls } from './touch.js';
import { LISTS, listsOf, watchable, YEARS } from '/shared/lists.js';
import { drawSafetySlide } from './render/safety.js';
import { Offer } from './press.js';
import { Answers } from './answers.js';
import { FaceToFace } from './talk.js';
import { solidsAround } from './objects/index.js';
import {
  $, CT, DEG, HANDHELD, params, playerName, playerTeam, renderTime, S, saveSettings, serverNow, settings, SPEC, T,
} from './state.js';
import { audio, hud, people, radar, renderer, utility, zoomFov } from './stage.js';
import { cycleSpectate, interpolatedBodies, mealOf } from './others.js';
import {
  anyMenuOpen, buy, closeMenus, closeRanks, deeds, drawingLost, guide, joinNotice, layout, LAYOUTS, listsMenu,
  lobbyMsg, notice, openBuyMenu, openPresent, openQuests, openTeamMenu, personal, quests, refreshRooms, showScreen, syncSettingsLabels,
  travel, updateClickToPlay, useLobby,
} from './lobby.js';
import { sendSurely } from './network.js';


// ------------------------------------------------------------------ pointer lock & input

export function showScores() {
  renderScoreboard(S.roster, S.myId, S.game ? S.game.sc : null);
}

export const keys = new Set();
// buttons: of the mouse. clicks: pressed since the last command, as a click shorter than a tick or a frame still counts. tap: E was.
export const held = { buttons: 0, clicks: 0, tap: false };

// Pointer lock is preferred. Embedded browsers (iframes, app panes) may refuse it: we then fall
// back to plain mouse movement over the canvas, plus arrow keys to turn.
export function inGame() {
  return document.pointerLockElement === renderer.domElement || S.playingFree;
}

function startFreeLook() {
  S.playingFree = true;
  renderer.domElement.style.cursor = 'none';
  updateClickToPlay();
}

export function lockPointer() {
  if (!S.connected) return;
  if (S.touch) { startTouchPlay(); return; }
  const el = renderer.domElement;
  S.lockWanted = true;
  if (document.pointerLockElement === el) return;
  S.lockPending = true;
  try {
    const p = el.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => { try { const q = el.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch { /* ignore */ } });
  } catch {
    try { el.requestPointerLock(); } catch { /* ignore */ }
  }
  clearTimeout(S.lockTimer);
  S.lockTimer = setTimeout(() => {
    S.lockPending = false;
    if (document.pointerLockElement !== el && S.connected && !anyMenuOpen() && !S.chatOpen) startFreeLook();
  }, 450);
}

export function unlockPointer() {
  S.playingFree = false;
  renderer.domElement.style.cursor = '';
  clearTimeout(S.lockTimer);
  S.lockPending = S.lockWanted = false;
  held.tap = false;
  touch.rest();
  if (document.pointerLockElement) document.exitPointerLock();
  updateClickToPlay();
}

export function pauseGame() {
  unlockPointer();
  held.buttons = 0;
  held.clicks = 0;
  if (S.connected && !anyMenuOpen() && !S.chatOpen && !S.games.taken && !facing.on) {
    $('pauseCode').textContent = S.code;
    $('unstuckBtn').classList.toggle('hidden', !S.alive);
    $('leaveBtn').textContent = S.stroll ? 'Quitter le campus' : 'Quitter la partie et revenir sur le campus';
    showScreen('pauseMenu');
    $('pauseMenu').querySelector('.panel').scrollTop = 0; // « Reprendre » is at the top, wherever one had left it
  }
}

function press(e) {
  if (!GAME_KEYS.has(e.code)) return;
  keys.add(e.code);
  if (e.code.startsWith('Control') || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
}

function cycleWeapon(dir) {
  const order = [1, 2, 3, 4, 5].filter((k) => S.pred.slots[k] && S.pred.slots[k].id !== 'shield');
  if (!order.length) return;
  const cur = WEAPONS[S.pred.weapon] ? WEAPONS[S.pred.weapon].slot : 3;
  let i = order.indexOf(cur);
  i = (i + dir + order.length) % order.length;
  S.slotReq = order[i];
}

const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ControlLeft', 'ControlRight', 'KeyC', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyR', 'KeyG', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

// ------------------------------------------------------------------ touch input

export const touch = new TouchControls({
  onLook(dx, dy, speed) {
    if (S.action === 'defuse') return; // the view is held on the bomb
    const zoomScale = S.pred && S.pred.zoom ? zoomFov(S.pred) / 90 : 1;
    const k = 0.32 * settings.touchSens * lookGain(speed) * zoomScale * S.lookDrag;
    turnView(-dx * k, dy * k * 0.8);
  },
  onPress(name) {
    switch (name) {
      case 'action':
        pressed = { action: meant(), mate: S.mate };
        if (pressed.action !== 'write' && !useCampus(pressed.action) && useLabels[pressed.action]) held.tap = true;
        break;
      case 'menu': pauseGame(); break;
      case 'quests': openQuests(); break;
      case 'present': openPresent(); break;
      case 'buy': openBuyMenu(); break;
      case 'auto': setAutoFire(!settings.autoFire); saveSettings(); break;
      case 'score':
        $('scoreboard').classList.toggle('hidden');
        showScores();
        break;
      default: break;
    }
  },
  // a long press on the scores shows them only while it lasts; a tap leaves them until the next touch
  onRelease(name, ms) {
    if (name === 'score' && ms > 350) $('scoreboard').classList.add('hidden');
    if (name === 'chat') openChat(false); // on release: iOS refuses to open its keyboard before that
    if (name === 'action' && pressed?.action === 'write' && ms < Infinity) writeTo(pressed.mate);
  },
  onTap() { if (!S.alive && !wrote) cycleSpectate(1); },
  watching: () => !S.alive && !!S.spectateId,
});
export const autoFire = new AutoFire();
export const offer = new Offer(); // what the button of the moment says on the campus
// face to face with a character: talk.js
export const facing = new FaceToFace($('talk'), {
  send: sendSurely, world: () => S.world, solids: (at, reach) => solidsAround(S.map.entities, at, reach), tick: () => audio.ui(),
  me: () => (S.pred ? { pos: S.renderOrigin ?? S.pred.origin, body: S.self } : null),
  enter() {
    hud.forget(); answers.close();
    if (S.chatOpen) closeChat(false); // opened while the first word was on its way
    if (anyMenuOpen()) showScreen(null);
    radar.close();
    $('scoreboard').classList.add('hidden');
    keys.delete('KeyE'); keys.delete('Space'); // they read on. The others are still held once it is over
    held.buttons = held.clicks = 0;
    unlockPointer();
    S.faceTo = { pos: facing.who.pos, until: Infinity };
  },
  left() { S.faceTo = null; if (S.connected && !anyMenuOpen()) lockPointer(); },
});
export const answers = new Answers($('answers'), (n, a) => { audio.ui(); sendSurely({ t: 'reply', n, a }); }); // to a student who asks something
let wrote = false; // the finger that came down last has closed the chat: it may walk or look around, not do anything else
let pressed = null; // { action, mate }: what the thumb that is on it came for

// What a press of that button means now, or null.
function meant() {
  if (!S.pred || anyMenuOpen() || facing.justOver()) return null;
  return S.stroll ? offer.pressed(performance.now()) : availableAction(S.pred);
}

function turnView(dyaw, dpitch) {
  S.yaw = (((S.yaw + dyaw) % 360) + 360) % 360;
  S.pitch = Math.max(-89, Math.min(89, S.pitch + dpitch));
}

export function setAutoFire(on) {
  settings.autoFire = on;
  autoFire.reset();
  touch.el.auto.classList.toggle('active', on);
  syncSettingsLabels();
}

// Laptops with a touch screen switch controls with whatever was used last.
function setTouchMode(on) {
  if (S.touch === on) return;
  S.touch = on;
  document.documentElement.classList.toggle('touch', on);
  touch.reset();
  if (S.connected && inGame()) {
    S.playingFree = on;
    if (document.pointerLockElement) document.exitPointerLock();
    updateClickToPlay();
  }
}

function startTouchPlay() {
  S.playingFree = true;
  updateClickToPlay();
  if (!HANDHELD) return;
  // Android: full screen, locked in landscape. iPhones support neither: the page stays as it is there.
  const root = document.documentElement;
  const lockLandscape = () => { try { screen.orientation.lock('landscape').catch(() => {}); } catch { /* unsupported */ } };
  if (document.fullscreenElement) lockLandscape();
  else if (root.requestFullscreen) root.requestFullscreen({ navigationUI: 'hide' }).then(lockLandscape, () => {});
  keepAwake();
}

// The screen must not switch off while the player is dead and just watching.
async function keepAwake() {
  if (!navigator.wakeLock || S.wakeLock) return;
  try {
    S.wakeLock = await navigator.wakeLock.request('screen');
    S.wakeLock.addEventListener('release', () => { S.wakeLock = null; });
  } catch { /* refused (low battery...) */ }
}

// Players as they are drawn at time rt, for the aiming helpers.
function drawnPlayers(rt) {
  const out = [];
  for (const [id, st] of interpolatedBodies(rt)) {
    const b = S.bodies.get(id), team = playerTeam(id);
    if (id === S.myId || !b || !b.visible || (S.pred && utility?.obscured(S.pred.origin, st.pos))) continue;
    out.push({ id, pos: st.pos, ducked: (st.flags & 1) === 1, enemy: (team === T || team === CT) && team !== S.team });
  }
  return out;
}

export function updateAimAssist(dt) {
  S.lookDrag = 1;
  const st = S.pred;
  if (!S.touch || S.stroll || !settings.aimAssist || !st || st.shieldUp || WEAPONS[st.weapon].slot === 4 || !inGame() || S.action || st.weapon === 'c4') return;
  const eye = [st.origin[0], st.origin[1], st.origin[2] + st.viewOfs];
  const target = assistTarget(S.world, S.glass, eye, S.pitch, S.yaw, drawnPlayers(renderTime()));
  if (!target) return;
  const a = assistStep(target, dt);
  S.lookDrag = a.drag;
  if (touch.engaged && !st.zoom) turnView(a.dyaw, a.dpitch);
}

const useLabels = { open: 'Ouvrir la porte', close: 'Fermer la porte', espresso: 'Servir un expresso', filter: 'Servir un café', pc: 'S’asseoir devant le vieux PC', pizza: 'Prendre une part de pizza', exam: 'Passer un examen', projection: 'Agrandir la projection', lipdub: 'Regarder le lipdub' };

// The other player one faces, close enough for a word.
function playerAhead(origin, person) {
  let best = null, least = TALK_REACH;
  const x = Math.cos(S.yaw * DEG), y = Math.sin(S.yaw * DEG);
  // A visitor on the side shouldn't turn "Continuer" into "Écrire" when we're looking at a student.
  let threshold = 0.5;
  if (person) {
    const dx = person.pos[0] - origin[0], dy = person.pos[1] - origin[1];
    const ahead = (x * dx + y * dy) / (Math.hypot(dx, dy) || 1);
    if (ahead > 0.8) threshold = ahead;
  }
  for (const [id, b] of S.bodies) {
    if (id === S.myId || !b.visible || !b.pos || Math.abs(b.pos[2] - origin[2]) > 60) continue;
    const dx = b.pos[0] - origin[0], dy = b.pos[1] - origin[1], d = Math.hypot(dx, dy);
    if (d < least && x * dx + y * dy > d * threshold) { least = d; best = id; }
  }
  return best;
}

// On the campus: who or what is within reach. Returns 'pc', 'pizza', 'game' (the mini-game S.mini), 'write' (to the player S.mate), 'talk' (to S.person), 'exam', 'projection', 'lists' and 'lipdub' (S.watch), or null.
function campusAction(st) {
  S.person = null;
  if (!S.stroll) return null;
  const { origin } = st, { pc } = S;
  S.gate = atGate(GATES[S.mapId], origin);
  if (S.gate && facesGate(S.gate, origin, S.yaw)) return 'gate';
  if (pc && Math.hypot(pc.at[0] - origin[0], pc.at[1] - origin[1]) < PC_REACH && Math.abs(pc.at[2] - origin[2]) < 50
    && Math.cos((S.yaw - pc.yaw) * DEG) > 0.35) return 'pc';
  if (S.pizza && !mealOf(S.myId)) {
    const [dx, dy, dz] = S.pizza.map((v, i) => v - origin[i]), d = Math.hypot(dx, dy);
    if (d < PIZZA_REACH && Math.abs(dz) < 50 && Math.cos(S.yaw * DEG) * dx + Math.sin(S.yaw * DEG) * dy > d * 0.5) return 'pizza';
  }
  S.mini = S.games.near(origin);
  if (!S.mini) guide.brought = null;
  if (guide.arrived && S.mini) return 'game';
  if (answers.on) return null; // one answers first, unless one went to one of those
  S.person = people.nearest(origin, S.yaw, serverNow(), { only: guide.sentTo }); // a word with nobody else while they are sent to somebody
  if (guide.brought && guide.brought === S.person) S.person = null; // they came to play: that one has nothing to add
  S.mate = playerAhead(origin, S.person);
  if (S.mate !== null) return 'write';
  if (S.person) return 'talk';
  if (S.mini) return 'game';
  S.watch = watchable([origin[0], origin[1], origin[2] + st.viewOfs], S.yaw, S.pitch);
  if (S.watch) return S.watch.lipdub ? 'lipdub' : 'lists';
  if (S.gate) return 'gate'; // the back turned to it, somebody to talk to comes first
  const there = amphiAction(S.world, st);
  // between two rows one looks at the board, and whoever sits there is at one's side
  if (there === 'exam' && (S.person = people.nearest(origin, S.yaw, serverNow(), { beside: true }))) return 'talk';
  return there;
}
function writeTo(mate) {
  const to = S.bodies.get(mate);
  if (to) S.faceTo = { pos: to.pos, until: performance.now() + 1500 };
  openChat(false);
}
export function actionLabel(action) {
  if (action === 'talk') return (people.tells(S.person) ? 'Suite · ' : 'Parler · ') + S.person.name;
  return action === 'game' ? S.games.label(S.mini) : action === 'write' ? 'Écrire à ' + playerName(S.mate) : action === 'lists' ? listsLabel(S.watch.year) : action === 'gate' ? WORDS[S.gate.to].go : useLabels[action];
}
function listsLabel(year) { return `Listes ${year} : ${listsOf(YEARS.find((y) => y.year === year)).map((id) => LISTS[id].name).join(' et ')}`; }

// Does what the contextual button says when it is not the server's business. Returns whether it did.
function useCampus(action) {
  if (action === 'pc') {
    unlockPointer();
    keys.clear();
    $('pcMenu').classList.remove('alone');
    lobbyMsg('');
    showScreen('pcMenu');
    useLobby(); refreshRooms();
    audio.ui();
    deeds.did('pc');
  } else if (action === 'gate') travel(S.gate);
  else if (action === 'game') {
    audio.init();
    S.games.play(S.mini);
  } else if (action === 'projection') {
    unlockPointer();
    keys.clear();
    const canvas = $('projection');
    drawSafetySlide(canvas.getContext('2d'), canvas.width, canvas.height);
    showScreen('projectionMenu');
    audio.ui();
  } else if (action === 'exam') {
    unlockPointer();
    keys.clear();
    quests.chooseExam();
    showScreen('examMenu');
    audio.ui();
  } else if (action === 'lists' || action === 'lipdub') {
    unlockPointer();
    keys.clear();
    showScreen('listsMenu');
    if (action === 'lipdub') listsMenu.showLipdub(); else listsMenu.showYears(S.watch.year);
    audio.ui();
  } else if (action === 'write') writeTo(S.mate);
  else if (action === 'pizza') sendSurely({ t: 'pizza' });
  else if (action === 'talk') {
    if (people.tells(S.person)) { people.hurry(S.person); return true; }
    facing.wants = S.person.id;
    sendSurely({ t: 'talk', n: S.person.id });
    S.faceTo = { pos: S.person.pos, until: performance.now() + 1500 };
  } else return false;
  return true;
}

// A door or a coffee machine.
function serviceAction(st) { return S.cafe.action(st, S, serverNow()) ?? S.doors.action(st, S, serverNow()); }

// What the contextual button does here, if anything.
export function availableAction(st) {
  const g = S.game;
  if (!g || (g.ph !== 'live' && g.ph !== 'warmup') || facing.justOver()) return null; // no button before it answers
  if (g.ph === 'warmup' || st.onground === -1) return serviceAction(st) ?? campusAction(st);
  if (S.team === T && st.slots[5] && S.world.inBombTarget(st.origin)) return 'plant';
  if (S.team === CT && g.b.s === 'planted') {
    // within reach once crouched, which the button takes care of
    const feet = st.origin[2] + PLAYER_MINS[st.usehull][2];
    const eye = feet - PLAYER_MINS[1][2] + VIEW_DUCK;
    if (Math.hypot(g.b.p[0] - st.origin[0], g.b.p[1] - st.origin[1], g.b.p[2] - eye) < RULES.defuseRange - 2) return 'defuse';
  }
  return serviceAction(st);
}

// Buttons for the next command, from the fingers and the helpers.
function touchButtons() {
  let b = touch.take();
  const st = S.pred;
  if (!st) { S.action = null; return b; }
  if (S.stroll) return (b | (touch.sprint && !(b & BTN.WALK) ? BTN.SPRINT : 0)) & ~BTN.ATTACK;

  // plant / defuse: one button held down does the whole sequence
  if (!touch.held('action')) {
    if (S.action === 'plant' && st.weapon === 'c4') {
      if (st.plantStart) return b; // the weapon cannot change until the simulation has cancelled the planting
      S.slotReq = st.slots[1] ? 1 : st.slots[2] ? 2 : 3;
    }
    S.action = null;
  } else if (!S.action) S.action = availableAction(st);
  if (useLabels[S.action]) return b | BTN.USE;
  if (S.action === 'plant') {
    if (st.weapon === 'c4') return b | BTN.ATTACK;
    if (st.slots[5]) S.slotReq = 5;
    return b & ~BTN.ATTACK;
  }
  if (S.action === 'defuse') {
    const p = S.game && S.game.b.s === 'planted' ? S.game.b.p : null;
    if (!p) return b;
    const d = [p[0] - st.origin[0], p[1] - st.origin[1], p[2] - st.origin[2] - st.viewOfs];
    const flat = Math.hypot(d[0], d[1]);
    const dyaw = flat > 2 ? ((((Math.atan2(d[1], d[0]) / DEG - S.yaw + 180) % 360) + 360) % 360) - 180 : 0;
    const dpitch = -Math.atan2(d[2], flat) / DEG - S.pitch;
    const step = 540 * TICK_DT;
    turnView(Math.max(-step, Math.min(step, dyaw)), Math.max(-step, Math.min(step, dpitch)));
    return (b & ~(BTN.ATTACK | BTN.JUMP)) | BTN.USE | BTN.DUCK;
  }

  const phase = S.game ? S.game.ph : null;
  if (settings.autoFire && !st.shieldUp && WEAPONS[st.weapon].slot !== 4 && phase !== 'freeze' && phase !== 'matchover') {
    const shot = nextShot(st, S.pitch, S.yaw);
    const hit = targetOnRay(S.world, S.glass, shot.eye, shot.dir, drawnPlayers(renderTime()));
    if (autoFire.update(st, hit)) return b | BTN.ATTACK;
  }
  return repeatTrigger(st, b);
}

const ALT_ICON = { knife: 'i-knife' };
for (const w of Object.values(WEAPONS)) {
  if (w.scopedSpeed) ALT_ICON[w.id] = 'i-scope';
  else if (w.silencer) ALT_ICON[w.id] = 'i-silencer';
  else if (w.burst) ALT_ICON[w.id] = 'i-burst';
}
export function updateTouchHud() {
  const st = S.alive ? S.pred : null;
  document.documentElement.classList.toggle('alive', !!st);
  document.documentElement.classList.toggle('watching', touch.cb.watching());
  touch.show('buy', !!st && !S.stroll && canBuyHere(st));
  const action = st && (S.action || availableAction(st));
  touch.show('action', !!action);
  if (action) touch.el.action.textContent = actionLabel(action) || (action === 'plant' ? 'Poser la bombe' : 'Désamorcer');
  if (!st) return;
  const alt = hasShield(st) && st.weapon !== 'c4' ? 'i-shield' : ALT_ICON[st.weapon];
  touch.show('alt', !!alt);
  if (alt) touch.icon('alt', alt);
  touch.el.alt.classList.toggle('active', st.shieldUp || !!st.zoom);
  touch.show('drop', hasShield(st) || (st.weapon !== 'knife' && WEAPONS[st.weapon].slot !== 4));
  const bar = $('slots'), key = bar.textContent + window.innerWidth;
  if (S.slotsKey !== key && bar.lastElementChild) { // the drop button follows the last weapon
    S.slotsKey = key;
    touch.el.drop.style.left = bar.lastElementChild.getBoundingClientRect().right + 4 + 'px';
  }
}

function canBuyHere(st) {
  const g = S.game;
  if (!g) return false;
  if (g.ph === 'warmup') return true;
  if (g.ph !== 'freeze' && g.ph !== 'live') return false;
  const elapsed = RULES.roundTime - (g.pe - serverNow()) / 1000; // since the end of the freeze time
  if (g.ph === 'live' && elapsed > RULES.buyTime - RULES.freezeTime) return false;
  return S.world.inBuyZone(S.team, st.origin);
}

function openChat(team) {
  S.chatOpen = true;
  S.chatTeam = team;
  keys.clear();
  held.buttons = 0;
  unlockPointer();
  const inp = $('chatInput'), hint = team ? 'Message à l’équipe…' : S.stroll ? 'Dis quelque chose…' : 'Message à tous…';
  $('chatLine').classList.remove('hidden');
  if (inp.placeholder !== hint) inp.value = ''; // what was left unsent waits here, but only for those it was meant for
  inp.placeholder = hint;
  inp.setSelectionRange(inp.value.length, inp.value.length);
  $('chat').classList.add('open');
  if (S.touch) inp.focus(); // within the touch event, or iOS keeps its keyboard closed
  else setTimeout(() => inp.focus(), 0);
}

export function closeChat(sendIt) {
  const inp = $('chatInput');
  const text = inp.value.trim();
  if (sendIt && text) sendSurely({ t: 'chat', m: text, team: S.chatTeam });
  if (sendIt) inp.value = '';
  inp.blur();
  $('chatLine').classList.add('hidden');
  $('chat').classList.remove('open');
  hud.fitChat();
  S.chatOpen = false;
  if (!anyMenuOpen()) lockPointer();
}

export function currentButtons() {
  const tapped = held.tap;
  held.tap = false;
  if (S.chatOpen || S.games.taken || facing.on || (anyMenuOpen() && !S.buyOpen)) return 0;
  let b = 0;
  if (keys.has('KeyW')) b |= BTN.FORWARD;
  if (keys.has('KeyS')) b |= BTN.BACK;
  if (keys.has('KeyA')) b |= BTN.LEFT;
  if (keys.has('KeyD')) b |= BTN.RIGHT;
  if (keys.has('Space')) b |= BTN.JUMP;
  if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC')) b |= BTN.DUCK;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) b |= S.stroll ? BTN.SPRINT : BTN.WALK;
  if (tapped || keys.has('KeyE')) b |= BTN.USE;
  if (keys.has('KeyR')) b |= BTN.RELOAD;
  if (keys.has('KeyG')) b |= BTN.DROP;
  if (inGame()) {
    const m = held.buttons | held.clicks;
    if (m & 1) b |= BTN.ATTACK;
    if (m & 2) b |= BTN.ATTACK2;
    if (S.touch) b |= touchButtons();
  }
  held.clicks = 0;
  return b;
}

// Listens to the hands.
export function startControls() {
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === renderer.domElement;
    if (locked && !S.lockWanted) { document.exitPointerLock(); return; } // asked for just before a menu or a game came, and given since
    if (locked) {
      S.playingFree = false;
      S.lockPending = false; // or the next Escape would not open the pause menu
      clearTimeout(S.lockTimer);
    } else if (!S.lockPending && !S.touch) {
      pauseGame();
    }
    updateClickToPlay();
  });

  $('clickToPlay').addEventListener('click', () => { audio.init(); lockPointer(); });

  document.addEventListener('mousemove', (e) => {
    if (S.touch || !inGame() || S.chatOpen || anyMenuOpen()) return;
    let dx = e.movementX || 0, dy = e.movementY || 0;
    // ignore absurd spikes (some browsers report a jump when locking)
    if (Math.abs(dx) > 800 || Math.abs(dy) > 800) return;
    const zoomScale = S.pred && S.pred.zoom ? zoomFov(S.pred) / 90 : 1;
    const k = settings.sens * 0.022 * zoomScale;
    S.yaw = (S.yaw - dx * k) % 360;
    if (S.yaw < 0) S.yaw += 360;
    S.pitch = Math.max(-89, Math.min(89, S.pitch + dy * k));
  });

  renderer.domElement.addEventListener('mousedown', (e) => {
    if (S.touch || !inGame()) return; // touch screens emulate mouse events
    audio.init();
    if (e.button === 0) { held.buttons |= 1; held.clicks |= 1; }
    if (e.button === 2) { held.buttons |= 2; held.clicks |= 2; }
    if (!S.alive && e.button === 0) cycleSpectate(1);
    if (!S.alive && e.button === 2) cycleSpectate(-1);
  });
  document.addEventListener('mouseup', (e) => {
    if (e.button === 0) held.buttons &= ~1;
    if (e.button === 2) held.buttons &= ~2;
  });
  document.addEventListener('contextmenu', (e) => { if (S.connected) e.preventDefault(); });
  document.addEventListener('wheel', (e) => {
    if (!inGame() || !S.pred || S.stroll) return;
    cycleWeapon(e.deltaY > 0 ? 1 : -1);
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (!S.connected || S.games.taken || facing.key(e)) return;
    if (facing.on && !(e.code === 'KeyJ' && personal())) { if (e.code !== 'KeyE' && e.code !== 'Space') press(e); return; }
    if (S.chatOpen) {
      if (e.code === 'Escape') { $('chatInput').value = ''; closeChat(false); e.preventDefault(); }
      return;
    }
    if (e.code === 'KeyJ' && notice && !S.buyOpen && !e.repeat && !e.target.closest?.('input, select')) { e.preventDefault(); joinNotice(); return; }
    if (e.code === 'Tab') {
      e.preventDefault();
      if (S.stroll) {
        if (e.repeat) return;
        if (!$('presentMenu').classList.contains('hidden')) closeMenus(); else if (!anyMenuOpen()) openPresent();
        return;
      }
      $('scoreboard').classList.remove('hidden');
      showScores();
      return;
    }
    if (S.buyOpen) {
      if (e.code === 'KeyB' || e.code === 'Escape') { e.preventDefault(); closeMenus(); return; }
      const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
      if (m || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        if (e.repeat) return;
        const key = m ? m[1] : e.key.toUpperCase();
        const it = BUY_LIST.find((b) => b.key === key);
        if (it) buy(it.id);
        return;
      }
    }
    if (e.code === 'Escape' && !$('pcMenu').classList.contains('hidden')) { closeMenus(); return; }
    if (e.code === 'Escape' && !$('presentMenu').classList.contains('hidden')) { closeMenus(); return; }
    if (!$('questMenu').classList.contains('hidden') && (e.code === 'Escape' || e.code === 'KeyO')) { closeMenus(); return; }
    // not in the middle of an exam: the sheet would be lost
    if (!$('projectionMenu').classList.contains('hidden') && (e.code === 'Escape' || e.code === 'KeyE')) { closeMenus(); return; }
    if (e.code === 'Escape' && !$('examMenu').classList.contains('hidden') && !quests.writing) { closeMenus(); return; }
    if (e.code === 'Escape' && !$('ranksMenu').classList.contains('hidden')) { closeRanks(); return; }
    if (e.code === 'Escape' && !$('listsMenu').classList.contains('hidden')) { closeMenus(); return; }
    if (S.teamOpen) {
      if (e.code === 'Escape' && S.team !== SPEC) { closeMenus(); }
      return;
    }
    if (anyMenuOpen() && !S.buyOpen) return;
    if (e.code === 'Escape' && S.playingFree) { e.preventDefault(); pauseGame(); return; }
    press(e);
    if (e.repeat) return;
    if (e.code === LAYOUTS[layout].team && !S.stroll) { openTeamMenu(); return; }
    const choice = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
    if (choice && answers.choose(choice[1] - 1, performance.now())) return;
    switch (e.code) {
      case 'KeyE': {
        const action = meant();
        if (useCampus(action)) e.preventDefault(); // or the chat would start with an E
        else if (action || !offer.kind) held.tap = true;
        break;
      }
      case 'KeyV': if (S.stroll) { S.firstPerson = !S.firstPerson; document.documentElement.classList.toggle('eyes', S.firstPerson); } break;
      case 'Digit1': S.slotReq = 1; break;
      case 'Digit2': S.slotReq = 2; break;
      case 'Digit3': S.slotReq = 3; break;
      case 'Digit4': S.slotReq = 4; break;
      case 'Digit5': S.slotReq = 5; break;
      case 'KeyQ':
        if (S.pred && S.pred.lastWeapon && WEAPONS[S.pred.lastWeapon]) {
          const sl = WEAPONS[S.pred.lastWeapon].slot;
          if (S.pred.slots[sl] && S.pred.slots[sl].id === S.pred.lastWeapon) S.slotReq = sl;
        }
        break;
      case 'KeyB': if (!S.buyOpen && !S.stroll) openBuyMenu(); break;
      case 'KeyO': if (S.stroll) { e.preventDefault(); openQuests(); } break;
      case 'KeyN': radar.toggle(); break;
      case 'Enter': case 'NumpadEnter': if (S.buyOpen) break; // falls through
      case 'KeyY': openChat(false); e.preventDefault(); break;
      case 'KeyU': openChat(!S.stroll); e.preventDefault(); break;
      default: break;
    }
  });

  document.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Tab') $('scoreboard').classList.add('hidden');
  });
  window.addEventListener('blur', () => { keys.clear(); held.tap = false; held.buttons = 0; held.clicks = 0; touch.reset(); });
  setAutoFire(settings.autoFire); // not saved here: the defaults depend on the device, only choices are stored
  setTouchMode(HANDHELD);
  // only useful where pages cannot go full screen by themselves (iPhone) and not already started from the home screen
  document.querySelector('.ios-hint').classList.toggle('hidden', !!document.fullscreenEnabled || !!navigator.standalone);
  window.addEventListener('pointerdown', (e) => {
    if (!params.has('touch')) setTouchMode(e.pointerType !== 'mouse');
    if (!S.touch) return;
    if (facing.justOver() && e.target.closest('[data-t="map"]')) e.stopPropagation(); // it lies under « Partir »
    wrote = S.chatOpen && !e.target.closest('#chatLine');
    if (wrote) closeChat(false);
    if (!e.target.closest('[data-t="score"]')) $('scoreboard').classList.add('hidden');
  }, true);
  window.addEventListener('pointerup', () => { if (S.touch && S.connected) audio.init(); }, true); // iOS suspends audio in the background
  clickAlways();

  $('slots').addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-slot]');
    if (el) S.slotReq = Number(el.dataset.slot);
  });
  $('slots').addEventListener('touchstart', noDefault, { passive: false });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { keys.clear(); touch.reset(); } else if (S.touch && S.connected) keepAwake();
  });

  $('chatInput').addEventListener('keydown', (e) => {
    // stopPropagation: the game would see the same Enter once the chat is closed, and open it again
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); closeChat(true); }
  });

  $('chatSend').addEventListener('pointerdown', (e) => e.preventDefault()); // the field keeps the keyboard of the phone until the click
  $('chatSend').addEventListener('click', () => closeChat(true));

  window.addEventListener('beforeunload', (e) => {
    if (S.connected && S.team !== SPEC && !S.stroll && !drawingLost) { e.preventDefault(); e.returnValue = ''; }
  });
}
