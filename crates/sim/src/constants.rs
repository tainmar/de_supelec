//! Shared game constants. Units are Quake/GoldSrc units, angles in degrees. The same values as `shared/constants.js`.

pub const TICK_RATE: f64 = 64.0;
pub const TICK_DT: f64 = 1.0 / TICK_RATE; // exactly representable (power of two)
pub const TICK_MS: f64 = 1000.0 / TICK_RATE;
pub const SNAPSHOT_EVERY: u64 = 2; // 32 snapshots per second
pub const MAX_UNLAG_MS: f64 = 400.0;

pub mod btn {
    pub const ATTACK: i32 = 1;
    pub const ATTACK2: i32 = 2;
    pub const JUMP: i32 = 4;
    pub const DUCK: i32 = 8;
    pub const USE: i32 = 16;
    pub const RELOAD: i32 = 32;
    pub const WALK: i32 = 64;
    pub const FORWARD: i32 = 128;
    pub const BACK: i32 = 256;
    pub const LEFT: i32 = 512;
    pub const RIGHT: i32 = 1024;
    pub const DROP: i32 = 2048;
    pub const SPRINT: i32 = 4096; // on the campus only
}

pub mod mv {
    pub const GRAVITY: f64 = 800.0;
    pub const STOPSPEED: f64 = 75.0;
    pub const ACCELERATE: f64 = 5.0;
    pub const AIRACCELERATE: f64 = 10.0;
    pub const FRICTION: f64 = 4.0;
    pub const EDGEFRICTION: f64 = 2.0;
    pub const STEPSIZE: f64 = 18.0;
    pub const MAXVELOCITY: f64 = 2000.0;
    pub const FORWARDSPEED: f64 = 400.0;
    pub const MAXSPEED: f64 = 320.0;
    pub const JUMP_SPEED: f64 = 268.328_157_299_974_75; // sqrt(2 * 800 * 45)
    pub const CLIMB_SPEED: f64 = 200.0;
    pub const DUCK_TIME: f64 = 0.4;
    pub const WALK_FACTOR: f64 = 0.52;
    pub const DUCK_FACTOR: f64 = 0.333;
}

// Player boxes, centred on the origin. usehull 0: standing, 1: ducked.
pub const PLAYER_MINS: [[f64; 3]; 2] = [[-16.0, -16.0, -36.0], [-16.0, -16.0, -18.0]];
pub const PLAYER_MAXS: [[f64; 3]; 2] = [[16.0, 16.0, 36.0], [16.0, 16.0, 18.0]];
pub const VIEW_STAND: f64 = 28.0;
pub const VIEW_DUCK: f64 = 12.0;

pub type Team = usize;
pub const SPEC: Team = 0;
pub const T: Team = 1;
pub const CT: Team = 2;

pub const CLOSE_IDLE: u16 = 4001; // WebSocket close code of a player removed for doing nothing
pub const CLOSE_AGAIN: u16 = 4002; // of a connection that another one replaces: the player is not leaving

pub mod rules {
    pub const MAX_PLAYERS: usize = 12;
    pub const MAX_PER_TEAM: usize = 6;
    pub const AWAY_AFTER: f64 = 60.0; // s without touching anything: shown as away to the others
    pub const IDLE_KICK: f64 = 300.0; // out of the campus or of the game
    pub const IDLE_WARNING: f64 = 30.0; // s before that
    pub const COME_BACK: f64 = 60.0; // s during which a player whose connection broke keeps their place
    pub const START_MONEY: i32 = 800;
    pub const MAX_MONEY: i32 = 16000;
    pub const WARMUP_MONEY: i32 = 16000;
    pub const FREEZE_TIME: f64 = 5.0;
    pub const ROUND_TIME: f64 = 115.0;
    pub const BUY_TIME: f64 = 45.0;
    pub const ROUND_END_TIME: f64 = 5.0;
    pub const BOMB_TIMER: f64 = 40.0;
    pub const PLANT_TIME: f64 = 3.0;
    pub const DEFUSE_TIME: f64 = 10.0;
    pub const DEFUSE_TIME_KIT: f64 = 5.0;
    pub const WIN_ROUNDS: u32 = 16;
    pub const SHORT_MATCH: u32 = 5; // the same, for a match chosen short
    pub const KILL_REWARD: i32 = 300;
    pub const WIN_ELIM: i32 = 3250;
    pub const WIN_BOMB: i32 = 3500;
    pub const WIN_TIME: i32 = 3250;
    pub const LOSS_BASE: i32 = 1400;
    pub const LOSS_STEP: i32 = 500;
    pub const LOSS_MAX: i32 = 3400;
    pub const PLANT_BONUS: i32 = 800;
    pub const BUY_ZONE_RADIUS: f64 = 320.0;
    pub const DEFUSE_RANGE: f64 = 72.0;
    pub const BOMB_RADIUS: f64 = 1000.0;
    pub const BOMB_DAMAGE: f64 = 500.0;
    pub const WARMUP_RESPAWN: f64 = 2.0;
}

