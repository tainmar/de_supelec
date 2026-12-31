//! Reserved nicknames. An account is a nickname and the address that receives a code to sign in; there is no password.
//! Playing needs no account: only somebody else's nickname is refused.
//!
//! An address is only known while its code is being sent. The database holds a hash of it, made with a key that is not in
//! the database. Without a database (local runs, or when it does not answer), the game runs without accounts.
use crate::mail::Mailer;
use hmac::{Hmac, KeyInit, Mac};
use rand::RngExt;
use sha2::{Digest, Sha256};
use sqlx::postgres::{PgConnection, PgPool, PgPoolOptions};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{Arc, Mutex, PoisonError, RwLock};
use std::time::{Duration, Instant};
use std::{env, fmt};

const NAME_MOST: usize = 20;
const CODE_MINUTES: f64 = 10.0;
const TRIES: i32 = 5; // for one code
const SENDS: i32 = 5; // a day, to one address
const SENDS_ALL: i64 = 80; // a day, to everyone: Resend stops at 100
const ASKS: u32 = 10; // an hour, from one place on the internet
const HOUR: Duration = Duration::from_secs(3600);
pub const SESSION_DAYS: i32 = 365;

/// Why something is refused, as the page knows it: client/account.js.
#[derive(Debug, PartialEq, Eq)]
pub enum No {
    /// accounts do not work for now
    Closed,
    Name,
    Taken,
    Email,
    /// too many codes asked for
    Wait,
    /// wrong or too old
    Code,
    SignedOut,
}

impl No {
    pub fn key(&self) -> &'static str {
        match self {
            Self::Closed => "closed",
            Self::Name => "name",
            Self::Taken => "nametaken",
            Self::Email => "email",
            Self::Wait => "wait",
            Self::Code => "code",
            Self::SignedOut => "signedout",
        }
    }
}

impl From<sqlx::Error> for No {
    fn from(e: sqlx::Error) -> Self {
        if e.as_database_error().is_some_and(|e| e.constraint() == Some("accounts_folded_key")) {
            return Self::Taken;
        }
        eprintln!("accounts: {e}");
        Self::Closed
    }
}

#[derive(Clone, Debug, PartialEq, Eq, sqlx::FromRow)]
pub struct Account {
    pub id: i64,
    pub name: String,
}

/// A browser that just signed in: its secret, given once.
#[derive(Debug)]
pub struct Opened {
    pub token: String,
    pub account: Account,
}

/// Somebody who comes to play.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Guest {
    Signed(Account),
    Unknown,
    /// the database did not answer: nobody is kept out for that
    Unsure,
}

impl Guest {
    pub fn account(&self) -> Option<i64> {
        if let Self::Signed(account) = self { Some(account.id) } else { None }
    }
}

struct Store {
    db: PgPool,
    key: Vec<u8>,
    mailer: Mailer,
}

/// Clones share the same accounts.
#[derive(Clone, Default)]
pub struct Accounts(Option<Arc<Inner>>);

struct Inner {
    store: Store,
    open: AtomicBool,
    /// Every reserved nickname, folded, and whose it is: read each time somebody enters a room.
    names: RwLock<HashMap<String, i64>>,
    waiting: Mutex<Vec<Waiting>>,
    asks: Mutex<HashMap<String, (Instant, u32)>>,
}

impl fmt::Debug for Accounts {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(if self.is_open() { "Accounts(open)" } else { "Accounts(closed)" })
    }
}

/// The nickname as rooms show it. They cut at 20 UTF-16 units, as the page does: what is checked must not be cut again.
pub fn clean_name(name: &str) -> String {
    let kept: String = name.chars().filter(|c| !c.is_control() && !matches!(c, '<' | '>') && !turns(*c)).collect();
    let mut units = 0;
    let short = kept.trim().chars().take_while(|c| {
        units += c.len_utf16();
        units <= NAME_MOST
    });
    short.collect::<String>().trim_end().to_owned()
}

