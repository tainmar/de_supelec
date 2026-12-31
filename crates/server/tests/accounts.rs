//! Reserved nicknames, on a real Postgres: TEST_DATABASE_URL says where. Each test has its own database.
use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use axum::middleware::from_fn_with_state;
use serde_json::{Value, json};
use server::account_routes::{identify, router};
use server::accounts::{Accounts, Guest, No, clean_name, fold};
use server::mail::Mailer;
use server::results::{Feat, Graduate, Line};
use sqlx::postgres::{PgConnectOptions, PgPool};
use sqlx::{Connection, PgConnection, query, query_scalar};
use std::str::FromStr;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::time::{sleep, timeout};
use tower::ServiceExt;

struct Desk {
    db: PgPool,
    accounts: Accounts,
    mail: Arc<Mutex<Vec<(String, String)>>>,
}

/// None where there is no Postgres to test with. GitHub Actions always has one.
async fn desk() -> Option<Desk> {
    let Ok(url) = std::env::var("TEST_DATABASE_URL") else {
        assert!(std::env::var_os("CI").is_none(), "TEST_DATABASE_URL is missing");
        eprintln!("NOT TESTED: set TEST_DATABASE_URL to a Postgres where databases can be created");
        return None;
    };
    let name = format!("test_{:016x}", rand::random::<u64>());
    let mut root = PgConnection::connect(&url).await.unwrap();
    query(sqlx::AssertSqlSafe(format!("create database {name}"))).execute(&mut root).await.unwrap();
    let db = PgPool::connect_with(PgConnectOptions::from_str(&url).unwrap().database(&name)).await.unwrap();
    let mail = Arc::default();
    let accounts = Accounts::new(db.clone(), "key", Mailer::Kept(Arc::clone(&mail)));
    accounts.prepare().await.unwrap();
    Some(Desk { db, accounts, mail })
}

impl Desk {
    /// Asks for a code, and reads it.
    async fn code(&self, email: &str) -> String {
        self.accounts.send_code(email, "test").await.unwrap();
        self.mail.lock().unwrap().last().unwrap().1.clone()
    }
    async fn sign(&self, email: &str, name: &str) -> String {
        let code = self.code(email).await;
        self.accounts.open_session(email, &code, name).await.unwrap().token
    }
    /// As if the last code had been sent that long ago.
    async fn wait(&self, time: &str) {
        let back = format!("update codes set sent_at = sent_at - interval '{time}', day = day - interval '{time}'");
        query(sqlx::AssertSqlSafe(back)).execute(&self.db).await.unwrap();
    }
    async fn count(&self, table: &str) -> i64 {
        query_scalar(sqlx::AssertSqlSafe(format!("select count(*) from {table}"))).fetch_one(&self.db).await.unwrap()
    }
}

macro_rules! desk {
    () => {
        match desk().await {
            Some(desk) => desk,
            None => return,
        }
    };
}