pub const THROW_WINDUP: f64 = 0.5;
pub const THROW_RECOVERY: f64 = 0.5;
pub const SHIELD_TIME: f64 = 0.4;
pub mod shield {
    // Dimensions in world units. Height is measured from the player's feet.
    pub const FORWARD: f64 = 17.0;
    pub const HALF_WIDTH: f64 = 17.5;
    pub const HALF_HEIGHT: f64 = 27.0;
    pub const STANDING: f64 = 46.0;
    pub const CROUCHED: f64 = 26.0;
}
pub mod equipment_flags {
    pub const CARRY: u32 = 1024;
    pub const GUARD: u32 = 2048;
    pub const PIN: u32 = 4096;
    pub const THROW: u32 = 8192;
}
pub const SMOKE_LIFE: f64 = 21.0;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Other,
    Pistol,
    Smg,
    Rifle,
    Sniper,
    Shotgun,
    Heavy,
    Grenade,
}

#[derive(Clone, Copy, Debug)]
pub struct Burst {
    pub cycle: f64,
    pub count: i32,
    pub gap: f64,
    pub dmg: f64,
    pub range: f64,
    pub spread: f64,
}

#[derive(Clone, Copy, Debug)]
pub struct Silencer {
    pub dmg: f64,
    pub range: f64,
    pub time: f64,
}

/// Position in `WEAPONS`, which is also what snapshots carry: only ever append.
pub type WeaponId = usize;

/// Values follow Counter-Strike 1.6 closely where practical. `clip` is 0 for what is not a gun, `team` 0 when both can
/// buy it, `profile` the shared recoil curve.
#[derive(Clone, Copy, Debug)]
pub struct Weapon {
    pub id: &'static str,
    pub slot: usize,
    pub price: i32,
    pub clip: i32,
    pub reserve: i32,
    pub dmg: f64,
    pub range: f64,
    pub pen: f64,
    pub cycle: f64,
    pub auto: bool,
    pub reload: f64,
    pub speed: f64,
    pub scoped_speed: f64,
    pub deploy: f64,
    pub kind: Kind,
    pub team: Team,
    pub profile: &'static str,
    pub pellets: usize,
    pub limit: i32,
    pub optic: bool,
    pub suppressed: bool,
    pub burst: Option<Burst>,
    pub silencer: Option<Silencer>,
}

const NONE: Weapon = Weapon {
    id: "",
    slot: 0,
    price: 0,
    clip: 0,
    reserve: 0,
    dmg: 0.0,
    range: 0.0,
    pen: 0.0,
    cycle: 0.0,
    auto: false,
    reload: 0.0,
    speed: 0.0,
    scoped_speed: 0.0,
    deploy: 0.75,
    kind: Kind::Other,
    team: 0,
    profile: "",
    pellets: 0,
    limit: 0,
    optic: false,
    suppressed: false,
    burst: None,
    silencer: None,
};

pub const KNIFE: WeaponId = 0;
pub const GLOCK: WeaponId = 1;
pub const USP: WeaponId = 2;
pub const DEAGLE: WeaponId = 3;
pub const MP5: WeaponId = 4;
pub const AK47: WeaponId = 5;
pub const M4A1: WeaponId = 6;
pub const AWP: WeaponId = 7;
pub const C4: WeaponId = 8;
pub const P228: WeaponId = 9;
pub const FIVESEVEN: WeaponId = 10;
pub const ELITE: WeaponId = 11;
pub const M3: WeaponId = 12;
pub const XM1014: WeaponId = 13;
pub const MAC10: WeaponId = 14;
pub const TMP: WeaponId = 15;
pub const UMP45: WeaponId = 16;
pub const P90: WeaponId = 17;
pub const GALIL: WeaponId = 18;
pub const FAMAS: WeaponId = 19;
pub const AUG: WeaponId = 20;
pub const SG552: WeaponId = 21;
pub const SCOUT: WeaponId = 22;
pub const SG550: WeaponId = 23;
pub const G3SG1: WeaponId = 24;
pub const M249: WeaponId = 25;
pub const HEGRENADE: WeaponId = 26;
pub const FLASHBANG: WeaponId = 27;
pub const SMOKEGRENADE: WeaponId = 28;
pub const SHIELD: WeaponId = 29;