/// Marks that nobody sees and that write what follows from right to left.
fn turns(c: char) -> bool {
    matches!(c, '\u{61c}' | '\u{200e}' | '\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
}

/// What is left of a nickname without what the eye may miss: capitals, accents, spaces, signs, letters of other
/// alphabets that look like ours, and i, l and 1, which are the same stroke in many fonts.
pub fn fold(name: &str) -> String {
    // from the tables of Unicode for letters with accents, in circles or as signs, by hand for the other alphabets
    #[rustfmt::skip]
    const ALIKE: [(char, &str); 25] = [
        ('a', "àáâãäåāăąǎǟǡǻȁȃȧɑάαаӑӓḁạảấầẩẫậắằẳẵặἀἁἂἃἄἅἆἇὰάᾀᾁᾂᾃᾄᾅᾆᾇᾰᾱᾲᾳᾴᾶᾷₐⓐᴀꓮᎪ"),
        ('b', "βϐвḃḅḇℬⓑʙꓐᏴ"),
        ('c', "çćĉċčϲсḉℂℭⅽⓒᴄꓚᏟ"),
        ('d', "ďđԁḋḍḏḑḓⅅⅆⅾⓓᴅꓓᎠ"),
        ('e', "èéêëēĕėęěȅȇȩέεϵеѐёҽӗḕḗḙḛḝẹẻẽếềểễệἐἑἒἓἔἕὲέₑℯℰⅇⓔᴇꓰᎬ"),
        ('f', "ƒḟℱⓕꜰꓝ"),
        ('g', "ĝğġģǧǵɡցḡℊⓖɢꓖᏀ"),
        ('h', "ĥȟнһհḣḥḧḩḫẖₕℋℌℍℎⓗʜꓧᎻᏂ"),
        ('i', "1lìíîïĩīĭįıĺļľłǐȉȋɩΐίιϊіїӏḭḯḷḹḻḽỉịἰἱἲἳἴἵἶἷὶίιῐῑῒΐῖῗⁱ₁ₗℐℑℒℓℹⅈⅰⅼⓘⓛɪʟꓡꓲᎥᏞ"),
        ('j', "ĵǰјⅉⓙᴊꓙᎫ"),
        ('k', "ķǩκϰкќḱḳḵₖⓚᴋꓗᏦ"),
        ('m', "µμмḿṁṃₘℳⅿⓜᴍꓟᎷ"),
        ('n', "ñńņňǹήηпոṅṇṉṋἠἡἢἣἤἥἦἧὴήᾐᾑᾒᾓᾔᾕᾖᾗῂῃῄῆῇⁿₙℕⓝɴꓠ"),
        ('o', "0òóôõöøōŏőơǒǫǭȍȏȫȭȯȱοσόоӧօסᴏṍṏṑṓọỏốồổỗộớờởỡợὀὁὂὃὄὅὸό⁰₀ₒℴⓞꓳ"),
        ('p', "ρϱрṕṗῤῥₚℙⓟᴘꓑᏢ"),
        ('q', "ԛզℚⓠꞯ"),
        ('r', "ŕŗřȑȓгѓṙṛṝṟℛℜℝⓡʀꓣᎡᏒ"),
        ('s', "śŝşšſșѕṡṣṥṧṩẛₛⓢꜱꓢᏕᏚ"),
        ('t', "ţťțτтṫṭṯṱẗₜⓣᴛꓔᎢ"),
        ('u', "ùúûüũūŭůűųưǔǖǘǚǜȕȗʋΰυϋύϒϓϔսᴜṳṵṷṹṻụủứừửữựὐὑὒὓὔὕὖὗὺύῠῡῢΰῦῧⓤꓴ"),
        ('v', "νѵѷᴠṽṿⅴⓥꓦᏙ"),
        ('w', "ŵωώԝᴡẁẃẅẇẉẘὠὡὢὣὤὥὦὧὼώᾠᾡᾢᾣᾤᾥᾦᾧῲῳῴῶῷⓦꓪᎳᏔ"),
        ('x', "χхẋẍₓⅹⓧꓫ"),
        ('y', "ýÿŷȳγуўүӯӱӳყẏẙỳỵỷỹⓨʏꓬᎩᎽ"),
        ('z', "źżžζᴢẑẓẕℤℨⓩꓜᏃ"),
    ];
    let ours = |c: char| ALIKE.iter().find(|(_, others)| others.contains(c)).map_or(c, |(plain, _)| *plain);
    // before the small letters too: those of Cherokee do not look like its capitals
    let letters = name.chars().map(plain_form).map(ours).flat_map(char::to_lowercase);
    let seen =
        letters.filter(|c| c.is_alphanumeric() && !over(*c) && !matches!(c, '\u{115f}' | '\u{1160}' | '\u{3164}' | '\u{ffa0}')); // blank letters
    seen.map(ours).collect()
}

/// Marks above, below or inside the letter before them, that Unicode counts as letters: small Latin letters, the points of
/// Hebrew and Arabic.
fn over(c: char) -> bool {
    matches!(u32::from(c), 0x300..=0x36f | 0x591..=0x5c7 | 0x610..=0x61a | 0x64b..=0x65f | 0x670 | 0x6d6..=0x6dc | 0x6df..=0x6e8 | 0x6ea..=0x6ed)
}

/// Wide letters (Ａ), mathematical ones (𝐀), those in a box and the Greek capitals whose small letter looks like another of ours.
fn plain_form(c: char) -> char {
    let nth = |first: u8, n: u32| char::from(first + n as u8);
    match u32::from(c) {
        n @ 0xff01..=0xff5e => nth(b'!', n - 0xff01),
        n @ 0x1d400..=0x1d6a3 => match (n - 0x1d400) % 52 {
            k @ 0..26 => nth(b'A', k),
            k => nth(b'a', k - 26),
        },
        n @ 0x1d7ce..=0x1d7ff => nth(b'0', (n - 0x1d7ce) % 10),
        n @ (0x1f130..=0x1f149 | 0x1f150..=0x1f169 | 0x1f170..=0x1f189) => nth(b'A', (n - 0x1f130) % 32), // 🅰
        0x397 => 'h',                                                                                     // Η
        0x3a5 => 'y',                                                                                     // Υ
        _ => c,
    }
}

/// A nickname one can keep, and its folded form. Not the names given to those who choose none.
fn reservable(name: &str) -> Result<(String, String), No> {
    let name = clean_name(name);
    let folded = fold(&name); // of what is kept: the rest is not shown
    let given =
        folded.strip_prefix("joueur").is_some_and(|rest| rest.chars().all(|c| c.is_ascii_digit() || matches!(c, 'o' | 'i')));
    if folded.chars().count() < 2 || given { Err(No::Name) } else { Ok((name, folded)) }
}

fn clean_email(email: &str) -> Result<String, No> {
    let email = email.trim().to_lowercase();
    let good = email.split_once('@').is_some_and(|(who, host)| {
        let dotted = host.contains('.') && host.split('.').all(|part| !part.is_empty());
        !who.is_empty() && dotted && !host.contains('@')
    });
    let plain = email.chars().all(|c| !c.is_whitespace() && !c.is_control() && !"<>,;:\"()[]\\".contains(c));
    if good && plain && email.len() <= 254 { Ok(email) } else { Err(No::Email) }
}

/// An account whose nickname, as nicknames are compared now, another one holds: it gets it when the other leaves it. Until
/// then it keeps the form of an earlier version.
#[derive(Clone, sqlx::FromRow)]
struct Waiting {
    id: i64,
    name: String,
    folded: String,
}

/// Gives those who wait the nicknames that nobody holds any more. Returns who got theirs.
async fn settle(db: &mut PgConnection, mut waiting: Vec<Waiting>) -> Result<Vec<Waiting>, sqlx::Error> {
    let mut settled = vec![];
    loop {
        let before = waiting.len();
        let mut left = vec![];
        for one in waiting {
            // the place may be free later, when the account that has it has moved
            let change = "update accounts set folded = $3 where id = $1 and name = $2 \
                          and not exists (select from accounts where folded = $3)";
            let done = sqlx::query(change).bind(one.id).bind(&one.name).bind(&one.folded).execute(&mut *db).await?;
            if done.rows_affected() == 0 { &mut left } else { &mut settled }.push(one);
        }
        if left.len() == before {
            return Ok(settled);
        }
        waiting = left;
    }
}

/// Goes on even when whoever asked has left: what has changed in the database then changes here too.
async fn to_the_end<T: Send + 'static>(work: impl Future<Output = Result<T, No>> + Send + 'static) -> Result<T, No> {
    tokio::spawn(work).await.unwrap_or(Err(No::Closed))
}

