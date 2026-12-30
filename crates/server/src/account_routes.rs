//! What the page asks about accounts, and how a browser stays signed in.
use crate::accounts::{Accounts, Guest, No, Opened, SESSION_DAYS};
use crate::crowd::is_game;
use axum::extract::{Request, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{Value, json};

const COOKIE: &str = "session";

#[derive(Deserialize)]
struct Asked {
    #[serde(default)]
    email: String,
    #[serde(default)]
    code: String,
    #[serde(default)]
    name: String,
}

impl IntoResponse for No {
    fn into_response(self) -> Response {
        let status = match self {
            Self::Closed => StatusCode::SERVICE_UNAVAILABLE,
            Self::Wait => StatusCode::TOO_MANY_REQUESTS,
            Self::Taken => StatusCode::CONFLICT,
            Self::SignedOut => StatusCode::UNAUTHORIZED,
            Self::Name | Self::Email | Self::Code => StatusCode::UNPROCESSABLE_ENTITY,
        };
        (status, NO_STORE, Json(json!({ "no": self.key() }))).into_response()
    }
}

const NO_STORE: [(header::HeaderName, &str); 1] = [(header::CACHE_CONTROL, "no-store")];

/// Posts are JSON, which another website cannot send without being allowed to, and the cookie does not follow it either.
pub fn router(accounts: Accounts) -> Router {
    Router::new()
        .route("/account", get(show))
        .route("/account/code", post(code))
        .route("/account/open", post(open))
        .route("/account/rename", post(rename))
        .route("/account/out", post(out))
        .route("/account/delete", post(delete))
        .route("/leaderboards", get(leaderboards))
        .with_state(accounts)
}

/// The secret of this browser, if it has one.
fn token(headers: &HeaderMap) -> Option<&str> {
    let cookies = headers.get_all(header::COOKIE).iter().filter_map(|v| v.to_str().ok()).flat_map(|v| v.split(';'));
    cookies.filter_map(|c| c.trim().split_once('=')).find(|(name, _)| *name == COOKIE).map(|(_, value)| value)
}

fn cookie(headers: &HeaderMap, token: &str, days: i32) -> [(header::HeaderName, String); 2] {
    let secure = if headers.get("x-forwarded-proto").is_some_and(|p| p == "https") { "; Secure" } else { "" };
    let value = format!("{COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={}{secure}", i64::from(days) * 86400);
    [(header::SET_COOKIE, value), (header::CACHE_CONTROL, "no-store".into())]
}

async fn show(State(accounts): State<Accounts>, headers: HeaderMap) -> Response {
    let about = |name: Option<&str>, progress: Value| Json(json!({ "on": accounts.is_open(), "name": name, "done": progress }));
    match (token(&headers), accounts.who(token(&headers)).await) {
        (Some(token), Guest::Signed(account)) => {
            let _ = accounts.keep_session(token).await; // not kept: it will be next time
            (
                cookie(&headers, token, SESSION_DAYS),
                about(Some(&account.name), accounts.progress(account.id).await.unwrap_or_default()),
            )
                .into_response()
        }
        _ => (NO_STORE, about(None, Value::Null)).into_response(),
    }
}

async fn code(State(accounts): State<Accounts>, headers: HeaderMap, Json(asked): Json<Asked>) -> Result<Json<Value>, No> {
    // Railway writes this header itself, whatever the browser sent.
    let from = headers.get("x-real-ip").and_then(|v| v.to_str().ok()).unwrap_or("here");
    accounts.send_code(&asked.email, from).await?;
    Ok(Json(json!({ "ok": true })))
}

async fn open(State(accounts): State<Accounts>, headers: HeaderMap, Json(asked): Json<Asked>) -> Result<Response, No> {
    let Opened { token, account } = accounts.open_session(&asked.email, &asked.code, &asked.name).await?;
    Ok((cookie(&headers, &token, SESSION_DAYS), Json(json!({ "name": account.name }))).into_response())
}

async fn rename(State(accounts): State<Accounts>, headers: HeaderMap, Json(asked): Json<Asked>) -> Result<Json<Value>, No> {
    let account = accounts.rename(token(&headers), &asked.name).await?;
    Ok(Json(json!({ "name": account.name })))
}

async fn out(State(accounts): State<Accounts>, headers: HeaderMap) -> Result<Response, No> {
    if let Some(token) = token(&headers) {
        accounts.close_session(token).await?;
    }
    Ok((cookie(&headers, "", 0), Json(json!({ "ok": true }))).into_response())
}

async fn delete(State(accounts): State<Accounts>, headers: HeaderMap) -> Result<Response, No> {
    accounts.delete(token(&headers)).await?;
    Ok((cookie(&headers, "", 0), Json(json!({ "ok": true }))).into_response())
}

/// The same for everyone, so a copy may serve many.
async fn leaderboards(State(accounts): State<Accounts>) -> Result<Response, No> {
    let boards = accounts.leaderboards().await?;
    Ok(([(header::CACHE_CONTROL, "public, max-age=15")], Json(boards)).into_response())
}

/// Tells the two ways into a game who is there, from the cookie of the page.
pub async fn identify(State(accounts): State<Accounts>, mut req: Request, next: Next) -> Response {
    if !is_game(req.uri().path()) {
        return next.run(req).await;
    }
    let guest = accounts.who(token(req.headers())).await;
    let names = accounts.clone();
    let asked = guest.clone();
    let name = move |name: &str| names.name_for(&asked, name).map_err(|no| no.key());
    req.extensions_mut().insert(play_server::Visitor::new(guest.account(), name));
    next.run(req).await
}