#[test]
fn nicknames_that_look_the_same_are_the_same() {
    for same in ["Zoé", "ZOE", " zoe ", "Z.o.e", "Zоé", "zo\u{200b}e", "z0e", "Zoe\u{301}"] {
        assert_eq!(fold(same), "zoe", "{same:?}");
    }
    assert_ne!(fold("Zoe2"), "zoe");
    // capitals of other alphabets, wide and mathematical letters, letters that show nothing
    for same in [
        "Bob Hill",
        "\u{412}ob \u{41d}ill",
        "\u{392}ob \u{397}ill",
        "\u{ff22}ob Hill",
        "\u{1d401}ob \u{1d5db}ill",
        "Bob Hill\u{3164}",
    ] {
        assert_eq!(fold(same), fold("bob hill"), "{same:?}");
    }
    // accents above and below, circles, signs, Armenian, small capitals, Lisu, Cherokee, boxes
    for same in [
        "Zo\u{1eb9}",
        "Zo\u{1ebf}",
        "\u{24cf}oe",
        "\u{2124}oe",
        "Zo\u{212f}",
        "Z\u{585}e",
        "Zo\u{1d07}",
        "\u{a4dc}\u{a4f3}\u{a4f0}",
        "\u{13c3}oe",
        "\u{1f149}oe",
        "\u{1f189}oe",
    ] {
        assert_eq!(fold(same), "zoe", "{same:?}");
    }
    assert_eq!(clean_name("\u{202e}eoZ"), "eoZ", "nothing writes a nickname backwards");
    // a dot or an accent of its own, after a letter that has none
    for same in ["Zoe\u{307}", "Z\u{307}oe", "Zoe\u{301}", "Zo\u{323}e\u{308}"] {
        assert_eq!(fold(same), "zoe", "{same:?}");
    }
    // small letters above, points of Hebrew and of Arabic: Unicode counts them as letters
    for same in ["Zoe\u{364}", "Zo\u{345}e", "Zoe\u{5b4}", "Z\u{64e}oe"] {
        assert_eq!(fold(same), "zoe", "{same:?}");
    }
    assert_eq!(fold("\u{130}lan"), fold("ilan"));
    assert_eq!(fold("PauI"), fold("Paul"));
    assert_eq!(fold("Pau1"), fold("paul"));
}

#[tokio::test]
async fn the_nickname_shown_is_the_one_that_was_checked() {
    let d = desk!();
    d.sign("zoe@example.org", "Zoé").await;
    let shown = |asked: &str| d.accounts.name_for(&Guest::Unknown, asked);
    // rooms cut what is too long: nothing may be left of these but the nickname of somebody else
    let spaces = format!("{}Zoé{}xxxx", " ".repeat(10), " ".repeat(7));
    let nothing_to_see = format!("Zoé{}xxxx", "\u{e0020}".repeat(9));
    for asked in [&spaces, &nothing_to_see] {
        if let Ok(name) = shown(asked) {
            assert!(name.encode_utf16().count() <= 20 && !name.starts_with(' '), "{name:?} would be cut again");
            assert_ne!(fold(&name), "zoe");
        }
    }
    assert_eq!(shown(&nothing_to_see), Err(No::Taken));
    assert_eq!(shown("  <Max> ").unwrap(), "Max");
}

#[tokio::test]
async fn a_reserved_nickname_is_only_for_whoever_reserved_it() {
    let d = desk!();
    let names = |guest: &Guest, asked: &str| d.accounts.name_for(guest, asked);
    assert_eq!(names(&Guest::Unknown, "Zoé").unwrap(), "Zoé");
    let token = d.sign("Zoe@Example.org", "Zoé").await;
    let zoe = d.accounts.who(Some(&token)).await;
    assert_eq!(names(&zoe, "Zoé").unwrap(), "Zoé");
    assert_eq!(names(&zoe, "someone else").unwrap(), "Zoé");
    for asked in ["Zoé", "zoe", "<Z O E>"] {
        assert_eq!(names(&Guest::Unknown, asked), Err(No::Taken), "{asked}");
    }
    assert_eq!(names(&Guest::Unknown, "Zoe2").unwrap(), "Zoe2");
    assert_eq!(names(&Guest::Unsure, "Zoé").unwrap(), "Zoé"); // the database is away: everyone plays
    assert_eq!(d.accounts.who(Some("made up")).await, Guest::Unknown);

    // the server restarts
    let again = Accounts::new(d.db.clone(), "key", Mailer::Printed);
    assert_eq!(again.name_for(&Guest::Unknown, "zoe").unwrap(), "zoe"); // not ready yet
    again.prepare().await.unwrap();
    assert_eq!(again.name_for(&Guest::Unknown, "zoe"), Err(No::Taken));
    assert_eq!(again.who(Some(&token)).await, zoe);
}

