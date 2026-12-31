//! What browsers download: the page, its code, the maps, the models.
use axum::body::Body;
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, header};
use axum::response::{IntoResponse, Response};
use flate2::Compression;
use flate2::read::{GzDecoder, GzEncoder};
use sim::maps::MAPS;
use std::collections::HashMap;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::SystemTime;

/// Folders open to everyone, and nothing else is.
const OPEN: [&str; 3] = ["client", "shared", "vendor"];
const POLICY: &str = "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data: blob:; \
                      style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; \
                      frame-src https://www.youtube-nocookie.com";

struct File {
    modified: SystemTime,
    kind: &'static str,
    etag: HeaderValue,
    raw: axum::body::Bytes,
    gzip: Option<axum::body::Bytes>,
}

/// One lock for each file: whoever asks for it while it is being compressed waits, instead of doing it again.
type Slot = Arc<Mutex<Option<Arc<File>>>>;

pub struct Files {
    /// Changes with what browsers run: a page opened before a deployment knows that it is old.
    pub version: String,
    root: PathBuf,
    cache: Mutex<HashMap<PathBuf, Slot>>,
}

fn kind(extension: &str) -> &'static str {
    match extension {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "webmanifest" => "application/manifest+json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "jpg" => "image/jpeg",
        "webp" => "image/webp",
        "ktx2" => "image/ktx2",
        "glb" => "model/gltf-binary",
        "wasm" => "application/wasm",
        "wav" => "audio/wav",
        _ => "application/octet-stream",
    }
}

fn read(path: &Path, modified: SystemTime, version: &str) -> io::Result<File> {
    let extension = path.extension().and_then(|e| e.to_str()).unwrap_or("");
    let mut raw = std::fs::read(path)?;
    if extension == "html" {
        // a browser that opens a tab again takes the page from its own cache: the page tells which one it is, see client/version.js
        raw = String::from_utf8_lossy(&raw).replacen("<html ", &format!("<html data-version=\"{version}\" "), 1).into_bytes();
    }
    let mut gzip = None;
    match extension {
        "gz" => {
            let mut plain = vec![];
            GzDecoder::new(&raw[..]).read_to_end(&mut plain)?;
            gzip = Some(std::mem::replace(&mut raw, plain));
        }
        "jpg" | "png" | "webp" => {}
        _ => {
            let mut small = vec![];
            GzEncoder::new(&raw[..], Compression::best()).read_to_end(&mut small)?;
            gzip = Some(small);
        }
    }
    let mut hash = DefaultHasher::new();
    raw.hash(&mut hash);
    let etag = HeaderValue::from_str(&format!("\"{:016x}\"", hash.finish())).map_err(io::Error::other)?;
    Ok(File { modified, kind: kind(extension), etag, raw: raw.into(), gzip: gzip.map(Into::into) })
}

/// The code and the maps. A page whose pictures alone have changed still understands the server.
fn version(root: &Path) -> String {
    let (mut folders, mut files) = (["client", "shared", "maps"].map(|f| root.join(f)).to_vec(), vec![]);
    while let Some(folder) = folders.pop() {
        for path in std::fs::read_dir(folder).into_iter().flatten().flatten().map(|e| e.path()) {
            match path.extension().and_then(|e| e.to_str()) {
                Some("js" | "css" | "html" | "wasm" | "dsm") => files.push(path),
                _ if path.is_dir() => folders.push(path),
                _ => {}
            }
        }
    }
    files.sort();
    let mut hash = DefaultHasher::new();
    for path in files {
        path.strip_prefix(root).ok().hash(&mut hash);
        std::fs::read(&path).ok().hash(&mut hash);
    }
    format!("{:016x}", hash.finish())
}

impl Files {
    pub fn new(root: PathBuf) -> Self {
        Self { version: version(&root), root, cache: Mutex::default() }
    }

