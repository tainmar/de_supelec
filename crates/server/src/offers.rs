//! Somebody on the campus proposes a game to somebody else. They accept or not, and both are told where it is played: the
//! match or the mini-game is opened by the hub, as it is not in this room.
use crate::room::{Player, Room};
use serde_json::{Value, json};
use sim::constants::TICK_RATE;
use sim::sim::num;

/// ms left to answer.
pub const ANSWER: f64 = 30_000.0;
/// ms before the same person may be asked again by somebody they did not say yes to: nobody is pestered.
pub const PATIENCE: f64 = 60_000.0;
/// ms after two people agreed during which neither is asked again: each time, a room is opened for them.
pub const SETTLED: f64 = 10_000.0;
const LONGEST: usize = 12; // letters in the name of a game

pub struct Offer {
    to: u32,
    game: String,
    until: f64,
}

/// What two people have agreed on.
pub struct Agreed {
    pub from: u32,
    pub to: u32,
    pub game: String,
}

/// The name of a game: "cs", or that of a mini-game in client/games/index.js.
fn game(name: Option<&str>) -> Option<String> {
    name.filter(|n| !n.is_empty() && n.len() <= LONGEST && n.bytes().all(|b| b.is_ascii_lowercase())).map(str::to_owned)
}

fn number(v: &Value) -> Option<u32> {
    v.as_u64().and_then(|n| u32::try_from(n).ok())
}

/// What became of an offer, for whoever made it.
fn became(p: &mut Player, name: &str, what: &str) {
    p.tell(json!({ "e": "offered", "n": name, "k": what }));
}

impl Room {
    pub fn make_offer(&mut self, id: u32, to: &Value, what: Option<&str>) {
        let (Some(to), Some(game), true) = (number(to).filter(|to| *to != id), game(what), self.campus.is_some()) else { return };
        let now = self.time;
        if !self.players.contains_key(&to) {
            if let Some(p) = self.players.get_mut(&id) {
                became(p, "", "gone"); // they left while the finger was coming down
            }
            return;
        }
        let taken = self.players.values().any(|p| p.offer.as_ref().is_some_and(|o| o.to == to));
        let Some(from) = self.players.get(&id).filter(|p| p.offer.is_none()) else { return };
        // each asks the other at the same moment: the same game is a yes
        let crossed = self.players.get(&to).and_then(|p| p.offer.as_ref()).filter(|o| o.to == id).map(|o| o.game == game);
        if crossed == Some(true) {
            return self.answer_offer(id, &json!(to), true);
        }
        let just_agreed = now - from.agreed_at < SETTLED;
        let asked = from.asked.iter().any(|(who, at)| *who == to && now - at < PATIENCE);
        let name = from.name.clone();
        let Some(other) = self.players.get_mut(&to) else { return };
        let their_name = other.name.clone();
        let refused = if other.away {
            Some("away")
        } else if crossed.is_some() {
            Some("crossed")
        } else if just_agreed || now - other.agreed_at < SETTLED || other.doing.is_some() || other.offer.is_some() || taken {
            Some("busy")
        } else {
            asked.then_some("soon")
        };
        if refused.is_none() {
            other.tell(json!({ "e": "offer", "p": id, "n": name, "g": game, "until": num(now + ANSWER) }));
        }
        let Some(from) = self.players.get_mut(&id) else { return };
        if refused.is_none() {
            from.asked.retain(|(who, at)| *who != to && now - at < PATIENCE);
            from.asked.push((to, now));
            from.offer = Some(Offer { to, game, until: now + ANSWER });
        }
        became(from, &their_name, refused.unwrap_or("sent"));
    }

    /// yes: what they agreed on then waits in `agreed` for the hub, which finds them a place.
    pub fn answer_offer(&mut self, id: u32, from: &Value, yes: bool) {
        let Some(name) = self.players.get(&id).map(|p| p.name.clone()) else { return };
        let Some(other) = number(from).and_then(|from| self.players.get_mut(&from)) else { return };
        let Some(offer) = other.offer.take_if(|o| o.to == id) else { return };
        if yes {
            other.asked.retain(|(who, _)| *who != id);
            let from = other.id;
            for who in [from, id] {
                if let Some(p) = self.players.get_mut(&who) {
                    p.agreed_at = self.time;
                }
            }
            self.agreed.push(Agreed { from, to: id, game: offer.game });
        } else {
            became(other, &name, "no");
        }
    }

    /// Where the game they agreed on is played. None: no place is left for it.
    pub fn tell_where(&mut self, agreed: &Agreed, code: Option<&str>) {
        let name = |id: u32| self.players.get(&id).map(|p| p.name.clone()).unwrap_or_default();
        let names = [(agreed.from, name(agreed.to)), (agreed.to, name(agreed.from))];
        for (id, other) in names {
            let Some(p) = self.players.get_mut(&id) else { continue };
            match code {
                Some(code) => p.tell(json!({ "e": "match", "g": agreed.game, "code": code, "n": other })),
                None => became(p, &other, "full"),
            }
        }
    }

    /// They are off to something else, or gone: what they proposed and what was proposed to them no longer holds.
    pub fn drop_offers(&mut self, id: u32, why: &str) {
        let Some(p) = self.players.get_mut(&id) else { return };
        let (name, mine) = (p.name.clone(), p.offer.take());
        if mine.is_some() {
            became(p, "", "over"); // their own doing: the page only stops waiting
        }
        if let Some(other) = mine.and_then(|o| self.players.get_mut(&o.to)) {
            other.tell(json!({ "e": "unoffer", "p": id }));
        }
        for p in self.players.values_mut() {
            if p.offer.take_if(|o| o.to == id).is_some() {
                became(p, &name, why);
            }
        }
    }

    /// Those that nobody has answered.
    pub fn end_offers(&mut self) {
        if !self.tick.is_multiple_of(TICK_RATE as u64) {
            return;
        }
        let late: Vec<_> =
            self.players.values_mut().filter_map(|p| p.offer.take_if(|o| o.until <= self.time).map(|o| (p.id, o.to))).collect();
        for (from, to) in late {
            let name = self.players.get_mut(&to).map(|p| {
                p.tell(json!({ "e": "unoffer", "p": from }));
                p.name.clone()
            });
            if let (Some(name), Some(p)) = (name, self.players.get_mut(&from)) {
                became(p, &name, "late");
            }
        }
    }

    /// The mini-game they are in, or "exam", as their page says: the others see it in the list of who is there.
    pub fn now_doing(&mut self, id: u32, what: Option<&str>) {
        let doing = game(what);
        if doing.is_some() {
            self.drop_offers(id, "busy");
        }
        if let Some(p) = self.players.get_mut(&id).filter(|p| p.doing != doing) {
            p.doing = doing;
            self.roster_dirty = true;
        }
    }
}