#[tokio::test]
async fn the_same_address_signs_in_elsewhere_and_keeps_its_nickname() {
    let d = desk!();
    let first = d.sign("zoe@example.org", "Zoé").await;
    d.wait("2 minutes").await;
    let second = d.sign(" ZOE@example.org", "Autre").await;
    assert_eq!(d.accounts.who(Some(&second)).await, d.accounts.who(Some(&first)).await);
    d.accounts.close_session(&second).await.unwrap();
    assert_eq!(d.accounts.who(Some(&second)).await, Guest::Unknown);
    assert!(matches!(d.accounts.who(Some(&first)).await, Guest::Signed(_)));
}

#[tokio::test]
async fn a_nickname_already_taken_leaves_the_code_for_another_one() {
    let d = desk!();
    d.sign("zoe@example.org", "Zoé").await;
    let code = d.code("max@example.org").await;
    let open = async |name| d.accounts.open_session("max@example.org", &code, name).await.map(|o| o.account.name);
    assert_eq!(open("zoe").await, Err(No::Taken));
    assert_eq!(open("Joueur 100").await, Err(No::Name));
    assert_eq!(open("Max").await, Ok("Max".into()));
    assert_eq!(open("Max").await, Err(No::Code)); // used
    assert_eq!((d.count("accounts").await, d.count("sessions").await), (2, 2));
}

#[tokio::test]
async fn a_code_dies_after_five_tries_or_ten_minutes() {
    let d = desk!();
    let code = d.code("zoe@example.org").await;
    let wrong = if code == "123456" { "654321" } else { "123456" };
    for _ in 0..5 {
        assert_eq!(d.accounts.open_session("zoe@example.org", wrong, "Zoé").await.unwrap_err(), No::Code);
    }
    assert_eq!(d.accounts.open_session("zoe@example.org", &code, "Zoé").await.unwrap_err(), No::Code);
    let code = d.code("max@example.org").await;
    assert_eq!(d.accounts.open_session("zoe@example.org", &code, "Max").await.unwrap_err(), No::Code); // somebody else's
    d.wait("11 minutes").await;
    assert_eq!(d.accounts.open_session("max@example.org", &code, "Max").await.unwrap_err(), No::Code);
}

#[tokio::test]
async fn nobody_can_flood_a_mailbox() {
    let d = desk!();
    d.code("zoe@example.org").await;
    let again = async || d.accounts.send_code("zoe@example.org", "elsewhere").await;
    assert_eq!(again().await, Err(No::Wait));
    for _ in 0..4 {
        d.wait("2 minutes").await;
        assert_eq!(again().await, Ok(()));
    }
    d.wait("2 minutes").await;
    assert_eq!(again().await, Err(No::Wait)); // five a day
    d.wait("1 day").await;
    assert_eq!(again().await, Ok(()));
    // from one place, to many addresses
    let mut sent = 0;
    for i in 0..20 {
        sent += usize::from(d.accounts.send_code(&format!("a{i}@example.org"), "one place").await.is_ok());
    }
    assert_eq!(sent, 10);
    // and all together
    query("update codes set sends = 80").execute(&d.db).await.unwrap();
    assert_eq!(d.accounts.send_code("max@example.org", "another place").await, Err(No::Wait));
}

#[tokio::test]
async fn what_is_not_an_address_receives_nothing() {
    let d = desk!();
    for bad in ["", "zoe", "zoe@", "@example.org", "zoe@example", "a@b.c, d@e.f", "a b@example.org", "a@b..org", "a@b@c.org"] {
        assert_eq!(d.accounts.send_code(bad, "test").await, Err(No::Email), "{bad}");
    }
    assert!(d.mail.lock().unwrap().is_empty());
}

