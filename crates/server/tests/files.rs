//! What browsers download.
use axum::body::to_bytes;
use axum::http::{HeaderMap, Method, header};
use server::files::Files;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

#[test]
fn the_version_changes_with_the_code_and_the_maps_and_not_with_a_picture() {
    let root = std::env::temp_dir().join(format!("supelec-files-{}", std::process::id()));
    fs::create_dir_all(root.join("client/render")).unwrap();
    fs::create_dir_all(root.join("maps")).unwrap();
    let version = |changed: &str, words: &str| {
        fs::write(root.join(changed), words).unwrap();
        Files::new(root.clone()).version
    };
    let first = version("client/render/fine.js", "1");
    assert_eq!(first, version("client/render/fine.js", "1"));
    assert_eq!(first, version("client/render/wall.webp", "a picture"));
    let code = version("client/render/fine.js", "2");
    assert_ne!(first, code);
    assert_ne!(code, version("maps/campus.dsm", "a map"));
    fs::remove_dir_all(root).unwrap();
}

/// A page whose code is new must not find the light of the last version in the cache of the browser: they go together.
#[tokio::test]
async fn the_light_is_asked_for_again_and_the_other_pictures_are_kept() {
    let root: PathBuf = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let files = Arc::new(Files::new(root));
    for (url, kept) in [
        ("/client/assets/light/shine.webp", "no-cache"),
        ("/client/main.js", "no-cache"),
        ("/client/assets/icon-180.png", "public, max-age=3600"),
    ] {
        let answer = files.clone().serve(url, &Method::GET, &HeaderMap::new()).await;
        assert_eq!(answer.headers()[header::CACHE_CONTROL], kept, "{url}");
    }
}

/// A browser opens a tab again with the page it had kept: that page must know which version it is.
#[tokio::test]
async fn the_page_tells_the_version_it_came_with() {
    let files = Arc::new(Files::new(Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")));
    let page = files.clone().serve("/", &Method::GET, &HeaderMap::new()).await;
    let words = String::from_utf8(to_bytes(page.into_body(), 1 << 20).await.unwrap().to_vec()).unwrap();
    assert!(
        words.starts_with(&format!("<!doctype html>\n<html data-version=\"{}\" lang=\"fr\">", files.version)),
        "{}",
        &words[..80]
    );
}
