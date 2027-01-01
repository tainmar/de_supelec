//! What a hostile connection can make the server keep in memory, on a real socket.
#![cfg(target_os = "linux")]
use football_server::Football;
use relay_server::Relay;
use server::accounts::Accounts;
use server::files::Files;
use server::hub::Hub;
use server::results::Diary;
use server::web::{Site, router};
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::timeout;

async fn start() -> SocketAddr {
    let root = PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../.."));
    let hub = Arc::new(Hub::new(&root, Diary::new().0).unwrap());
    let site = Arc::new(Site {
        hub,
        football: Football::new(|_| {}),
        relay: Relay::new(|_| {}),
        files: Arc::new(Files::new(root.clone())),
        root,
    });
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let at = listener.local_addr().unwrap();
    let app = router(site, Accounts::from_env()).into_make_service_with_connect_info::<SocketAddr>();
    tokio::spawn(async move { axum::serve(listener, app).await });
    at
}

async fn open(at: SocketAddr, path: &str) -> TcpStream {
    let mut to = TcpStream::connect(at).await.unwrap();
    let hello = format!(
        "GET {path} HTTP/1.1\r\nHost: a\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n"
    );
    to.write_all(hello.as_bytes()).await.unwrap();
    let mut answer = [0; 12];
    to.read_exact(&mut answer).await.unwrap();
    assert_eq!(&answer, b"HTTP/1.1 101");
    to
}

/// Megabytes that this process holds, both ends of the connection included.
fn held() -> f64 {
    let status = std::fs::read_to_string("/proc/self/status").unwrap();
    let line = status.lines().find(|l| l.starts_with("VmRSS")).unwrap();
    line.split_whitespace().nth(1).unwrap().parse::<f64>().unwrap() / 1024.0
}

#[tokio::test(flavor = "multi_thread")]
async fn pings_from_somebody_who_never_reads_do_not_pile_up() {
    let at = start().await;
    // a ping of 125 bytes, masked with zeros
    let ping = [&[0x89, 0x80 | 125, 0, 0, 0, 0][..], &[b'x'; 125]].concat();
    let many = ping.repeat(8000);
    for path in ["/ws", "/foot", "/relais"] {
        let mut to = open(at, path).await;
        if path != "/ws" {
            let play = br#"{"t":"play","name":"x"}"#;
            to.write_all(&[&[0x81, 0x80 | play.len() as u8, 0, 0, 0, 0][..], play].concat()).await.unwrap();
        }
        let before = held();
        // 200 MB, or what it takes of them: it may stop listening
        for _ in 0..200 {
            if !matches!(timeout(Duration::from_secs(1), to.write_all(&many)).await, Ok(Ok(()))) {
                break;
            }
        }
        let more = held() - before;
        assert!(more < 40.0, "{path}: {more:.0} MB");
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn a_frame_announced_too_large_ends_the_connection_at_once() {
    let at = start().await;
    for path in ["/ws", "/foot", "/relais"] {
        let mut to = open(at, path).await;
        let size = 16_u64 << 20;
        to.write_all(&[&[0x82, 0x80 | 127][..], &size.to_be_bytes(), &[0; 4], &[1; 1000]].concat()).await.unwrap();
        let mut rest = vec![];
        let ended = timeout(Duration::from_secs(5), to.read_to_end(&mut rest)).await;
        assert!(ended.is_ok(), "{path} waits for the rest of it");
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn beyond_what_one_may_say_at_once_the_page_knows_what_was_not_heard() {
    let text = |m: &str| [&[0x81, 0x80 | m.len() as u8, 0, 0, 0, 0][..], m.as_bytes()].concat();
    let mut to = open(start().await, "/ws").await;
    to.write_all(&text(r#"{"t":"campus","name":"x"}"#)).await.unwrap();
    let many = [text(r#"{"t":"input"}"#).repeat(2000), text(r#"{"t":"chat","m":"hello","k":7}"#)].concat();
    to.write_all(&many).await.unwrap();
    let (mut got, mut some) = (String::new(), [0; 4096]);
    while !got.contains(r#""t":"heard""#) {
        let n = timeout(Duration::from_secs(5), to.read(&mut some)).await.expect("an answer").unwrap();
        got.push_str(&String::from_utf8_lossy(&some[..n]));
    }
    assert!(got.contains(r#"{"k":7,"no":1,"t":"heard"}"#) || got.contains(r#"{"t":"heard","k":7,"no":1}"#), "{got}");
}