#[tokio::test]
async fn the_database_never_holds_an_address_a_code_or_a_secret() {
    let d = desk!();
    let code = d.code("zoe@example.org").await;
    let token = d.accounts.open_session("zoe@example.org", &code, "Zoé").await.unwrap().token;
    let all = "select (select json_agg(a) from accounts a)::text || (select json_agg(c) from codes c)::text \
               || (select json_agg(s) from sessions s)::text";
    let all: String = query_scalar(all).fetch_one(&d.db).await.unwrap();
    let hex = |text: &str| text.bytes().map(|b| format!("{b:02x}")).collect::<String>();
    assert!(all.contains("Zoé"));
    for secret in ["example", &hex("zoe@example.org"), &hex(&code), &token] {
        assert!(!all.contains(secret), "{secret}");
    }
}

#[tokio::test]
async fn renaming_frees_the_old_nickname_and_deleting_erases_everything() {
    let d = desk!();
    let token = d.sign("zoe@example.org", "Zoé").await;
    d.sign("max@example.org", "Max").await;
    assert_eq!(d.accounts.rename(Some(&token), "MAX").await.unwrap_err(), No::Taken);
    assert_eq!(d.accounts.rename(None, "Léa").await.unwrap_err(), No::SignedOut);
    assert_eq!(d.accounts.rename(Some(&token), "zoé").await.unwrap().name, "zoé"); // their own, written otherwise
    assert_eq!(d.accounts.rename(Some(&token), "Léa").await.unwrap().name, "Léa");
    assert!(d.accounts.name_for(&Guest::Unknown, "Zoé").is_ok());
    assert_eq!(d.accounts.name_for(&Guest::Unknown, "Lea"), Err(No::Taken));
    d.accounts.delete(Some(&token)).await.unwrap();
    assert!(d.accounts.name_for(&Guest::Unknown, "Léa").is_ok());
    assert_eq!((d.count("accounts").await, d.count("sessions").await, d.count("codes").await), (1, 1, 1));
}

#[tokio::test]
async fn what_is_cut_from_a_nickname_does_not_make_it_another_one() {
    let desk = desk!();
    desk.sign("paul@example.com", "Paul").await;
    let other = desk.sign("autre@example.com", "Autre").await;
    let asked = format!("Paul{}xyz", " ".repeat(17));
    assert_eq!(clean_name(&asked), "Paul");
    assert_eq!(desk.accounts.rename(Some(&other), &asked).await, Err(No::Taken));
    let code = desk.code("tiers@example.com").await;
    assert_eq!(desk.accounts.open_session("tiers@example.com", &code, &asked).await.unwrap_err(), No::Taken);
}

/// Whoever asked closes the page while the change waits for a row that is held: no clock decides, whatever the computer.
#[tokio::test]
async fn a_change_goes_to_its_end_when_whoever_asked_leaves_in_the_middle() {
    let desk = desk!();
    let token = desk.sign("hugo@example.com", "Hugo").await;
    let mut hold = desk.db.begin().await.unwrap();
    query("select from accounts for update").execute(&mut *hold).await.unwrap();
    let asked = timeout(Duration::from_millis(100), desk.accounts.rename(Some(&token), "Marc")).await;
    assert!(asked.is_err(), "it waits for the row");
    hold.commit().await.unwrap();
    let free = |name: &str| desk.accounts.name_for(&Guest::Unknown, name).is_ok();
    for _ in 0..500 {
        let held: String = query_scalar("select name from accounts").fetch_one(&desk.db).await.unwrap();
        if held == "Marc" && !free("Marc") && free("Hugo") {
            return;
        }
        sleep(Duration::from_millis(10)).await;
    }
    panic!("five seconds later, a guest is not told what the database holds");
}

