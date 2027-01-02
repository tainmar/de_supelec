//! Who lives in a place comes from its files: those of this site, and those of a house made by hand, as in a fork that has nothing
//! of the school. A mistake in them stops the server at once, and says what it is.
use serde_json::{Value, json};
use server::people::{Job, People};
use server::random;
use server::town::{Town, town};
use sim::site::{SITE, data, text};
use std::panic::{AssertUnwindSafe, catch_unwind};

type Change = (&'static str, fn(&mut Value));

/// Three rooms in a row, four people who have three meals a day, a grandmother in her armchair, and a grandfather with whom one can have a conversation.
fn house(changes: &[Change]) -> Result<&'static Town, String> {
    let way = |to: f64| json!([[0, 0, 0, 30], [to, 0, 0, 30]]);
    let room =
        |name: &str, x: f64| json!({ "name": name, "spots": [[[x, 0, 0, 30], [x, 60, 0, 30]], [[x, 0, 0, 30], [x, -60, 0, 30]]] });
    let said = |line: &str| json!([[line]]);
    let mut files = json!({
        "place": {
            "id": "maison",
            "maps": [{ "id": "maison", "file": "maison", "stroll": true }],
            "places": [["Cuisine", -90, -90, 90, 90, 0, 90], ["Chambre verte", 210, -90, 390, 90, 0, 90], ["Chambre bleue", 510, -90, 690, 90, 0, 90]],
        },
        "maison/people.json": {
            "people": 4,
            "years": ["cousin"],
            "lines": ["maison/lines.json", "maison/more.json"],
            "characters": "maison/characters.json",
            "questions": "maison/questions.json",
            "scenes": "maison/scenes.json",
            "day": [{ "name": "meal", "minutes": 2 }, { "name": "nap", "minutes": 2, "home": true }],
            "tastes": { "student": { "meal": { "Cuisine": 1 }, "nap": { "Chambre*": 1, "Chambre bleue": 0 } } },
            "habits": { "Chambre*": { "sits": 0.2, "stays": [10, 20] }, "Chambre verte": { "sits": 0.9 } },
        },
        "maison/lines.json": {
            "student": said("On mange quand ?"), "chatter": said("T’as vu la mer ?"), "again": ["Encore toi !"], "bump": ["Aïe !"],
            "characters": { "Mamie": said("Mets un gilet.") },
        },
        "maison/more.json": { "student": said("Qui a fini le beurre ?"), "flee": ["Ah !"] },
        "maison/characters.json": [
            { "name": "Mamie", "role": "La maison est à elle", "model": "arctic", "place": "Cuisine", "at": [40, 40, 0, 90] },
            { "name": "Papi", "role": "Il a toujours froid", "model": "arctic", "place": "Cuisine", "at": [-40, 40, 0, 90] },
        ],
        "maison/questions.json": {
            "questions": [{ "ask": "Tu fais la vaisselle ?", "answers": [{ "say": "Oui", "then": ["Merci."] }, { "say": "Non", "then": ["Ah."] }] }],
            "silence": ["Bon."],
            "deeds": { "foot": [["Bravo !"]] },
        },
        "maison/scenes.json": {
            "stories": [{ "title": "Le gilet", "steps": [{ "if": "gilet", "say": "Le trouver" }, { "if": "chaud", "say": "Il gratte", "done": true }] }],
            "people": { "Papi": {
                "starts": [{ "if": "gilet", "at": "trouve" }, { "at": "froid" }],
                "steps": {
                    "froid": { "say": ["Tu as froid ?"], "answers": [{ "say": "Oui", "to": "gilet" }, { "say": "Non", "to": ["gilet", "trouve"] }] },
                    "gilet": { "say": ["Prends un gilet."], "keep": "gilet" },
                    "trouve": { "say": ["Alors ?"], "then": "bien" },
                    "bien": { "say": ["Il te va bien."], "keep": ["chaud"] },
                },
            } },
        },
        "maps/maison.paths.json": {
            "places": [room("Cuisine", 0.0), room("Chambre verte", 300.0), room("Chambre bleue", 600.0)],
            "routes": { "0-1": way(300.0), "0-2": way(600.0), "1-2": [[300, 0, 0, 30], [600, 0, 0, 30]] },
        },
    });
    for (file, change) in changes {
        change(&mut files[file]);
    }
    let files: &'static Value = Box::leak(Box::new(files));
    let read = |name: &str| files.get(name).filter(|f| !f.is_null()).map(|f| &*f.to_string().leak());
    let town = catch_unwind(AssertUnwindSafe(|| Town::read(&files["place"], &read)));
    town.map(|t| &*Box::leak(Box::new(t))).map_err(|e| e.downcast_ref::<String>().cloned().unwrap_or_default())
}

