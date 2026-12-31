//! Short errands around Gif. The first reply picks a route. What one hears at the next stop helps at the third.
use crate::people::PATHS;
use serde::Deserialize;
use serde_json::{Value, json};
use sim::campus::place_at;
use sim::math::V3;
use std::collections::BTreeMap;
use std::sync::LazyLock;

#[derive(Deserialize)]
struct Scene {
    place: String,
    who: String,
    line: String,
}

impl Scene {
    // The middle of a place on the plan can be inside furniture. Go where the people can walk.
    fn target(&self) -> V3 {
        let place = PATHS.places.iter().find(|p| p.name == self.place).expect("errand stop on the campus");
        let [x, y, z, _] = place.spots[0][0];
        [x, y, z]
    }

    fn near(&self, [x, y, feet]: V3) -> bool {
        let [tx, ty, floor] = self.target();
        (feet - floor).abs() <= 64.0 && (x - tx).hypot(y - ty) <= 200.0 && place_at(x, y, feet) == Some(&self.place)
    }
}

#[derive(Deserialize)]
struct Path {
    take: String,
    clue: Scene,
    ask: Scene,
    choices: [String; 2],
    right: usize,
    retry: String,
    end: Scene,
    badge: String,
}

#[derive(Deserialize)]
struct Errand {
    id: String,
    title: String,
    offer: Scene,
    paths: [Path; 2],
}

static ERRANDS: LazyLock<Vec<Errand>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../../data/quests.json")).expect("data/quests.json"));

#[derive(Clone, Copy, Default)]
enum Stop {
    #[default]
    Offer,
    Clue(&'static Path),
    Question(&'static Path),
    Return(&'static Path),
    Done(&'static Path),
}

impl Stop {
    fn scene(self, errand: &'static Errand) -> (u64, &'static Scene) {
        match self {
            Self::Offer => (0, &errand.offer),
            Self::Clue(path) => (1, &path.clue),
            Self::Question(path) => (2, &path.ask),
            Self::Return(path) => (3, &path.end),
            Self::Done(path) => (4, &path.end),
        }
    }
}

/// One book per visitor. Leaving a conversation for another keeps the promise made at the first stop.
#[derive(Default)]
pub struct Errands(BTreeMap<&'static str, Stop>);

pub struct Reply {
    pub page: Value,
    /// Once, for the other players to see. Asking for a finished story again only gives the page.
    pub earned: Option<&'static str>,
}

impl Errands {
    pub fn menu(&self) -> Vec<Value> {
        ERRANDS
            .iter()
            .map(|q| {
                let stop = self.0.get(q.id.as_str()).copied().unwrap_or_default();
                let (n, scene) = stop.scene(q);
                let mut item = json!({ "q": q.id, "title": q.title, "n": n, "place": scene.place, "at": scene.target() });
                if let Stop::Done(path) = stop {
                    item["badge"] = json!(path.badge);
                }
                item
            })
            .collect()
    }

    /// Feet come from the simulation. A tap names the stop it answers, so a second tap cannot answer the next one.
    pub fn talk(&mut self, feet: V3, msg: &Value) -> Option<Reply> {
        let id = msg["q"].as_str()?;
        let q = ERRANDS.iter().find(|q| q.id == id)?;
        let stop = self.0.entry(&q.id).or_default();
        let (n, scene) = stop.scene(q);
        let mut earned = None;
        let mut hint = None;
        if msg["n"].as_u64() == Some(n)
            && scene.near(feet)
            && let Some(pick) = msg["pick"].as_u64()
        {
            *stop = match (*stop, pick) {
                (Stop::Offer, 0 | 1) => Stop::Clue(&q.paths[pick as usize]),
                (Stop::Clue(path), 0) => Stop::Question(path),
                (Stop::Question(path), 0 | 1) if pick as usize == path.right => Stop::Return(path),
                (Stop::Question(path), 0 | 1) => {
                    hint = Some(&path.retry);
                    *stop
                }
                (Stop::Return(path), 0) => {
                    earned = Some(path.badge.as_str());
                    Stop::Done(path)
                }
                _ => *stop,
            };
        }
        let (n, scene) = stop.scene(q);
        let mut page = json!({ "q": id, "n": n, "place": scene.place, "at": scene.target() });
        if let Stop::Done(path) = stop {
            page["badge"] = json!(path.badge);
        } else if scene.near(feet) {
            page["who"] = json!(scene.who);
            page["line"] = json!(scene.line);
            page["choices"] = match stop {
                Stop::Offer => json!([q.paths[0].take, q.paths[1].take]),
                Stop::Clue(_) => json!(["J’y vais."]),
                Stop::Question(path) => json!(path.choices),
                Stop::Return(_) => json!(["Récupérer mon badge"]),
                Stop::Done(_) => unreachable!(),
            };
            if let Some(text) = hint {
                page["hint"] = json!(text);
            }
        }
        Some(Reply { page, earned })
    }
}