/// The account is erased from another device while its change waits for the row.
#[tokio::test]
async fn an_account_that_is_gone_reserves_nothing() {
    let desk = desk!();
    let token = desk.sign("hugo@example.com", "Hugo").await;
    let mut hold = desk.db.begin().await.unwrap();
    query("delete from accounts").execute(&mut *hold).await.unwrap();
    let erase = async {
        sleep(Duration::from_millis(100)).await;
        hold.commit().await.unwrap();
    };
    let (asked, ()) = tokio::join!(desk.accounts.rename(Some(&token), "Marc"), erase);
    assert_eq!(asked.unwrap_err(), No::SignedOut);
    assert!(desk.accounts.name_for(&Guest::Unknown, "Marc").is_ok());
}

async fn call(app: &Router, method: &str, path: &str, cookie: &str, body: Value) -> (StatusCode, String, Value) {
    let request = Request::builder().method(method).uri(path).header(header::COOKIE, cookie);
    let request = request.header(header::CONTENT_TYPE, "application/json").header("x-forwarded-proto", "https");
    let answer = app.clone().oneshot(request.body(Body::from(body.to_string())).unwrap()).await.unwrap();
    let set = answer.headers().get(header::SET_COOKIE).map_or("", |v| v.to_str().unwrap()).to_owned();
    let status = answer.status();
    let body = axum::body::to_bytes(answer.into_body(), 1 << 20).await.unwrap();
    (status, set, serde_json::from_slice(&body).unwrap())
}

#[tokio::test]
async fn a_browser_signs_in_stays_signed_in_and_signs_out() {
    let d = desk!();
    let app = router(d.accounts.clone()).layer(from_fn_with_state(d.accounts.clone(), identify));
    assert_eq!(call(&app, "GET", "/account", "", Value::Null).await.2, json!({ "on": true, "name": null, "done": null }));
    let zoe = json!({ "email": "zoe@example.org" });
    assert_eq!(call(&app, "POST", "/account/code", "", zoe.clone()).await.0, StatusCode::OK);
    let (status, _, body) = call(&app, "POST", "/account/code", "", zoe).await;
    assert_eq!((status, body), (StatusCode::TOO_MANY_REQUESTS, json!({ "no": "wait" })));
    let code = d.mail.lock().unwrap()[0].1.clone();
    let spaced = format!("{} {}", &code[..3], &code[3..]); // as the email shows it
    let open = json!({ "email": "zoe@example.org", "code": spaced, "name": "Zoé" });
    let (_, set, body) = call(&app, "POST", "/account/open", "", open).await;
    assert_eq!(body, json!({ "name": "Zoé" }));
    for part in ["HttpOnly", "SameSite=Lax", "Secure", "Max-Age=31536000"] {
        assert!(set.contains(part), "{set}");
    }
    let mine = format!("other=1; {}", set.split(';').next().unwrap());
    assert_eq!(call(&app, "GET", "/account", &mine, Value::Null).await.2["name"], "Zoé");
    let (_, set, _) = call(&app, "POST", "/account/out", &mine, Value::Null).await;
    assert!(set.contains("Max-Age=0"));
    assert_eq!(call(&app, "GET", "/account", &mine, Value::Null).await.2["name"], Value::Null);
}

#[tokio::test]
async fn without_a_database_the_game_goes_on_without_accounts() {
    let accounts = Accounts::default();
    accounts.prepare().await.unwrap();
    assert!(!accounts.is_open());
    assert_eq!(accounts.name_for(&Guest::Unknown, "Zoé").unwrap(), "Zoé");
    assert_eq!(accounts.send_code("zoe@example.org", "test").await, Err(No::Closed));
}

#[tokio::test]
async fn nicknames_reserved_by_an_earlier_version_stay_reserved() {
    let d = desk!();
    // as it was compared before, on purpose; the second one waits for the place that the first one leaves
    for (name, folded) in [("Paul", "paul"), ("Lili", "paui"), ("Pau1", "pau1")] {
        query("insert into accounts (email, name, folded) values ($1, $2, $3)")
            .bind(name.as_bytes())
            .bind(name)
            .bind(folded)
            .execute(&d.db)
            .await
            .unwrap();
    }
    d.accounts.prepare().await.unwrap();
    for asked in ["Paul", "PAUL", "Pau1", "PauI", "lili", "LiLi"] {
        assert_eq!(d.accounts.name_for(&Guest::Unknown, asked), Err(No::Taken), "{asked}");
    }
    assert_eq!(d.count("accounts").await, 3, "nobody loses their account");
    d.accounts.prepare().await.unwrap(); // once more changes nothing
    assert_eq!(d.accounts.name_for(&Guest::Unknown, "Paul"), Err(No::Taken));
}