#[test]
fn every_place_of_this_site_has_its_people_or_nobody() {
    for place in SITE.iter() {
        let id = text(&place["id"]);
        let (town, has) = (town(id), data(&format!("{id}/people.json")).is_some());
        assert_eq!(town.people > 0, has, "{id}");
        assert_eq!(People::new(town, &[], random::seeded(1)).all.is_empty(), !has, "{id}");
    }
    assert_eq!(town("nowhere").people, 0);
}

#[test]
fn a_house_of_its_own_lives_its_day() {
    let town = house(&[]).unwrap();
    let mut people = People::new(town, &[], random::seeded(1));
    assert_eq!(people.all.iter().filter(|p| p.job == Job::Student).count(), 4);
    assert!(
        people.all.iter().filter(|p| p.job == Job::Student).all(|p| p.name.ends_with(", cousin")),
        "nobody teaches, nobody cooks"
    );
    assert!(people.all.iter().any(|p| p.name == "Mamie" && p.posted.is_some()));
    let mut where_at = |from: f64, to: f64| {
        let mut all = vec![];
        for tick in (from * 0.064) as u64..(to * 0.064) as u64 {
            people.step(&[], tick as f64 / 0.064);
            all = people.all.iter().filter(|p| p.posted.is_none()).map(|p| p.place).collect();
        }
        all
    };
    assert_eq!(where_at(0.0, 110_000.0), [0; 4], "all at the table");
    assert_eq!(where_at(110_000.0, 230_000.0), [1; 4], "then to the green room, and never to the blue one");
    assert_eq!(where_at(230_000.0, 350_000.0), [0; 4], "and again the next day");
}

// Two more, who spend all day in the garden: the plan does not name it.
fn garden(f: &mut Value) {
    f["spots"] = json!([["Jardin", 810, -90, 990, 90, 0, 90]]);
    f["groups"] = json!([{ "students": 2, "tastes": { "always": { "Jardin": 1 } } }]);
}

#[test]
fn a_group_spends_the_day_where_it_likes_and_the_others_do_not_change() {
    let ways = |f: &mut Value| {
        f["places"].as_array_mut().unwrap().push(json!({ "name": "Jardin", "spots": [[[900, 0, 0, 30], [900, 60, 0, 30]]] }));
        for k in 0..3 {
            f["routes"][format!("{k}-3")] = json!([[300 * k, 0, 0, 30], [900, 0, 0, 30]]);
        }
    };
    let town = house(&[("maison/people.json", garden), ("maps/maison.paths.json", ways)]).unwrap();
    let mut people = People::new(town, &[], random::seeded(1));
    for tick in 0..240 * 64 {
        people.step(&[], tick as f64 / 0.064);
        let places: Vec<_> = people.all.iter().filter(|p| p.posted.is_none()).map(|p| p.place).collect();
        assert!(places.len() == 6 && places[..4].iter().all(|p| *p < 2) && places[4..] == [3, 3], "{tick}: {places:?}");
    }
}

#[test]
fn the_rule_closest_to_the_name_wins_and_the_rest_stays() {
    let town = house(&[]).unwrap();
    let [table, green, blue] = [0, 1, 2].map(|i| &town.habits[i]);
    assert_eq!(table.stays, None);
    assert_eq!((green.sits(Job::Student), green.stays), (0.9, Some([10.0, 20.0])));
    assert_eq!((blue.sits(Job::Student), blue.stays), (0.2, Some([10.0, 20.0])));
    let nap = &town.day[1];
    assert_eq!([0, 1, 2].map(|i| town.taste(0, i, nap)), [0.0, 1.0, 0.0]);
    assert_eq!(town.lines.student.len(), 2, "the lines of both files");
}

