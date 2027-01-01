//! What browsers download.
use axum::body::to_bytes;
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, header};
use server::files::Files;
use std::fs;
use std::io::Read;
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
        ("/places/index.js", "no-cache"),
        ("/client/assets/icon-180.png", "public, max-age=3600"),
    ] {
        let answer = files.clone().serve(url, &Method::GET, &HeaderMap::new()).await;
        assert_eq!(answer.status(), StatusCode::OK, "{url}");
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

/// The list of the places holds all of them: one more place is not one more file for a phone to ask for.
#[tokio::test]
async fn the_places_come_as_one_file() {
    let files = Arc::new(Files::new(Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")));
    let list = files.clone().serve("/places/index.js", &Method::GET, &HeaderMap::new()).await;
    let words = String::from_utf8(to_bytes(list.into_body(), 1 << 20).await.unwrap().to_vec()).unwrap();
    assert!(!words.contains("import "), "{}", &words[..200]);
    for place in sim::site::SITE.iter() {
        let id = place["id"].as_str().unwrap();
        assert!(words.contains(&format!("\nconst {id} = {{")) && words.contains(place["name"].as_str().unwrap()), "{id}");
    }
    assert!(words.trim_end().ends_with("];"));
}

/// `server --compress` runs when the server is built. Whoever reads brotli gets it, the others what they can read, and a file
/// that has changed since never comes out as it was.
#[tokio::test]
async fn each_browser_gets_the_smallest_it_can_read() {
    let root = std::env::temp_dir().join(format!("supelec-small-{}", std::process::id()));
    fs::create_dir_all(root.join("client")).unwrap();
    let words = "one walks on the campus, and the campus is large; ".repeat(400);
    fs::write(root.join("client/main.js"), &words).unwrap();
    fs::write(root.join("client/face.webp"), "a face").unwrap();
    let ask = async |files: &Arc<Files>, url: &str, reads: &'static str| {
        let headers = HeaderMap::from_iter([(header::ACCEPT_ENCODING, HeaderValue::from_static(reads))]);
        let (head, body) = files.clone().serve(url, &Method::GET, &headers).await.into_parts();
        assert_eq!(head.headers[header::VARY], "accept-encoding");
        let coding = head.headers.get(header::CONTENT_ENCODING).map_or("", |v| v.to_str().unwrap()).to_owned();
        let sent = to_bytes(body, 1 << 20).await.unwrap().to_vec();
        let mut plain = vec![];
        match &coding[..] {
            "br" => brotli::BrotliDecompress(&mut &sent[..], &mut plain).unwrap(),
            "gzip" => drop(flate2::read::GzDecoder::new(&sent[..]).read_to_end(&mut plain).unwrap()),
            _ => plain.clone_from(&sent),
        }
        (coding, String::from_utf8(plain).unwrap(), sent.len())
    };
    let all = "gzip, deflate, br, zstd";
    let before = Arc::new(Files::new(root.clone()));
    assert_eq!(ask(&before, "/client/main.js", all).await.0, "gzip", "not compressed yet");
    assert_eq!(before.compress().unwrap().0, 1, "a picture is small already");

    let files = Arc::new(Files::new(root.clone()));
    let (coding, text, small) = ask(&files, "/client/main.js", all).await;
    assert_eq!((&coding[..], text == words), ("br", true));
    for (reads, coding) in [
        ("gzip, deflate", "gzip"),
        ("gzip, br;q=0", "gzip"),
        ("identity", ""),
        ("", ""),
        ("BR;q=1.0, gzip;q=0.5", "br"),
        ("gzip, br;Q=0", "gzip"),
    ] {
        let (given, text, size) = ask(&files, "/client/main.js", reads).await;
        assert_eq!((&given[..], text == words), (coding, true), "{reads}");
        assert!(size >= small);
    }
    assert_eq!(ask(&files, "/client/face.webp", all).await.0, "");

    let new = words.replace("large", "small");
    fs::write(root.join("client/main.js"), &new).unwrap();
    let files = Arc::new(Files::new(root.clone()));
    let (coding, text, _) = ask(&files, "/client/main.js", all).await;
    assert_eq!((&coding[..], text == new), ("gzip", true), "not the brotli of before");
    files.compress().unwrap();
    assert_eq!(fs::read_dir(root.join("bin/small")).unwrap().count(), 1, "the one of before is gone");
    let (coding, text, _) = ask(&Arc::new(Files::new(root.clone())), "/client/main.js", all).await;
    assert_eq!((&coding[..], text == new), ("br", true));

    // one that is damaged is made again
    let made = fs::read_dir(root.join("bin/small")).unwrap().next().unwrap().unwrap().path();
    let whole = fs::read(&made).unwrap();
    for damaged in [&whole[..whole.len() / 2], b"rubbish", b""] {
        fs::write(&made, damaged).unwrap();
        Files::new(root.clone()).compress().unwrap();
        assert_eq!(fs::read(&made).unwrap(), whole);
    }

    // files that hold the same, which several hands take at the same time
    for i in 0..300 {
        for twin in ["a", "b", "c"] {
            fs::write(root.join(format!("client/{twin}{i}.js")), format!("const twin = {i};").repeat(20)).unwrap();
        }
    }
    assert_eq!(Files::new(root.clone()).compress().unwrap().0, 301);
    assert_eq!(fs::read_dir(root.join("bin/small")).unwrap().count(), 301);
    fs::remove_dir_all(root).unwrap();
}
