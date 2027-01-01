//! A day of the campus: what the hour does to its people. It lasts 22 minutes and starts at the first break, when the halls
//! are full; every room has its own, from the moment it opens. Who goes where is a matter of taste, which changes with the
//! hour; people.rs draws lots with it.
use crate::people::Job;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Hour {
    Break,
    /// the two lecture theatres where there is a class
    Class([&'static str; 2]),
    Lunch,
    Clubs,
    Evening,
    Morning,
}
use Hour::{Break, Class, Clubs, Evening, Lunch, Morning};

impl Hour {
    /// In milliseconds.
    pub fn lasts(self) -> f64 {
        DAY.iter().find(|(h, _)| *h == self).map_or(0.0, |(_, m)| m * MINUTE)
    }

    /// As in data/lines.json.
    pub fn name(self) -> &'static str {
        match self {
            Break => "break",
            Class(_) => "class",
            Lunch => "lunch",
            Clubs => "clubs",
            Evening => "evening",
            Morning => "morning",
        }
    }
}

const MINUTE: f64 = 60_000.0;
/// Hour, and how many minutes it lasts.
pub const DAY: [(Hour, f64); 8] = [
    (Break, 2.0),
    (Class(["Amphi Boucherot", "Amphi Ferrié"]), 3.0),
    (Lunch, 4.0),
    (Class(["Amphi Blondel", "Amphi Mesny"]), 3.0),
    (Clubs, 3.0),
    (Evening, 4.0), // two minutes to walk home
    (Morning, 1.5),
    (Class(["Amphi Ferrié", "Amphi Mesny"]), 1.5),
];

/// What time it is in a room, from the milliseconds since it opened: the hour, and when it ends.
pub fn hour(time: f64) -> (Hour, f64) {
    let whole: f64 = DAY.iter().map(|(_, m)| m * MINUTE).sum();
    let mut end = (time / whole).floor() * whole;
    for (hour, minutes) in DAY {
        end += minutes * MINUTE;
        if time < end {
            return (hour, end);
        }
    }
    (DAY[0].0, end + DAY[0].1 * MINUTE)
}

/// How much they like to be there at that hour. Nobody goes where it is 0.
pub fn taste(job: Job, place: &str, hour: Hour) -> f64 {
    match job {
        Job::Student => student(place, hour),
        Job::Teacher => teacher(place, hour),
        Job::Cook => f64::from(place == "Self du RU"),
        Job::Manager | Job::Regular => 0.0, // they stay at their post
    }
}

/// The same in Rennes, which has other places and one lecture theatre.
pub fn taste_rennes(job: Job, place: &str, hour: Hour) -> f64 {
    let class = matches!(hour, Class(_));
    match (job, place) {
        (Job::Student, "Amphi") => f64::from(class) * 16.0,
        (Job::Student, "Salle 218" | "Salle 221") => f64::from(class) * 6.0,
        (Job::Student, "Restaurant") => f64::from(hour == Lunch) * 24.0,
        (Job::Student, "Cafétéria") => {
            if matches!(hour, Break | Lunch | Morning) {
                11.0
            } else {
                3.0
            }
        }
        (Job::Student, "Foyer des élèves") => {
            if matches!(hour, Clubs | Evening) {
                9.0
            } else {
                3.0
            }
        }
        (Job::Student, "Gymnase") => f64::from(hour == Clubs) * 9.0,
        (Job::Student, "Hall") => {
            if hour == Break {
                8.0
            } else {
                2.0
            }
        }
        (Job::Student, "Parvis") => {
            if matches!(hour, Break | Morning | Evening) {
                6.0
            } else {
                2.5
            }
        }
        (Job::Student, "Jardin") => {
            if matches!(hour, Break | Lunch | Evening) {
                5.0
            } else {
                1.5
            }
        }
        (Job::Student, "Bibliothèque") => 2.5,
        (Job::Student, "Salles de cours") => 0.5,
        (Job::Teacher, "Amphi" | "Salle 218" | "Salle 221") => f64::from(class) * 4.0,
        (Job::Teacher, "Restaurant") => f64::from(hour == Lunch) * 6.0,
        (Job::Teacher, "Cafétéria" | "Hall" | "Bibliothèque" | "Parvis") => 1.5,
        _ => 0.0,
    }
}

/// Whether there is a class in that place at that hour, which one comes to sit through.
pub fn in_class(place: &str, hour: Hour) -> bool {
    matches!(hour, Class(_)) && (place.starts_with("Amphi") || matches!(place, "Salles de TD" | "Salle 218" | "Salle 221"))
}

fn student(place: &str, hour: Hour) -> f64 {
    // whatever the hour, a few of them are anywhere
    let always = match place {
        "Self du RU" => 0.0, // one queues for it: see the lunch of people.rs
        "Cafétéria" => 3.0,
        "Entrée sud" | "Parvis" => 2.0,
        "Bibliothèque" => 1.5,
        "Hall bleu" | "Grand hall" | "Couloir des assos" | "BDE" => 1.0,
        "Résidence D" | "CESAL" | "Hall nord" | "La fosse" => 0.1,
        "La poly" | "La coopé" | "Le stu" | "La radio" | "Toilettes" => 0.05, // far away, and asleep until the evening
        p if p.starts_with("Amphi") => 0.0,
        _ => 0.3,
    };
    let now = match hour {
        Break => match place {
            "Cafétéria" => 12.0,
            "Hall bleu" => 11.0,
            "Grand hall" => 6.0,
            "Cour intérieure" | "Parvis" | "Entrée sud" => 5.0,
            "Couloir des assos" => 4.0,
            "La fosse" => 8.0, // practical work begins before the lectures, and it is a long walk away
            _ => 0.0,
        },
        Class(theatres) => match place {
            p if theatres.contains(&p) => 24.0,
            "Salles de TD" => 9.0,
            "La fosse" => 16.0,
            "Bibliothèque" => 5.0,
            "Cafétéria" => 1.0, // there is always somebody who does not go
            _ => 0.0,
        },
        Lunch => match place {
            "Restaurant U" => 34.0,
            "Cafétéria" => 9.0,
            "Stand pizza" | "Cour intérieure" => 3.0,
            "La fosse" => 4.0,
            _ => 0.0,
        },
        Clubs => match place {
            "Gymnase" => 11.0,
            "Couloir des assos" => 12.0,
            "BDE" => 7.0,
            "Salle de muscu" => 5.0,
            "J2S" | "BDA" | "BDS" | "Court-Circuit" | "Terrain de basket" => 4.0,
            "Court de tennis" | "Galerie du gymnase" | "Forum" => 3.0,
            "Le stu" | "La radio" => 2.0,
            _ => 0.0,
        },
        Evening => match place {
            "BDE" | "Couloir des assos" => 9.0,
            "Résidence A" | "Résidence B" | "Résidence C" => 22.0,
            "Résidence I" => 9.0,
            "La coopé" => 44.0,
            "La poly" => 32.0,
            "Cafétéria" => 4.0,
            "Parvis" | "Gymnase" => 3.0,
            _ => 0.0,
        },
        Morning => match place {
            "Parvis" | "Entrée sud" => 9.0,
            "Cafétéria" => 12.0,
            "Parvis nord" | "Entrée nord" | "Grand hall" | "Hall bleu" => 5.0,
            "La fosse" => 8.0,
            _ => 0.0,
        },
    };
    always + now
}

fn teacher(place: &str, hour: Hour) -> f64 {
    let always = match place {
        "Cafétéria" | "Grand hall" | "Hall bleu" => 2.0,
        "Bibliothèque" | "Entrée sud" | "Parvis nord" | "Entrée nord" => 1.0,
        _ => 0.0,
    };
    always
        + match hour {
            Class(theatres) => match place {
                p if theatres.contains(&p) => 5.0,
                "Salles de TD" => 6.0,
                "La fosse" => 6.0,
                _ => 0.0,
            },
            Lunch => f64::from(place == "Restaurant U") * 10.0,
            Break | Morning => match place {
                "Cafétéria" => 5.0,
                "La fosse" => 4.0,
                _ => 0.0,
            },
            Clubs | Evening => f64::from(place == "Parvis nord") * 3.0,
        }
}