fn hashed(token: &str) -> Vec<u8> {
    Sha256::digest(token).to_vec()
}

impl Store {
    fn mac(&self, parts: [&str; 2]) -> Hmac<Sha256> {
        let mut mac = Hmac::<Sha256>::new_from_slice(&self.key).expect("a key of any length");
        mac.update(parts[0].as_bytes());
        mac.update(b"\n");
        mac.update(parts[1].as_bytes());
        mac
    }
    fn keyed(&self, email: &str) -> Vec<u8> {
        self.mac(["email", email]).finalize().into_bytes().to_vec()
    }
}

impl Accounts {
    /// From DATABASE_URL, ACCOUNTS_KEY and what the mailer needs. On Railway, all of them or no accounts; elsewhere, the
    /// codes are printed.
    pub fn from_env() -> Self {
        let set = |name: &str| env::var(name).ok().filter(|v| !v.is_empty());
        let Some(url) = set("DATABASE_URL") else { return Self::default() };
        let local = env::var_os("RAILWAY_ENVIRONMENT").is_none();
        let key = set("ACCOUNTS_KEY").or_else(|| local.then(|| "local".into()));
        let mailer = Mailer::from_env().or_else(|| local.then_some(Mailer::Printed));
        let (Some(key), Some(mailer)) = (key, mailer) else {
            eprintln!("no accounts: ACCOUNTS_KEY, RESEND_API_KEY or EMAIL_FROM is missing");
            return Self::default();
        };
        // No connection is kept when nobody needs one: the service could not sleep.
        let pool = PgPoolOptions::new().min_connections(0).max_connections(5).idle_timeout(Duration::from_secs(60));
        match pool.acquire_timeout(Duration::from_secs(4)).connect_lazy(&url) {
            Ok(db) => Self::new(db, &key, mailer),
            Err(e) => {
                eprintln!("no accounts: {e}");
                Self::default()
            }
        }
    }