#[test]
fn a_mistake_in_the_files_is_told_in_plain_words() {
    const FOLK: &str = "maison/people.json";
    const SAID: &str = "maison/lines.json";
    fn gather(f: &mut Value, gathering: Value) {
        f["gatherings"] = json!([gathering]);
    }
    const TALKS: &str = "maison/scenes.json";
    fn steps(f: &mut Value) -> &mut Value {
        &mut f["people"]["Papi"]["steps"]
    }
    let wrong: [(Change, &str); 55] = [
        // a conversation that would go nowhere
        ((FOLK, |f| f["scenes"] = Value::Null), "none of its lines are for « Papi »"),
        ((TALKS, |f| f["people"]["Tonton"] = f["people"]["Papi"].clone()), "no character is called « Tonton »"),
        ((TALKS, |f| steps(f)["froid"]["answers"][0]["to"] = json!("gile")), "Papi has no step « gile »"),
        ((TALKS, |f| steps(f)["froid"]["answers"][1]["to"] = json!([])), "an answer leads nowhere"),
        (
            (TALKS, |f| steps(f)["froid"]["answers"][0]["unless"] = json!("gile")),
            "speaks of « gile », that nothing makes one remember",
        ),
        (
            (TALKS, |f| {
                steps(f)["froid"]["answers"][0]["if"] = json!("chaud");
                steps(f)["froid"]["answers"][1]["if"] = json!("chaud");
            }),
            "there may be nothing to answer",
        ),
        ((TALKS, |f| steps(f)["bien"]["then"] = json!("trouve")), "Papi never stops talking after « bien »"),
        ((TALKS, |f| steps(f)["froid"]["then"] = json!("bien")), "an answer or what comes next, not both"),
        ((TALKS, |f| steps(f)["seul"] = json!({ "say": ["Oh."] })), "Papi never comes to « seul »"),
        (
            (TALKS, |f| f["people"]["Papi"]["starts"] = json!([{ "if": "gilet", "at": "froid" }])),
            "nothing to say to whoever comes for the first time",
        ),
        ((TALKS, |f| f["stories"][0]["steps"][0]["if"] = json!("gile")), "« Le gilet » waits for « gile »"),
        ((TALKS, |f| f["stories"][0]["steps"][1]["done"] = json!(false)), "« Le gilet » has no end"),
        ((FOLK, |f| f["tastes"]["student"]["meal"] = json!({ "Cuisin": 1 })), "no place of place.js is called « Cuisin »"),
        ((FOLK, |f| f["habits"] = json!({ "Salon*": {} })), "no place of place.js is called « Salon* »"),
        ((FOLK, |f| f["habits"] = json!({ "Cuisine": { "sit": 1 } })), "habits of « Cuisine »: unknown field `sit`"),
        ((FOLK, |f| f["tastes"]["student"]["diner"] = json!({})), "no hour of the day is called « diner »"),
        ((FOLK, |f| f["groups"] = json!([{ "students": 1, "tastes": { "nap": { "Jardin": 1 } } }])), "is called « Jardin »"),
        ((FOLK, |f| f["groups"] = json!([{ "students": 1, "tastes": { "diner": {} } }])), "no hour of the day is called « diner »"),
        ((FOLK, |f| f["spots"] = json!([["Cuisine", 0, 0, 9, 9, 0, 9]])), "there are two places called « Cuisine »"),
        ((FOLK, |f| garden(f)), "no way leads to « Jardin » yet"),
        ((FOLK, |f| f["day"] = json!([])), "a day has hours"),
        ((FOLK, |f| f["peoples"] = json!(4)), "maison/people.json: unknown field `peoples`"),
        ((FOLK, |f| f["cooks"] = json!(1)), "none of its lines are for « cook »"),
        ((FOLK, |f| f["lines"] = json!(["maison/words.json"])), "maison/words.json: no such file"),
        (("maison/lines.json", |f| f["characters"] = json!({})), "none of its lines are for « Mamie »"),
        (("maison/lines.json", |f| f["studnet"] = json!([])), "unknown field `studnet`"),
        (("maps/maison.paths.json", |f| f["places"][0]["name"] = json!("Entrée")), "no way leads to « Cuisine » yet"),
        (("maps/maison.paths.json", |f| *f = Value::Null), "maps/maison.paths.json: no such file"),
        // what would only stop the server once somebody is there
        ((SAID, |f| f["student"] = json!([["Oh."], []])), "maison/lines.json: nothing is said in « student, 2 »"),
        ((SAID, |f| f["places"] = json!({ "Cuisine": [] })), "nothing is said in « places, Cuisine »"),
        ((SAID, |f| f["characters"]["Mamie"] = json!([["Mets un gilet.", " "]])), "nothing is said in « characters, Mamie, 1, 2 »"),
        (
            ("maison/characters.json", |f| f[0]["place"] = json!("Grenier")),
            "maison/characters.json: Mamie is where no place is called « Grenier »",
        ),
        // what nobody would ever hear
        ((SAID, |f| f["places"] = json!({ "Cuisin": [["Oh."]] })), "maison/lines.json: no place of place.js is called « Cuisin »"),
        ((SAID, |f| f["between"] = json!({ "Cuisin": [["Oh."]] })), "no place of place.js is called « Cuisin »"),
        ((SAID, |f| f["hours"] = json!({ "diner": [["Oh."]] })), "no hour of the day is called « diner »"),
        ((SAID, |f| f["characters"]["Tata"] = json!([["Oh."]])), "no character is called « Tata »"),
        (
            ("maison/questions.json", |f| f["questions"][0]["not_by"] = json!("voisin")),
            "maison/questions.json: « Tu fais la vaisselle ? » is not asked by « voisin », and nobody is",
        ),
        (("maison/questions.json", |f| f["questions"][0]["at"] = json!(["Cave"])), "where no place is called « Cave »"),
        (
            ("maison/questions.json", |f| f["deeds"]["foot"] = json!([[]])),
            "maison/questions.json: nothing is said in « deeds, foot, 1 »",
        ),
        (("maison/questions.json", |f| f["questions"][0]["ask"] = json!("")), "nothing is said in « questions, 1, ask »"),
        (("maison/questions.json", |f| f["questions"][0]["answers"][1]["say"] = json!(" ")), "« questions, 1, answers, 2, say »"),
        (
            ("maison/questions.json", |f| f["silence"] = json!([])),
            "maison/questions.json: nobody has a word for a question without an answer",
        ),
        // what would never happen, or make no sense
        ((FOLK, |f| f["tastes"]["student"]["meal"] = json!({ "Cuisine": -1 })), "one cannot like « Cuisine » less than 0"),
        ((FOLK, |f| f["habits"] = json!({ "Cuisine": { "sits": 80 } })), "habits of « Cuisine »: one sits from 0 to 1"),
        ((FOLK, |f| f["habits"] = json!({ "Cuisine": { "stays": [20, 10] } })), "habits of « Cuisine »: one stays from"),
        ((FOLK, |f| f["day"][0]["class"] = json!(["Chambre*"])), "no place of place.js is called « Chambre* »"),
        ((FOLK, |f| f["years"] = json!([])), "no « years »"),
        ((FOLK, |f| gather(f, json!({ "places": ["Cuisine"], "least": 1 }))), "when do they gather in « Cuisine »?"),
        ((FOLK, |f| gather(f, json!({ "places": [], "least": 1, "when": { "meal": [0, 9] } }))), "a gathering is in some place"),
        ((FOLK, |f| gather(f, json!({ "places": ["Cuisine"], "least": 1, "when": { "meal": [9, 0] } }))), "has no such moment"),
        ((FOLK, |f| gather(f, json!({ "places": ["Cuisine"], "least": 1, "when": { "meal": [120, 150] } }))), "has no such moment"),
        (
            (FOLK, |f| gather(f, json!({ "places": ["Cuisine"], "least": 9, "when": { "meal": [0, 9] } }))),
            "9 people gather in « Cuisine », and there are 4 in all",
        ),
        ((FOLK, |f| f["arrival"] = json!({ "places": ["Cuisine"], "least": 1, "when": { "meal": [0, 9] } })), "without « when »"),
        (
            (FOLK, |f| f["guide"] = json!({ "from": [], "meet": "Cuisine", "by": "Cuisine", "to": "Cuisine" })),
            "the guide comes from",
        ),
        (
            (FOLK, |f| f["guide"] = json!({ "from": ["Cuisine"], "meet": "Cuisin", "by": "Cuisine", "to": "Cuisine" })),
            "no place of place.js is called « Cuisin »",
        ),
    ];
    for (change, told) in wrong {
        let said = house(&[change]).err().unwrap_or_else(|| panic!("nobody saw it: {told}"));
        assert!(said.contains(told), "« {said} » instead of « {told} »");
    }
}

#[test]
fn a_name_written_twice_is_a_mistake_too() {
    let place: &'static Value = Box::leak(Box::new(json!({ "id": "maison", "maps": [], "places": [] })));
    let read =
        |name: &str| (name == "maison/people.json").then_some(r#"{ "people": 4, "habits": { "Cuisine": {}, "Cuisine": {} } }"#);
    let said = catch_unwind(AssertUnwindSafe(|| Town::read(place, &read))).err().expect("nobody saw it");
    let said = said.downcast_ref::<String>().unwrap();
    assert!(said.contains("maison/people.json: « Cuisine » is there twice at line 1"), "{said}");
}
