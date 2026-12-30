//! What signed-in players achieved: kept as it happens, read back for their quests and for the leaderboards.
use crate::accounts::{Accounts, No};
use crate::quests::POOLS;
use serde::Serialize;
use serde_json::{Map, Value, json};
use sqlx::postgres::PgPool;
use sqlx::{query, query_as};
use std::time::Duration;
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};
use tokio::time::sleep;

const SHOWN: i64 = 20; // lines of a leaderboard
const RETRIES: [u64; 4] = [1, 5, 30, 120]; // s, when the database does not answer

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Feat {
    /// The end of a match, for someone who really played it. game: "cs", "foot" or "relais"
    Match {
        game: &'static str,
        won: bool,
        points: u32,
        against: usize,
    },
    Exam {
        subject: String,
        grade: usize,
    },
}

/// Where rooms write what their players achieve. Writing never waits. The default one forgets everything.
#[derive(Clone, Default)]
pub struct Diary(Option<UnboundedSender<(i64, Feat)>>);

impl Diary {
    pub fn new() -> (Self, UnboundedReceiver<(i64, Feat)>) {
        let (sender, receiver) = unbounded_channel();
        (Self(Some(sender)), receiver)
    }

    /// account: none for someone who is not signed in, of whom nothing is kept
    pub fn write(&self, account: Option<i64>, feat: Feat) {
        if let (Some(to), Some(account)) = (&self.0, account) {
            drop(to.send((account, feat))); // refused once the server stops
        }
    }
}

/// Keeps what the rooms write, for ever.
pub async fn keep_all(accounts: Accounts, mut feats: UnboundedReceiver<(i64, Feat)>) {
    while let Some((account, feat)) = feats.recv().await {
        for wait in RETRIES {
            let Err(e) = accounts.keep(account, &feat).await else { break };
            eprintln!("result not kept yet: {e:?}");
            sleep(Duration::from_secs(wait)).await;
        }
    }
}

#[derive(Serialize, sqlx::FromRow, Debug, PartialEq)]
pub struct Line {
    pub name: String,
    pub won: i64,
    pub played: i64,
    pub points: i64,
}

#[derive(Serialize, sqlx::FromRow, Debug, PartialEq)]
pub struct Graduate {
    pub name: String,
    /// out of 20, over all the subjects: one never sat counts for 0
    pub average: f64,
    pub passed: i64,
}

#[derive(Serialize)]
pub struct Leaderboards {
    pub cs: Vec<Line>,
    pub foot: Vec<Line>,
    pub exams: Vec<Graduate>,
}

async fn best_of(db: &PgPool, game: &str) -> Result<Vec<Line>, sqlx::Error> {
    let best = "select a.name, count(*) filter (where won) as won, count(*) as played, sum(points)::bigint as points \
                from results r join accounts a on a.id = r.account where game = $1 \
                group by a.id having count(*) filter (where won) > 0 or sum(points) > 0 \
                order by won desc, points desc, played, max(at) limit $2";
    query_as(best).bind(game).bind(SHOWN).fetch_all(db).await
}

impl Accounts {
    /// An account deleted meanwhile keeps nothing.
    pub async fn keep(&self, account: i64, feat: &Feat) -> Result<(), No> {
        let db = self.db()?;
        match feat {
            Feat::Match { game, won, points, against } => {
                let new = "insert into results (account, game, won, points, against) \
                           select id, $2, $3, $4, $5 from accounts where id = $1";
                let new = query(new).bind(account).bind(game).bind(won).bind(*points as i32).bind(*against as i32);
                new.execute(db).await?;
            }
            Feat::Exam { subject, grade } => {
                let best = "insert into grades (account, subject, grade) select id, $2, $3 from accounts where id = $1 \
                            on conflict (account, subject) do update set grade = excluded.grade, at = now() \
                            where grades.grade < excluded.grade";
                query(best).bind(account).bind(subject).bind(*grade as i32).execute(db).await?;
            }
        }
        Ok(())
    }

    /// As the page keeps it: shared/quests.js.
    pub async fn progress(&self, account: i64) -> Result<Value, No> {
        let db = self.db()?;
        let won: Vec<(String,)> =
            query_as("select distinct game from results where account = $1 and won").bind(account).fetch_all(db).await?;
        let grades: Vec<(String, i32)> =
            query_as("select subject, grade from grades where account = $1").bind(account).fetch_all(db).await?;
        let mut progress: Map<String, Value> = won.into_iter().map(|(game,)| (game, true.into())).collect();
        progress.insert("exams".into(), grades.into_iter().map(|(s, g)| (s, Value::from(g))).collect::<Map<_, _>>().into());
        Ok(json!(progress))
    }

    pub async fn leaderboards(&self) -> Result<Leaderboards, No> {
        let db = self.db()?;
        let exams = "select a.name, sum(grade)::float8 / $1 as average, count(*) filter (where grade > 10) as passed \
                     from grades g join accounts a on a.id = g.account group by a.id having sum(grade) > 0 \
                     order by average desc, max(at) limit $2";
        let exams = query_as(exams).bind(POOLS.len() as i32).bind(SHOWN).fetch_all(db).await?;
        Ok(Leaderboards { cs: best_of(db, "cs").await?, foot: best_of(db, "foot").await?, exams })
    }
}