    /// Closed until `prepare` succeeds.
    pub fn new(db: PgPool, key: &str, mailer: Mailer) -> Self {
        let store = Store { db, key: key.as_bytes().to_vec(), mailer };
        Self(Some(Arc::new(Inner {
            store,
            open: AtomicBool::new(false),
            names: RwLock::default(),
            waiting: Mutex::default(),
            asks: Mutex::default(),
        })))
    }

    /// Creates what is missing in the database, and reads the nicknames.
    pub async fn prepare(&self) -> Result<(), sqlx::Error> {
        let Some(inner) = &self.0 else { return Ok(()) };
        let db = &inner.store.db;
        sqlx::migrate!().run(db).await?;
        sqlx::query("delete from sessions where seen_at < now() - make_interval(days => $1)")
            .bind(SESSION_DAYS)
            .execute(db)
            .await?;
        sqlx::query("delete from codes where sent_at < now() - interval '1 day'").execute(db).await?;
        // Those reserved by an earlier version are compared as this one does. Of two that have become the same, the older
        // account answers for both; the other keeps its own when signed in.
        let mut db = db.begin().await?;
        let mut waiting: Vec<Waiting> =
            sqlx::query_as("select id, name, folded from accounts order by id").fetch_all(&mut *db).await?;
        waiting.retain_mut(|one| fold(&one.name) != std::mem::replace(&mut one.folded, fold(&one.name)));
        let settled = settle(&mut db, waiting.clone()).await?;
        waiting.retain(|one| settled.iter().all(|other| other.id != one.id));
        let names: Vec<(String, i64)> = sqlx::query_as("select folded, id from accounts").fetch_all(&mut *db).await?;
        db.commit().await?;
        *inner.names.write().unwrap_or_else(PoisonError::into_inner) = names.into_iter().collect();
        *inner.waiting.lock().unwrap_or_else(PoisonError::into_inner) = waiting;
        inner.open.store(true, Relaxed);
        Ok(())
    }

    /// The database may start after the game, or be away for a while.
    pub async fn prepare_until_done(self) {
        let mut wait = Duration::from_secs(1);
        while let Err(e) = self.prepare().await {
            eprintln!("accounts wait for the database: {e}");
            tokio::time::sleep(wait).await;
            wait = (wait * 2).min(Duration::from_secs(60));
        }
    }

    pub fn is_open(&self) -> bool {
        self.inner().is_ok()
    }

    fn inner(&self) -> Result<&Inner, No> {
        self.0.as_deref().filter(|i| i.open.load(Relaxed)).ok_or(No::Closed)
    }

    pub(crate) fn db(&self) -> Result<&PgPool, No> {
        Ok(&self.inner()?.store.db)
    }

    /// Who holds this secret.
    pub async fn who(&self, token: Option<&str>) -> Guest {
        let (Ok(inner), Some(token)) = (self.inner(), token) else { return Guest::Unknown };
        let account = "select a.id, a.name from sessions s join accounts a on a.id = s.account \
                       where s.token = $1 and s.seen_at > now() - make_interval(days => $2)";
        match sqlx::query_as(account).bind(hashed(token)).bind(SESSION_DAYS).fetch_optional(&inner.store.db).await {
            Ok(Some(account)) => Guest::Signed(account),
            Ok(None) => Guest::Unknown,
            Err(e) => {
                eprintln!("accounts: {e}");
                Guest::Unsure
            }
        }
    }

