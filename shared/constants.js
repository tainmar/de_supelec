// Shared game constants (server + client). Units are Quake/GoldSrc units, angles in degrees.

export const TICK_RATE = 64;
export const TICK_DT = 1 / TICK_RATE; // exactly representable (power of two)
export const TICK_MS = 1000 / TICK_RATE;
export const SNAPSHOT_EVERY = 2; // 32 snapshots per second
export const INTERP_MS = 100; // remote entity interpolation delay
export const MAX_UNLAG_MS = 400;

export const BTN = {
  ATTACK: 1, ATTACK2: 2, JUMP: 4, DUCK: 8, USE: 16, RELOAD: 32, WALK: 64,
  FORWARD: 128, BACK: 256, LEFT: 512, RIGHT: 1024, DROP: 2048,
};

export const MOVE = {
  gravity: 800,
  stopspeed: 75,
  accelerate: 5,
  airaccelerate: 10,
  friction: 4,
  edgefriction: 2,
  stepsize: 18,
  maxvelocity: 2000,
  forwardspeed: 400,
  maxspeed: 320,
  jumpSpeed: Math.sqrt(2 * 800 * 45),
  climbSpeed: 200,
  duckTime: 0.4,
  walkFactor: 0.52,
  duckFactor: 0.333,
};

// Player hulls. usehull 0 = standing (BSP clip hull 1), 1 = ducked (BSP clip hull 3).
export const PLAYER_MINS = [[-16, -16, -36], [-16, -16, -18]];
export const PLAYER_MAXS = [[16, 16, 36], [16, 16, 18]];
export const VIEW_STAND = 28;
export const VIEW_DUCK = 12;

export const TEAM = { SPEC: 0, T: 1, CT: 2 };
export const TEAM_NAME = ['Spectateurs', 'Terroristes', 'Anti-Terroristes'];

export const RULES = {
  maxPlayers: 12,
  maxPerTeam: 6,
  startMoney: 800,
  maxMoney: 16000,
  warmupMoney: 16000,
  freezeTime: 5,
  roundTime: 115,
  buyTime: 45,
  roundEndTime: 5,
  bombTimer: 40,
  plantTime: 3,
  defuseTime: 10,
  defuseTimeKit: 5,
  winRounds: 16,
  killReward: 300,
  winElim: 3250,
  winBomb: 3500,
  winTime: 3250,
  lossBase: 1400,
  lossStep: 500,
  lossMax: 3400,
  plantBonus: 800,
  buyZoneRadius: 320,
  defuseRange: 72,
  bombRadius: 1000,
  bombDamage: 500,
  warmupRespawn: 2,
};

// Weapons. Values follow Counter-Strike 1.6 closely where practical.
// slot: 1 primary, 2 pistol, 3 knife, 5 bomb.
export const WEAPONS = {
  knife: { id: 'knife', slot: 3, name: 'Couteau', price: 0, speed: 250, deploy: 0.75 },
  glock: { id: 'glock', slot: 2, name: 'Glock-18', price: 400, clip: 20, reserve: 120, dmg: 25, range: 0.75, pen: 0.525, cycle: 0.2, auto: false, reload: 2.2, speed: 250, deploy: 0.75, kind: 'pistol', team: 1,
    // burst mode: 3 rounds, the 2nd and 3rd 0.1 s apart with fixed spread and lower damage, 0.5 s between bursts
    burst: { cycle: 0.5, count: 3, gap: 0.1, dmg: 18, range: 0.9, spread: 0.05 } },
  usp: { id: 'usp', slot: 2, name: 'USP', price: 500, clip: 12, reserve: 100, dmg: 34, range: 0.79, pen: 0.5, cycle: 0.225, auto: false, reload: 2.7, speed: 250, deploy: 0.75, kind: 'pistol', team: 2,
    silencer: { dmg: 30, range: 0.79, time: 3.0 } },
  deagle: { id: 'deagle', slot: 2, name: 'Desert Eagle', price: 650, clip: 7, reserve: 35, dmg: 54, range: 0.81, pen: 0.75, cycle: 0.225, auto: false, reload: 2.2, speed: 250, deploy: 0.75, kind: 'pistol' },
  mp5: { id: 'mp5', slot: 1, name: 'MP5', price: 1500, clip: 30, reserve: 120, dmg: 26, range: 0.84, pen: 0.5, cycle: 0.075, auto: true, reload: 2.63, speed: 250, deploy: 0.75, kind: 'smg' },
  ak47: { id: 'ak47', slot: 1, name: 'AK-47', price: 2500, clip: 30, reserve: 90, dmg: 36, range: 0.98, pen: 0.775, cycle: 0.0955, auto: true, reload: 2.45, speed: 221, deploy: 1.0, kind: 'rifle', team: 1 },
  m4a1: { id: 'm4a1', slot: 1, name: 'M4A1', price: 3100, clip: 30, reserve: 90, dmg: 32, range: 0.97, pen: 0.7, cycle: 0.0875, auto: true, reload: 3.05, speed: 230, deploy: 1.0, kind: 'rifle', team: 2,
    silencer: { dmg: 33, range: 0.95, time: 2.0 } },
  awp: { id: 'awp', slot: 1, name: 'AWP', price: 4750, clip: 10, reserve: 30, dmg: 115, range: 0.99, pen: 0.975, cycle: 1.45, auto: false, reload: 2.5, speed: 210, scopedSpeed: 150, deploy: 1.25, kind: 'sniper' },
  c4: { id: 'c4', slot: 5, name: 'C4', price: 0, speed: 250, deploy: 0.75 },
};
export const WEAPON_IDS = Object.keys(WEAPONS);
export const WEAPON_INDEX = Object.fromEntries(WEAPON_IDS.map((k, i) => [k, i]));

export const EQUIP = {
  vest: { id: 'vest', name: 'Kevlar', price: 650 },
  vesthelm: { id: 'vesthelm', name: 'Kevlar + Casque', price: 1000, helmetOnly: 350 },
  defuser: { id: 'defuser', name: 'Kit de désamorçage', price: 200, team: 2 },
};

// Price of a piece of equipment for a player: with an intact vest, only the helmet is paid for.
export function equipPrice(id, armor) {
  const def = EQUIP[id];
  return def.helmetOnly && armor >= 100 ? def.helmetOnly : def.price;
}

export const HITGROUP = { GENERIC: 0, HEAD: 1, CHEST: 2, STOMACH: 3, LEGS: 4 };
export const HITGROUP_MULT = [1, 4, 1, 1.25, 0.75];

export const FOV_DEFAULT = 90; // horizontal FOV at 4:3, like CS 1.6
export const AWP_ZOOM = [90, 40, 10];
