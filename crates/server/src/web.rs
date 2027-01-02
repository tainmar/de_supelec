//! Every address the server answers.
use crate::account_routes::{self, identify};
use crate::accounts::Accounts;
use crate::connection::{self, MAX_MESSAGE, MAX_WRITTEN};
use crate::crowd::{Crowd, admit};
use crate::files::Files;
use crate::hub::Hub;
use crate::telemetry;
use axum::Router;
use axum::extract::ws::WebSocketUpgrade;
use axum::extract::{ConnectInfo, Extension, Query, Request, State};
use axum::http::{HeaderMap, Method, StatusCode, header};
use axum::middleware::{from_fn, from_fn_with_state};
use axum::response::{IntoResponse, Response};
use axum::routing::{any, get};
use football_server::Football;
use play_server::{Held, Visitor};
use relay_server::Relay;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;

pub struct Site {
    pub hub: Arc<Hub>,
    pub football: Football,
    pub relay: Relay,
    pub files: Arc<Files>,
    pub root: PathBuf,
}

const FRESH: [(header::HeaderName, &str); 1] = [(header::CACHE_CONTROL, "no-store")];

pub fn router(site: Arc<Site>, accounts: Accounts) -> Router {
    let crowd = Crowd::default();
    let (football, relay) = (site.football.clone(), site.relay.clone());
    site.hub.reserve_with(move |game| match game {
        "football" => football.reserve(),
        "relais" => relay.reserve(),
        _ => None,
    });
    Router::new()
        .route("/health", any(health))
        .route("/rooms", any(async |State(s): State<Arc<Site>>| (FRESH, axum::Json(s.hub.listed()))))
        .route("/room", any(room))
        .route("/ws", get(enter))
        .route("/local-models.bin", get(local_models))
        .fallback(file)
        .with_state(site.clone())
        .merge(play_server::router(site.football.clone()))
        .merge(play_server::router(site.relay.clone()))
        .merge(account_routes::router(accounts.clone()))
        .layer(from_fn_with_state(accounts, identify))
        .layer(Extension(crowd.clone()))
        .layer(from_fn_with_state(crowd, admit))
        .layer(from_fn(telemetry::trace))
}

async fn health(State(site): State<Arc<Site>>, Extension(crowd): Extension<Crowd>) -> axum::Json<Value> {
    let mut all = site.hub.health(site.football.matches() + site.relay.matches());
    all["connections"] = crowd.len().into();
    all["addresses"] = crowd.addresses().into();
    all["version"] = site.files.version.as_str().into();
    axum::Json(all)
}

/// Which map to load before joining.
async fn room(
    State(site): State<Arc<Site>>,
    query: Result<Query<HashMap<String, String>>, axum::extract::rejection::QueryRejection>,
) -> Response {
    let map = query.ok().and_then(|q| site.hub.map_of(q.get("code")?));
    let status = if map.is_some() { StatusCode::OK } else { StatusCode::NOT_FOUND };
    (status, FRESH, axum::Json::<Value>(json!({ "map": map }))).into_response()
}

async fn enter(
    State(site): State<Arc<Site>>,
    Extension(visitor): Extension<Visitor>,
    Extension(place): Extension<Held>,
    headers: HeaderMap,
    upgrade: WebSocketUpgrade,
) -> Response {
    let hub = site.hub.clone();
    upgrade
        .max_message_size(MAX_MESSAGE)
        .max_frame_size(MAX_MESSAGE)
        .max_write_buffer_size(MAX_WRITTEN)
        .on_upgrade(async move |socket| connection::serve(socket, hub, visitor, headers, place).await)
}

async fn file(State(site): State<Arc<Site>>, req: Request) -> Response {
    // The request line comes from anyone. This is not a path, but the start of another host.
    if req.uri().path().starts_with("//") {
        return (StatusCode::BAD_REQUEST, [(header::CONNECTION, "close")], "Bad request").into_response();
    }
    if !matches!(*req.method(), Method::GET | Method::HEAD) {
        return StatusCode::METHOD_NOT_ALLOWED.into_response();
    }
    site.files.clone().serve(req.uri().path(), req.method(), req.headers()).await
}

/// Optional personal models stay outside the public files. Only for a direct, same-origin request from this very
/// computer, never a proxied or deployed client.
async fn local_models(State(site): State<Arc<Site>>, ConnectInfo(from): ConnectInfo<SocketAddr>, headers: HeaderMap) -> Response {
    let text = |name: &str| headers.get(name).and_then(|v| v.to_str().ok()).unwrap_or("");
    let host = text("host").to_lowercase();
    let host = host.rsplit_once(':').filter(|(_, port)| port.parse::<u16>().is_ok()).map_or(&*host, |(name, _)| name);
    let direct = !headers.contains_key(header::FORWARDED) && !headers.contains_key("x-forwarded-for");
    let allowed = from.ip().to_canonical().is_loopback()
        && matches!(host, "localhost" | "127.0.0.1" | "[::1]")
        && direct
        && text("sec-fetch-site") == "same-origin";
    let file = if allowed { tokio::fs::read(site.root.join(".local/models.bin")).await.ok() } else { None };
    let Some(file) = file else { return StatusCode::NO_CONTENT.into_response() };
    let headers = [
        (header::CONTENT_TYPE, "application/octet-stream"),
        (header::CACHE_CONTROL, "private, no-store"),
        (header::HeaderName::from_static("cross-origin-resource-policy"), "same-origin"),
    ];
    (headers, file).into_response()
}