    /// The nickname somebody plays under when they ask for this one: always their own once signed in.
    pub fn name_for(&self, guest: &Guest, asked: &str) -> Result<String, No> {
        match (guest, self.inner()) {
            (Guest::Signed(account), _) => Ok(account.name.clone()),
            (Guest::Unknown, Ok(inner)) if inner.holder(&fold(&clean_name(asked))).is_some() => Err(No::Taken),
            _ => Ok(clean_name(asked)), // the very name that was checked
        }
    }

    /// Sends a code to an address. from: where the request comes from. The answer never tells if the address has an account.
    pub async fn send_code(&self, email: &str, from: &str) -> Result<(), No> {
        let inner = self.inner()?;
        let (email, store) = (clean_email(email)?, &inner.store);
        if !inner.may_ask(from) {
            return Err(No::Wait);
        }
        let today: Option<i64> = sqlx::query_scalar("select sum(sends) from codes where sent_at > now() - interval '1 day'")
            .fetch_one(&store.db)
            .await?;
        if today.unwrap_or(0) >= SENDS_ALL {
            eprintln!("accounts: no more codes today");
            return Err(No::Wait);
        }
        let code = format!("{:06}", rand::rng().random_range(0..1_000_000));
        // at most one a minute, and a few a day
        let sent = "insert into codes (email, code) values ($1, $2) on conflict (email) do update set \
                    code = excluded.code, tries = 0, sent_at = now(), \
                    sends = case when codes.day < now() - interval '1 day' then 1 else codes.sends + 1 end, \
                    day = case when codes.day < now() - interval '1 day' then now() else codes.day end \
                    where codes.sent_at < now() - interval '1 minute' \
                    and (codes.sends < $3 or codes.day < now() - interval '1 day')";
        let hash = store.mac([&email, &code]).finalize().into_bytes().to_vec();
        let sent = sqlx::query(sent).bind(store.keyed(&email)).bind(hash).bind(SENDS).execute(&store.db).await?;
        if sent.rows_affected() == 0 {
            return Err(No::Wait);
        }
        store.mailer.send_code(&email, &code).await.map_err(|e| {
            eprintln!("code not sent: {e}");
            No::Closed
        })
    }

    /// Signs in with the code. An address without a nickname reserves this one; the others keep theirs.
    pub async fn open_session(&self, email: &str, code: &str, name: &str) -> Result<Opened, No> {
        let (accounts, email, code, name) = (self.clone(), email.to_owned(), code.to_owned(), name.to_owned());
        to_the_end(async move { accounts.open(&email, &code, &name).await }).await
    }

    async fn open(&self, email: &str, code: &str, name: &str) -> Result<Opened, No> {
        let inner = self.inner()?;
        let (email, store) = (clean_email(email)?, &inner.store);
        let (key, code): (_, String) = (store.keyed(&email), code.chars().filter(char::is_ascii_digit).collect());
        let tried = "update codes set tries = tries + 1 where email = $1 and tries < $2 \
                     and sent_at > now() - make_interval(secs => $3) returning code";
        let hash: Option<Vec<u8>> =
            sqlx::query_scalar(tried).bind(&key).bind(TRIES).bind(CODE_MINUTES * 60.0).fetch_optional(&store.db).await?;
        if !hash.is_some_and(|hash| store.mac([&email, &code]).verify_slice(&hash).is_ok()) {
            return Err(No::Code);
        }
        // From here, a nickname already taken undoes everything: the same code serves to choose another one.
        let mut db = store.db.begin().await?;
        let known: Option<Account> =
            sqlx::query_as("select id, name from accounts where email = $1").bind(&key).fetch_optional(&mut *db).await?;
        let (account, reserved): (Account, _) = match known {
            Some(account) => (account, None),
            None => {
                let (name, folded) = reservable(name)?;
                let new = "insert into accounts (email, name, folded) values ($1, $2, $3) returning id, name";
                (sqlx::query_as(new).bind(&key).bind(name).bind(&folded).fetch_one(&mut *db).await?, Some(folded))
            }
        };
        // It counts for the day, but opens nothing more.
        sqlx::query("update codes set tries = $2 where email = $1").bind(&key).bind(TRIES).execute(&mut *db).await?;
        let token: String = rand::rng().random::<[u8; 32]>().iter().map(|b| format!("{b:02x}")).collect();
        let session = sqlx::query("insert into sessions (token, account) values ($1, $2)");
        session.bind(hashed(&token)).bind(account.id).execute(&mut *db).await?;
        db.commit().await?;
        if let Some(folded) = reserved {
            inner.remember(account.id, Some(folded), vec![]);
        }
        Ok(Opened { token, account })
    }

