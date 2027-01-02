// Shared game constants. The server has its own copy, crates/sim/src/constants.rs, and a test compares the two. Units are Quake/GoldSrc units, angles in degrees.

export const TICK_RATE = 64;
export const TICK_DT = 1 / TICK_RATE; // exactly representable (power of two)
export const TICK_MS = 1000 / TICK_RATE;
export const SNAPSHOT_EVERY = 2; // 32 snapshots per second
export const INTERP_MS = 100; // remote entity interpolation delay
export const MAX_UNLAG_MS = 400;

export const BTN = {
  ATTACK: 1, ATTACK2: 2, JUMP: 4, DUCK: 8, USE: 16, RELOAD: 32, WALK: 64,
  FORWARD: 128, BACK: 256, LEFT: 512, RIGHT: 1024, DROP: 2048, SPRINT: 4096, // sprint: on the campus only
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

export const CLOSE_IDLE = 4001; // WebSocket close code of a player removed for doing nothing
export const CLOSE_AGAIN = 4002; // of a connection that another one replaces: the player is not leaving

export const RULES = {
  maxPlayers: 12,
  maxPerTeam: 6,
  awayAfter: 60, // s without touching anything: shown as away to the others
  idleKick: 300, // out of the campus or of the game
  idleWarning: 30, // s before that
  comeBack: 60, // s during which a player whose connection broke keeps their place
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
  shortMatch: 5, // the same, for a match chosen short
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
// Slot 1 is shared by primary firearms and the shield. Slot 4 cycles carried grenades.
export const GRENADES = ['hegrenade', 'flashbang', 'smokegrenade'];
export const THROW_WINDUP = 0.5;
export const THROW_RECOVERY = 0.5;
export const SHIELD_TIME = 0.4;
// Dimensions in world units. Height is measured from the player's feet.
export const SHIELD = { forward: 17, halfWidth: 17.5, halfHeight: 27, standing: 46, crouched: 26 };
export const EQUIPMENT_FLAGS = { CARRY: 1024, GUARD: 2048, PIN: 4096, THROW: 8192 };
export const SMOKE_LIFE = 21;
export const SMOKE_RADIUS = 138;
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
  // Append to keep existing network indices stable. Profile selects a shared recoil curve.
  p228: { id: 'p228', slot: 2, name: 'P228', price: 600, clip: 13, reserve: 52, dmg: 32, range: 0.8, pen: 0.8, cycle: 0.2, auto: false, reload: 2.7, speed: 250, deploy: 0.75, kind: 'pistol', profile: 'usp' },
  fiveseven: { id: 'fiveseven', slot: 2, name: 'Five-SeveN', price: 750, clip: 20, reserve: 100, dmg: 20, range: 0.885, pen: 0.75, cycle: 0.15, auto: false, reload: 2.7, speed: 250, deploy: 0.75, kind: 'pistol', team: 2, profile: 'glock' },
  elite: { id: 'elite', slot: 2, name: 'Dual Berettas', price: 800, clip: 30, reserve: 120, dmg: 36, range: 0.75, pen: 0.52, cycle: 0.13, auto: false, reload: 4.5, speed: 250, deploy: 0.75, kind: 'pistol', team: 1, profile: 'glock' },
  m3: { id: 'm3', slot: 1, name: 'M3', price: 1700, clip: 8, reserve: 32, dmg: 20, range: 0.56, pen: 0.5, cycle: 0.875, auto: false, reload: 3.8, speed: 230, deploy: 1, kind: 'shotgun', profile: 'shotgun', pellets: 9 },
  xm1014: { id: 'xm1014', slot: 1, name: 'XM1014', price: 3000, clip: 7, reserve: 32, dmg: 20, range: 0.61, pen: 0.5, cycle: 0.25, auto: true, reload: 3.4, speed: 240, deploy: 1, kind: 'shotgun', profile: 'shotgun', pellets: 6 },
  mac10: { id: 'mac10', slot: 1, name: 'MAC-10', price: 1400, clip: 30, reserve: 100, dmg: 29, range: 0.82, pen: 0.5, cycle: 0.07, auto: true, reload: 3.15, speed: 250, deploy: 0.75, kind: 'smg', team: 1, profile: 'mp5' },
  tmp: { id: 'tmp', slot: 1, name: 'TMP', price: 1250, clip: 30, reserve: 120, dmg: 20, range: 0.85, pen: 0.5, cycle: 0.07, auto: true, reload: 2.12, speed: 250, deploy: 0.75, kind: 'smg', team: 2, profile: 'mp5', suppressed: true },
  ump45: { id: 'ump45', slot: 1, name: 'UMP45', price: 1700, clip: 25, reserve: 100, dmg: 30, range: 0.82, pen: 0.5, cycle: 0.1, auto: true, reload: 3.5, speed: 250, deploy: 0.75, kind: 'smg', profile: 'mp5' },
  p90: { id: 'p90', slot: 1, name: 'P90', price: 2350, clip: 50, reserve: 100, dmg: 21, range: 0.885, pen: 0.75, cycle: 0.066, auto: true, reload: 3.4, speed: 245, deploy: 0.75, kind: 'smg', profile: 'mp5' },
  galil: { id: 'galil', slot: 1, name: 'Galil', price: 2000, clip: 35, reserve: 90, dmg: 30, range: 0.98, pen: 0.77, cycle: 0.0875, auto: true, reload: 2.45, speed: 240, deploy: 1, kind: 'rifle', team: 1, profile: 'ak47' },
  famas: { id: 'famas', slot: 1, name: 'FAMAS', price: 2250, clip: 25, reserve: 90, dmg: 30, range: 0.96, pen: 0.7, cycle: 0.0825, auto: true, reload: 3.3, speed: 240, deploy: 1, kind: 'rifle', team: 2, profile: 'm4a1', burst: { cycle: 0.55, count: 3, gap: 0.05, dmg: 34, range: 0.96, spread: 0.012 } },
  aug: { id: 'aug', slot: 1, name: 'AUG', price: 3500, clip: 30, reserve: 90, dmg: 32, range: 0.96, pen: 0.7, cycle: 0.0825, auto: true, reload: 3.3, speed: 240, deploy: 1, kind: 'rifle', team: 2, profile: 'm4a1', optic: true, scopedSpeed: 200 },
  sg552: { id: 'sg552', slot: 1, name: 'SG 552', price: 3500, clip: 30, reserve: 90, dmg: 33, range: 0.955, pen: 0.7, cycle: 0.0825, auto: true, reload: 3.0, speed: 235, deploy: 1, kind: 'rifle', team: 1, profile: 'ak47', optic: true, scopedSpeed: 200 },
  scout: { id: 'scout', slot: 1, name: 'Scout', price: 2750, clip: 10, reserve: 90, dmg: 75, range: 0.98, pen: 0.85, cycle: 1.25, auto: false, reload: 2, speed: 260, deploy: 1, kind: 'sniper', profile: 'awp', scopedSpeed: 220 },
  sg550: { id: 'sg550', slot: 1, name: 'SG 550', price: 4200, clip: 30, reserve: 90, dmg: 70, range: 0.98, pen: 0.72, cycle: 0.25, auto: false, reload: 3.35, speed: 210, deploy: 1, kind: 'sniper', team: 2, profile: 'awp', scopedSpeed: 150 },
  g3sg1: { id: 'g3sg1', slot: 1, name: 'G3SG1', price: 5000, clip: 20, reserve: 90, dmg: 80, range: 0.98, pen: 0.825, cycle: 0.25, auto: false, reload: 3.5, speed: 210, deploy: 1, kind: 'sniper', team: 1, profile: 'awp', scopedSpeed: 150 },
  m249: { id: 'm249', slot: 1, name: 'M249', price: 5750, clip: 100, reserve: 200, dmg: 32, range: 0.97, pen: 0.8, cycle: 0.08, auto: true, reload: 4.7, speed: 220, deploy: 1, kind: 'heavy', profile: 'ak47' },
  hegrenade: { id: 'hegrenade', name: 'Grenade HE', kind: 'grenade', slot: 4, limit: 1, price: 300, speed: 250, deploy: 0.5 },
  flashbang: { id: 'flashbang', name: 'Flashbang', kind: 'grenade', slot: 4, limit: 2, price: 200, speed: 250, deploy: 0.5 },
  smokegrenade: { id: 'smokegrenade', name: 'Fumigène', kind: 'grenade', slot: 4, limit: 1, price: 300, speed: 250, deploy: 0.5 },
  shield: { id: 'shield', name: 'Bouclier tactique', slot: 1, price: 2200, team: TEAM.CT, speed: 180 },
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