#[tokio::test]
async fn a_nickname_that_two_accounts_share_stays_reserved_when_one_leaves_it() {
    let taken = |d: &Desk, asked: &str| d.accounts.name_for(&Guest::Unknown, asked) == Err(No::Taken);
    for (leaves, renamed) in [(0, true), (0, false), (1, true), (1, false)] {
        let d = desk!();
        let tokens = [d.sign("paul@example.org", "Un").await, d.sign("other@example.org", "Deux").await];
        // as an earlier version, which told them apart, had kept them
        for (now, name, folded) in [("Un", "Paul", "paul"), ("Deux", "Pau1", "pau1")] {
            let change = query("update accounts set name = $2, folded = $3 where name = $1");
            change.bind(now).bind(name).bind(folded).execute(&d.db).await.unwrap();
        }
        d.accounts.prepare().await.unwrap();
        let token = Some(tokens[leaves].as_str());
        if renamed {
            d.accounts.rename(token, "Zoé").await.unwrap();
            assert!(taken(&d, "zoe"));
        } else {
            d.accounts.delete(token).await.unwrap();
        }
        assert!(taken(&d, "Paul") && taken(&d, "pau1"), "{leaves} leaves, renamed: {renamed}");
    }
}

#[tokio::test]
async fn results_give_the_quests_and_the_leaderboards() {
    let d = desk!();
    let mut ids = vec![];
    for name in ["Zoé", "Max", "Léa"] {
        let token = d.sign(&format!("{}@example.org", fold(name)), name).await;
        ids.push(d.accounts.who(Some(&token)).await.account().unwrap());
    }
    let [zoe, max, lea] = ids[..] else { panic!() };
    let play = async |id, game, won, points| {
        d.accounts.keep(id, &Feat::Match { game, won, points, against: 1 }).await.unwrap();
    };
    let sit = async |id, subject: &str, grade| {
        d.accounts.keep(id, &Feat::Exam { subject: subject.into(), grade }).await.unwrap();
    };
    play(zoe, "cs", true, 10).await;
    play(zoe, "cs", false, 30).await;
    play(max, "cs", true, 50).await;
    play(lea, "cs", false, 0).await; // nothing to be proud of
    play(lea, "foot", false, 3).await;
    sit(zoe, "maths", 14).await;
    sit(zoe, "maths", 8).await; // the best one stays
    sit(zoe, "signal", 10).await;
    sit(max, "maths", 0).await;

    assert_eq!(d.accounts.progress(zoe).await.unwrap(), json!({ "cs": true, "exams": { "maths": 14, "signal": 10 } }));
    assert_eq!(d.accounts.progress(lea).await.unwrap(), json!({ "exams": {} }));
    let line = |name: &str, won, played, points| Line { name: name.into(), won, played, points };
    let boards = d.accounts.leaderboards().await.unwrap();
    assert_eq!(boards.cs, [line("Max", 1, 1, 50), line("Zoé", 1, 2, 40)]);
    assert_eq!(boards.foot, [line("Léa", 0, 1, 3)]);
    assert_eq!(boards.exams, [Graduate { name: "Zoé".into(), average: 3.0, passed: 1 }]);

    query("delete from accounts").execute(&d.db).await.unwrap();
    play(zoe, "cs", true, 10).await; // deleted during the match
    assert_eq!((d.count("results").await, d.count("grades").await), (0, 0));
}