    /// Still there: the session starts its year again.
    pub async fn keep_session(&self, token: &str) -> Result<(), No> {
        let seen = sqlx::query("update sessions set seen_at = now() where token = $1");
        seen.bind(hashed(token)).execute(&self.inner()?.store.db).await?;
        Ok(())
    }

    pub async fn close_session(&self, token: &str) -> Result<(), No> {
        sqlx::query("delete from sessions where token = $1").bind(hashed(token)).execute(&self.inner()?.store.db).await?;
        Ok(())
    }

    async fn signed(&self, token: Option<&str>) -> Result<Account, No> {
        match self.who(token).await {
            Guest::Signed(account) => Ok(account),
            Guest::Unknown => Err(No::SignedOut),
            Guest::Unsure => Err(No::Closed),
        }
    }

    /// Another nickname instead of the one they had, which anyone can take from now on.
    pub async fn rename(&self, token: Option<&str>, name: &str) -> Result<Account, No> {
        let (accounts, token, name) = (self.clone(), token.map(str::to_owned), name.to_owned());
        to_the_end(async move {
            let inner = accounts.inner()?;
            let (id, (name, folded)) = (accounts.signed(token.as_deref()).await?.id, reservable(&name)?);
            let mut db = inner.store.db.begin().await?;
            let change = sqlx::query("update accounts set name = $2, folded = $3 where id = $1");
            if change.bind(id).bind(&name).bind(&folded).execute(&mut *db).await?.rows_affected() == 0 {
                return Err(No::SignedOut); // erased in the meantime
            }
            let settled = settle(&mut db, inner.waiting()).await?;
            db.commit().await?;
            inner.remember(id, Some(folded), settled);
            Ok(Account { id, name })
        })
        .await
    }

    /// Erases the account and everything kept with it.
    pub async fn delete(&self, token: Option<&str>) -> Result<(), No> {
        let (accounts, token) = (self.clone(), token.map(str::to_owned));
        to_the_end(async move {
            let inner = accounts.inner()?;
            let id = accounts.signed(token.as_deref()).await?.id;
            let mut db = inner.store.db.begin().await?;
            sqlx::query("delete from codes where email = (select email from accounts where id = $1)")
                .bind(id)
                .execute(&mut *db)
                .await?;
            sqlx::query("delete from accounts where id = $1").bind(id).execute(&mut *db).await?;
            let settled = settle(&mut db, inner.waiting()).await?;
            db.commit().await?;
            inner.remember(id, None, settled);
            Ok(())
        })
        .await
    }
}

impl Inner {
    fn holder(&self, folded: &str) -> Option<i64> {
        self.names.read().unwrap_or_else(PoisonError::into_inner).get(folded).copied()
    }

    fn waiting(&self) -> Vec<Waiting> {
        self.waiting.lock().unwrap_or_else(PoisonError::into_inner).clone()
    }

    /// What has just been written: the nickname that this account holds, if any, and those who got theirs because of it.
    fn remember(&self, id: i64, folded: Option<String>, settled: Vec<Waiting>) {
        self.waiting
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .retain(|one| one.id != id && settled.iter().all(|other| other.id != one.id));
        let mut names = self.names.write().unwrap_or_else(PoisonError::into_inner);
        // somebody else may already hold what they leave: only their own goes
        names.retain(|_, holder| *holder != id && settled.iter().all(|one| one.id != *holder));
        names.extend(folded.map(|name| (name, id)));
        names.extend(settled.into_iter().map(|one| (one.folded, one.id)));
    }

    fn may_ask(&self, from: &str) -> bool {
        let mut asks = self.asks.lock().unwrap_or_else(PoisonError::into_inner);
        asks.retain(|_, (since, _)| since.elapsed() < HOUR);
        let (_, count) = asks.entry(from.to_owned()).or_insert((Instant::now(), 0));
        *count += 1;
        *count <= ASKS
    }
}