    pub fn path(&self, url: &str) -> Option<PathBuf> {
        let map = |file: &str| MAPS.iter().any(|m| m.file == file);
        match url {
            "/" => return Some(self.root.join("client/index.html")),
            "/weapons.bin" => return Some(self.root.join("models/weapons.bin.gz")),
            _ => {}
        }
        if let Some(file) = url.strip_prefix("/maps/") {
            // the light of the campus is apart: most of the time, nobody needs it
            return file
                .strip_suffix(".dsm")
                .or(file.strip_suffix(".light"))
                .filter(|f| map(f))
                .map(|_| self.root.join("maps").join(file));
        }
        let parts: Vec<&str> = url.strip_prefix('/')?.split('/').collect();
        let plain = |p: &&str| !p.is_empty() && !p.starts_with('.') && !p.contains(['\\', ':', '%', '\0']);
        (parts.len() > 1 && OPEN.contains(&parts[0]) && parts.iter().all(plain)).then(|| self.root.join(parts.join("/")))
    }

    /// Reads and compresses at the first request, and again when the file has changed. Slow: not for the async threads.
    fn load(&self, path: PathBuf) -> Option<Arc<File>> {
        let about = std::fs::metadata(&path).ok().filter(|m| m.is_file())?;
        let modified = about.modified().ok()?;
        let slot = self.cache.lock().unwrap_or_else(PoisonError::into_inner).entry(path.clone()).or_default().clone();
        let mut slot = slot.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(file) = slot.as_ref().filter(|f| f.modified == modified) {
            return Some(file.clone());
        }
        let file = Arc::new(read(&path, modified, &self.version).inspect_err(|e| eprintln!("{}: {e}", path.display())).ok()?);
        *slot = Some(file.clone());
        Some(file)
    }

    /// Compresses the maps before anybody asks: they are the longest.
    pub fn warm_up(&self) {
        for map in &MAPS {
            self.load(self.root.join(format!("maps/{}.dsm", map.file)));
        }
    }

    pub async fn serve(self: Arc<Self>, url: &str, method: &Method, headers: &HeaderMap) -> Response {
        let missing = || (StatusCode::NOT_FOUND, "Not found").into_response();
        let Some(path) = self.path(url) else { return missing() };
        let Ok(Some(file)) = tokio::task::spawn_blocking(move || self.load(path)).await else { return missing() };
        let mut res = Response::new(Body::empty());
        let out = res.headers_mut();
        // code always revalidates (ETag -> 304), and so does the light, which goes with it: see fine-print.js;
        // heavy assets that hardly change may be cached for an hour
        let heavy = [".jpg", ".png", ".webp", ".ktx2", ".glb", ".wav"].iter().any(|e| url.ends_with(e))
            && !url.starts_with("/client/assets/light/");
        let cache = if heavy { "public, max-age=3600" } else { "no-cache" };
        out.insert(header::CONTENT_TYPE, HeaderValue::from_static(file.kind));
        out.insert(header::ETAG, file.etag.clone());
        out.insert(header::CACHE_CONTROL, HeaderValue::from_static(cache));
        out.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
        if url == "/" {
            out.insert(header::CONTENT_SECURITY_POLICY, HeaderValue::from_static(POLICY));
        }
        if headers.get(header::IF_NONE_MATCH) == Some(&file.etag) {
            *res.status_mut() = StatusCode::NOT_MODIFIED;
            return res;
        }
        let accepts = headers.get(header::ACCEPT_ENCODING).and_then(|v| v.to_str().ok()).is_some_and(|v| v.contains("gzip"));
        let body = match &file.gzip {
            Some(gzip) if accepts => {
                out.insert(header::CONTENT_ENCODING, HeaderValue::from_static("gzip"));
                gzip
            }
            _ => &file.raw,
        };
        out.insert(header::CONTENT_LENGTH, HeaderValue::from(body.len()));
        out.insert(header::VARY, HeaderValue::from_static("accept-encoding"));
        if method != Method::HEAD {
            *res.body_mut() = Body::from(body.clone());
        }
        res
    }
}
