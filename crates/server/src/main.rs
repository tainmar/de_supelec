//! Run from the root of the repository: `cargo run --release -p server`. PORT is 3000 unless set.
//! `-- --compress` makes the files smaller for browsers, once and for all, and leaves: see files.rs.
//! `-- --test SEED` for the tests of tools/check: the time only goes on when they say so, and nobody outside this computer gets in.
use axum::serve::ListenerExt;
use football_server::Football;
use play_server::{Played, Summary};
use relay_server::Relay;
use server::accounts::Accounts;
use server::files::Files;
use server::hub::Hub;
use server::results::{Diary, Feat, keep_all};
use server::telemetry;
use server::town;
use server::web::{Site, router};
use std::error::Error;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use std::{env, thread};
use tokio::net::TcpListener;
use tokio::signal::unix::{SignalKind, signal};

fn main() -> Result<(), Box<dyn Error>> {
    town::read_all(); // a mistake in them stops everything here: when the image is built too, and the one online stays
    let traces = telemetry::start();
    let root = PathBuf::from(".");
    let args: Vec<String> = env::args().skip(1).collect();
    let seed = match &args.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        [] => None,
        ["--test", seed] => Some(seed.parse::<u64>()?),
        ["--compress"] => {
            let (files, gzip, brotli) = Files::new(root).compress()?;
            println!("{files} files: {:.1} MB in brotli, {:.1} in gzip", brotli as f64 / 1e6, gzip as f64 / 1e6);
            return Ok(());
        }
        _ => return Err("usage: server [--test SEED | --compress]".into()),
    };
    let (diary, feats) = Diary::new();
    let hub = Arc::new(match seed {
        None => Hub::new(&root, diary.clone())?,
        Some(seed) => Hub::by_hand(&root, seed, diary.clone())?,
    });
    // name: that of the game in client/games/index.js. quest: that of shared/quests.js, under which a win is kept
    let tell = |name: &'static str| {
        let hub = hub.clone();
        move |m: &Summary| hub.announce_play(name, &m.code, &m.host, m.from.as_ref())
    };
    let keep = |quest: &'static str| {
        let diary = diary.clone();
        move |p: Played| diary.write(Some(p.account), Feat::Match { game: quest, won: p.won, points: p.points, against: p.against })
    };
    let (mut football, mut relay) = (Football::new(tell("football")), Relay::new(tell("relais")));
    if let Some(seed) = seed {
        (football, relay) = (football.by_hand(seed), relay.by_hand(seed));
    }
    let (football, relay) = (football.keeping(keep("foot")), relay.keeping(keep("relais")));
    let site = Arc::new(Site { hub, football, relay, files: Arc::new(Files::new(root.clone())), root });
    let port = env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(3000);
    let (hub, files) = (site.hub.clone(), site.files.clone());

    let runtime = tokio::runtime::Runtime::new()?;
    runtime.block_on(async {
        // the tests never write to a database
        let accounts = if seed.is_some() { Accounts::default() } else { Accounts::from_env() };
        tokio::spawn(accounts.clone().prepare_until_done());
        tokio::spawn(keep_all(accounts.clone(), feats));
        let mut stop = signal(SignalKind::terminate())?;
        let everywhere = if seed.is_some() { "127.0.0.1" } else { "::" };
        let listener = match TcpListener::bind((everywhere, port)).await {
            Ok(both) => both,
            Err(e) if seed.is_some() => return Err(e),
            Err(_) => TcpListener::bind(("0.0.0.0", port)).await?, // a machine without IPv6
        };
        // Snapshots are small and must leave at once.
        let listener = listener.tap_io(|io| drop(io.set_nodelay(true)));
        if seed.is_none() {
            thread::Builder::new().name("game".into()).spawn(move || hub.run())?;
        }
        thread::Builder::new().name("warm up".into()).spawn(move || files.warm_up())?;
        println!("de_supelec server listening on http://localhost:{port}");
        let app = router(site, accounts).into_make_service_with_connect_info::<SocketAddr>();
        // Railway sends SIGTERM when it replaces a deployment, maybe twice.
        tokio::select! {
            ended = axum::serve(listener, app) => ended,
            _ = stop.recv() => Ok(()),
        }
    })?;
    if let Some(traces) = traces {
        drop(traces.shutdown_with_timeout(Duration::from_secs(2)));
    }
    std::process::exit(0)
}