pub static WEAPONS: [Weapon; 30] = [
    Weapon { id: "knife", slot: 3, price: 0, speed: 250.0, deploy: 0.75, ..NONE },
    Weapon {
        id: "glock",
        slot: 2,
        price: 400,
        speed: 250.0,
        deploy: 0.75,
        kind: Kind::Pistol,
        clip: 20,
        reserve: 120,
        dmg: 25.0,
        range: 0.75,
        pen: 0.525,
        cycle: 0.2,
        reload: 2.2,
        team: 1,
        profile: "glock",
        burst: Some(Burst { cycle: 0.5, count: 3, gap: 0.1, dmg: 18.0, range: 0.9, spread: 0.05 }),
        ..NONE
    },
    Weapon {
        id: "usp",
        slot: 2,
        price: 500,
        speed: 250.0,
        deploy: 0.75,
        kind: Kind::Pistol,
        clip: 12,
        reserve: 100,
        dmg: 34.0,
        range: 0.79,
        pen: 0.5,
        cycle: 0.225,
        reload: 2.7,
        team: 2,
        profile: "usp",
        silencer: Some(Silencer { dmg: 30.0, range: 0.79, time: 3.0 }),
        ..NONE
    },
    Weapon {
        id: "deagle",
        slot: 2,
        price: 650,
        speed: 250.0,
        deploy: 0.75,
        kind: Kind::Pistol,
        clip: 7,
        reserve: 35,
        dmg: 54.0,
        range: 0.81,
        pen: 0.75,
        cycle: 0.225,
        reload: 2.2,
        profile: "deagle",
        ..NONE
    },
    Weapon {
        id: "mp5",
        slot: 1,
        price: 1500,
        speed: 250.0,
        deploy: 0.75,
        kind: Kind::Smg,
        clip: 30,
        reserve: 120,
        dmg: 26.0,
        range: 0.84,
        pen: 0.5,
        cycle: 0.075,
        reload: 2.63,
        auto: true,
        profile: "mp5",
        ..NONE
    },
    Weapon {
        id: "ak47",
        slot: 1,
        price: 2500,
        speed: 221.0,
        deploy: 1.0,
        kind: Kind::Rifle,
        clip: 30,
        reserve: 90,
        dmg: 36.0,
        range: 0.98,
        pen: 0.775,
        cycle: 0.0955,
        reload: 2.45,
        auto: true,
        team: 1,
        profile: "ak47",
        ..NONE
    },
    Weapon {
        id: "m4a1",
        slot: 1,
        price: 3100,
        speed: 230.0,
        deploy: 1.0,
        kind: Kind::Rifle,
        clip: 30,
        reserve: 90,
        dmg: 32.0,
        range: 0.97,
        pen: 0.7,
        cycle: 0.0875,
        reload: 3.05,
        auto: true,
        team: 2,
        profile: "m4a1",
        silencer: Some(Silencer { dmg: 33.0, range: 0.95, time: 2.0 }),
        ..NONE
    },
    Weapon {
        id: "awp",
        slot: 1,
        price: 4750,
        speed: 210.0,
        deploy: 1.25,
        kind: Kind::Sniper,
        clip: 10,
        reserve: 30,
        dmg: 115.0,
        range: 0.99,
        pen: 0.975,
        cycle: 1.45,
        reload: 2.5,
        scoped_speed: 150.0,
        profile: "awp",
        ..NONE
    },
    Weapon { id: "c4", slot: 5, price: 0, speed: 250.0, deploy: 0.75, ..NONE },
    Weapon {
        id: "p228",
        slot: 2,
        price: 600,
        speed: 250.0,
        deploy: 0.75,
        kind: Kind::Pistol,
        clip: 13,
        reserve: 52,
        dmg: 32.0,
        range: 0.8,
        pen: 0.8,
        cycle: 0.2,
        reload: 2.7,
        profile: "usp",
        ..NONE
    },
    Weapon {
        id: "fiveseven",
        slot: 2,
        price: 750,
        speed: 250.0,
        deploy: 0.75,
        kind: Kind::Pistol,
        clip: 20,
        reserve: 100,
        dmg: 20.0,
        range: 0.885,
        pen: 0.75,
        cycle: 0.15,
        reload: 2.7,
        team: 2,
        profile: "glock",
        ..NONE
    },
    Weapon {
        id: "elite",
        slot: 2,
        price: 800,
        speed: 250.0,
        deploy: 0.75,
        kind: Kind::Pistol,
        clip: 30,
        reserve: 120,
        dmg: 36.0,
        range: 0.75,
        pen: 0.52,
        cycle: 0.13,
        reload: 4.5,
        team: 1,
        profile: "glock",
        ..NONE
    },
    Weapon {
        id: "m3",
        slot: 1,
        price: 1700,
        speed: 230.0,
        deploy: 1.0,
        kind: Kind::Shotgun,
        clip: 8,
        reserve: 32,
        dmg: 20.0,
        range: 0.56,
        pen: 0.5,
        cycle: 0.875,
        reload: 3.8,
        pellets: 9,
        profile: "shotgun",
        ..NONE
    },
    Weapon {
        id: "xm1014",
        slot: 1,
        price: 3000,
        speed: 240.0,
        deploy: 1.0,
        kind: Kind::Shotgun,
        clip: 7,
        reserve: 32,
        dmg: 20.0,
        range: 0.61,
        pen: 0.5,
        cycle: 0.25,
        reload: 3.4,
        auto: true,
        pellets: 6,
        profile: "shotgun",
        ..NONE
    },
    Weapon {
        id: "mac10",
        slot: 1,
        price: 1400,
        speed: 250.0,
        deploy: 0.75,
        kind: Kind::Smg,
        clip: 30,
        reserve: 100,
        dmg: 29.0,
        range: 0.82,
        pen: 0.5,
        cycle: 0.07,
        reload: 3.15,
        auto: true,
        team: 1,
        profile: "mp5",
        ..NONE
    },
    Weapon {
        id: "tmp",
        slot: 1,
        price: 1250,
        speed: 250.0,
        deploy: 0.75,
        kind: Kind::Smg,
        clip: 30,
        reserve: 120,
        dmg: 20.0,
        range: 0.85,
        pen: 0.5,
        cycle: 0.07,
        reload: 2.12,
        auto: true,
        suppressed: true,
        team: 2,
        profile: "mp5",
        ..NONE
    },
    Weapon {
        id: "ump45",
        slot: 1,
        price: 1700,
        speed: 250.0,
        deploy: 0.75,
        kind: Kind::Smg,
        clip: 25,
        reserve: 100,
        dmg: 30.0,
        range: 0.82,
        pen: 0.5,
        cycle: 0.1,
        reload: 3.5,
        auto: true,
        profile: "mp5",
        ..NONE
    },
    Weapon {
        id: "p90",
        slot: 1,
        price: 2350,
        speed: 245.0,
        deploy: 0.75,
        kind: Kind::Smg,
        clip: 50,
        reserve: 100,
        dmg: 21.0,
        range: 0.885,
        pen: 0.75,
        cycle: 0.066,
        reload: 3.4,
        auto: true,
        profile: "mp5",
        ..NONE
    },
    Weapon {
        id: "galil",
        slot: 1,
        price: 2000,
        speed: 240.0,
        deploy: 1.0,
        kind: Kind::Rifle,
        clip: 35,
        reserve: 90,
        dmg: 30.0,
        range: 0.98,
        pen: 0.77,
        cycle: 0.0875,
        reload: 2.45,
        auto: true,
        team: 1,
        profile: "ak47",
        ..NONE
    },
    Weapon {
        id: "famas",
        slot: 1,
        price: 2250,
        speed: 240.0,
        deploy: 1.0,
        kind: Kind::Rifle,
        clip: 25,
        reserve: 90,
        dmg: 30.0,
        range: 0.96,
        pen: 0.7,
        cycle: 0.0825,
        reload: 3.3,
        auto: true,
        team: 2,
        profile: "m4a1",
        burst: Some(Burst { cycle: 0.55, count: 3, gap: 0.05, dmg: 34.0, range: 0.96, spread: 0.012 }),
        ..NONE
    },
    Weapon {
        id: "aug",
        slot: 1,
        price: 3500,
        speed: 240.0,
        deploy: 1.0,
        kind: Kind::Rifle,
        clip: 30,
        reserve: 90,
        dmg: 32.0,
        range: 0.96,
        pen: 0.7,
        cycle: 0.0825,
        reload: 3.3,
        scoped_speed: 200.0,
        auto: true,
        optic: true,
        team: 2,
        profile: "m4a1",
        ..NONE
    },
    Weapon {
        id: "sg552",
        slot: 1,
        price: 3500,
        speed: 235.0,
        deploy: 1.0,
        kind: Kind::Rifle,
        clip: 30,
        reserve: 90,
        dmg: 33.0,
        range: 0.955,
        pen: 0.7,
        cycle: 0.0825,
        reload: 3.0,
        scoped_speed: 200.0,
        auto: true,
        optic: true,
        team: 1,
        profile: "ak47",
        ..NONE
    },
    Weapon {
        id: "scout",
        slot: 1,
        price: 2750,
        speed: 260.0,
        deploy: 1.0,
        kind: Kind::Sniper,
        clip: 10,
        reserve: 90,
        dmg: 75.0,
        range: 0.98,
        pen: 0.85,
        cycle: 1.25,
        reload: 2.0,
        scoped_speed: 220.0,
        profile: "awp",
        ..NONE
    },
    Weapon {
        id: "sg550",
        slot: 1,
        price: 4200,
        speed: 210.0,
        deploy: 1.0,
        kind: Kind::Sniper,
        clip: 30,
        reserve: 90,
        dmg: 70.0,
        range: 0.98,
        pen: 0.72,
        cycle: 0.25,
        reload: 3.35,
        scoped_speed: 150.0,
        team: 2,
        profile: "awp",
        ..NONE
    },
    Weapon {
        id: "g3sg1",
        slot: 1,
        price: 5000,
        speed: 210.0,
        deploy: 1.0,
        kind: Kind::Sniper,
        clip: 20,
        reserve: 90,
        dmg: 80.0,
        range: 0.98,
        pen: 0.825,
        cycle: 0.25,
        reload: 3.5,
        scoped_speed: 150.0,
        team: 1,
        profile: "awp",
        ..NONE
    },
    Weapon {
        id: "m249",
        slot: 1,
        price: 5750,
        speed: 220.0,
        deploy: 1.0,
        kind: Kind::Heavy,
        clip: 100,
        reserve: 200,
        dmg: 32.0,
        range: 0.97,
        pen: 0.8,
        cycle: 0.08,
        reload: 4.7,
        auto: true,
        profile: "ak47",
        ..NONE
    },
    Weapon { id: "hegrenade", slot: 4, price: 300, speed: 250.0, deploy: 0.5, kind: Kind::Grenade, limit: 1, ..NONE },
    Weapon { id: "flashbang", slot: 4, price: 200, speed: 250.0, deploy: 0.5, kind: Kind::Grenade, limit: 2, ..NONE },
    Weapon { id: "smokegrenade", slot: 4, price: 300, speed: 250.0, deploy: 0.5, kind: Kind::Grenade, limit: 1, ..NONE },
    Weapon { id: "shield", slot: 1, price: 2200, speed: 180.0, team: 2, ..NONE },
];

/// The three kinds that slot 4 cycles through.
pub const GRENADES: [WeaponId; 3] = [HEGRENADE, FLASHBANG, SMOKEGRENADE];

pub fn weapon_id(name: &str) -> Option<WeaponId> {
    WEAPONS.iter().position(|w| w.id == name)
}

pub const VEST_PRICE: i32 = 650;
pub const DEFUSER_PRICE: i32 = 200;
/// With an intact vest, only the helmet is paid for.
pub fn vesthelm_price(armor: i32) -> i32 {
    if armor >= 100 { 350 } else { 1000 }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum HitGroup {
    Generic,
    Head,
    Chest,
    Stomach,
    Legs,
}
impl HitGroup {
    pub fn multiplier(self) -> f64 {
        [1.0, 4.0, 1.0, 1.25, 0.75][self as usize]
    }
}

pub const ZOOM_LEVELS: i32 = 3;
