//! Run from the root of the repository: `cargo run --release -p server`. PORT is 3000 unless set.
use axum::serve::ListenerExt;
use football_server::Football;
use server::accounts::Accounts;
use server::files::Files;
use server::hub::Hub;
use server::results::{Diary, Feat, keep_all};
use server::telemetry;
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
    let traces = telemetry::start();
    let root = PathBuf::from(".");
    let (diary, feats) = Diary::new();
    let hub = Arc::new(Hub::new(&root, diary.clone())?);
    let told = hub.clone();
    let football = Football::new(move |m| told.announce_football(&m.code, &m.host, m.from.as_ref())).keeping(move |p| {
        diary.write(Some(p.account), Feat::Match { game: "foot", won: p.won, points: p.goals, against: p.against })
    });
    let site = Arc::new(Site { hub, football, files: Arc::new(Files::new(root.clone())), root });
    let port = env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(3000);
    let (hub, files) = (site.hub.clone(), site.files.clone());

    let runtime = tokio::runtime::Runtime::new()?;
    runtime.block_on(async {
        let accounts = Accounts::from_env();
        tokio::spawn(accounts.clone().prepare_until_done());
        tokio::spawn(keep_all(accounts.clone(), feats));
        let mut stop = signal(SignalKind::terminate())?;
        let listener = match TcpListener::bind(("::", port)).await {
            Ok(both) => both,
            Err(_) => TcpListener::bind(("0.0.0.0", port)).await?, // a machine without IPv6
        };
        // Snapshots are small and must leave at once.
        let listener = listener.tap_io(|io| drop(io.set_nodelay(true)));
        thread::Builder::new().name("game".into()).spawn(move || hub.run())?;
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
