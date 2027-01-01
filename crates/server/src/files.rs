//! What browsers download: the page, its code, the maps, the models.
use axum::body::Body;
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, header};
use axum::response::{IntoResponse, Response};
use flate2::Compression;
use flate2::read::{GzDecoder, GzEncoder};
use sim::maps::MAPS;
use std::collections::{HashMap, HashSet};
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::SystemTime;

/// Folders open to everyone, and nothing else is.
const OPEN: [&str; 4] = ["client", "shared", "places", "vendor"];
/// Where `server --compress` keeps the files in brotli, each under the fingerprint of what it holds. It takes half a minute: done
/// when the server is built, for it sleeps when nobody plays and wakes up with the first visitor.
const SMALL: &str = "bin/small";
const POLICY: &str = "default-src 'self'; connect-src 'self' ws: wss: https://umami-sigma-gray.vercel.app; img-src 'self' data: blob:; \
                      style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval' https://umami-sigma-gray.vercel.app; \
                      frame-src https://www.youtube-nocookie.com";

struct File {
    modified: SystemTime,
    kind: &'static str,
    etag: HeaderValue,
    raw: axum::body::Bytes,
    gzip: Option<axum::body::Bytes>,
    brotli: Option<axum::body::Bytes>,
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
        "mp3" => "audio/mpeg",
        _ => "application/octet-stream",
    }
}

/// The list of the places with the files it imports: a phone asks for one, however many there are.
fn joined(path: &Path, index: &str) -> io::Result<String> {
    let line = |line: &str| {
        let import = line.strip_prefix("import ").and_then(|l| l.strip_suffix("';")?.split_once(" from './"));
        let Some((name, file)) = import else { return Ok(format!("{line}\n")) };
        let place = std::fs::read_to_string(path.with_file_name(file))?;
        Ok(format!("const {name} = {}\n", place.trim().trim_start_matches("export default ")))
    };
    index.lines().map(line).collect()
}

fn read(path: &Path, modified: SystemTime, version: &str, small: &Path) -> io::Result<File> {
    let extension = path.extension().and_then(|e| e.to_str()).unwrap_or("");
    let mut raw = std::fs::read(path)?;
    if path.ends_with("places/index.js") {
        raw = joined(path, &String::from_utf8_lossy(&raw))?.into_bytes();
    }
    if extension == "html" {
        // a browser that opens a tab again takes the page from its own cache: the page tells which one it is, see client/page.js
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
    let print = format!("{:016x}", hash.finish());
    let etag = HeaderValue::from_str(&format!("\"{print}\"")).map_err(io::Error::other)?;
    let brotli = std::fs::read(small.join(print)).ok().map(Into::into);
    Ok(File { modified, kind: kind(extension), etag, raw: raw.into(), gzip: gzip.map(Into::into), brotli })
}

/// Whether a browser says that it reads this compression.
fn accepts(headers: &HeaderMap, coding: &str) -> bool {
    let list = headers.get(header::ACCEPT_ENCODING).and_then(|v| v.to_str().ok()).unwrap_or("");
    list.split(',').any(|one| {
        let mut parts = one.split(';').map(str::trim);
        let refused = |p: &str| {
            p.split_once('=').is_some_and(|(q, much)| q.eq_ignore_ascii_case("q") && much.parse::<f32>().is_ok_and(|m| m == 0.0))
        };
        parts.next().is_some_and(|name| name.eq_ignore_ascii_case(coding)) && !parts.any(refused)
    })
}

fn brotli(raw: &[u8]) -> io::Result<Vec<u8>> {
    let how = brotli::enc::BrotliEncoderParams { quality: 11, lgwin: 24, size_hint: raw.len(), ..Default::default() };
    let mut small = vec![];
    brotli::BrotliCompress(&mut &raw[..], &mut small, &how)?;
    Ok(small)
}

/// Whether this is the brotli of that, whole.
fn whole(small: &[u8], raw: &[u8]) -> bool {
    let mut plain = vec![];
    brotli::BrotliDecompress(&mut &small[..], &mut plain).is_ok() && plain == raw
}

/// Every file under a folder.
fn under(folder: PathBuf) -> Vec<PathBuf> {
    let (mut folders, mut files) = (vec![folder], vec![]);
    while let Some(folder) = folders.pop() {
        for path in std::fs::read_dir(folder).into_iter().flatten().flatten().map(|e| e.path()) {
            if path.is_dir() { folders.push(path) } else { files.push(path) }
        }
    }
    files
}

/// The code and the maps. A page whose pictures alone have changed still understands the server.
fn version(root: &Path) -> String {
    let code = |p: &PathBuf| matches!(p.extension().and_then(|e| e.to_str()), Some("js" | "css" | "html" | "wasm" | "dsm"));
    let mut files: Vec<_> =
        ["client", "shared", "places", "maps"].into_iter().flat_map(|f| under(root.join(f))).filter(code).collect();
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
        let file = Arc::new(
            read(&path, modified, &self.version, &self.root.join(SMALL))
                .inspect_err(|e| eprintln!("{}: {e}", path.display()))
                .ok()?,
        );
        *slot = Some(file.clone());
        Some(file)
    }

    /// Compresses the maps before anybody asks: they are the longest.
    pub fn warm_up(&self) {
        for map in MAPS.iter() {
            self.load(self.root.join(format!("maps/{}.dsm", map.file)));
        }
    }

    /// Makes the brotli of everything browsers ask for but pictures, unless it is there already, and forgets those of files that have
    /// changed.
    /// Returns how many files, and how much they weigh in gzip and in brotli.
    pub fn compress(&self) -> io::Result<(usize, usize, usize)> {
        let small = self.root.join(SMALL);
        std::fs::create_dir_all(&small)?;
        let mut left: Vec<PathBuf> = OPEN.into_iter().flat_map(|f| under(self.root.join(f))).collect();
        left.extend(MAPS.iter().map(|m| self.root.join(format!("maps/{}.dsm", m.file))));
        left.push(self.root.join("models/weapons.bin.gz"));
        // the longest first: the others are done meanwhile
        left.sort_by_key(|p| std::fs::metadata(p).map_or(0, |m| m.len()));
        let (left, done) = (Mutex::new(left), Mutex::new((HashSet::new(), 0, 0)));
        let work = || -> io::Result<()> {
            loop {
                let Some(path) = left.lock().unwrap_or_else(PoisonError::into_inner).pop() else { return Ok(()) };
                let Ok(about) = std::fs::metadata(&path) else { continue };
                let file = read(&path, about.modified()?, &self.version, &small)?;
                let Some(gzip) = file.gzip else { continue }; // pictures
                let print = file.etag.to_str().map_err(io::Error::other)?.trim_matches('"').to_owned();
                // files that hold the same have one brotli, made by whoever comes first
                if !done.lock().unwrap_or_else(PoisonError::into_inner).0.insert(print.clone()) {
                    continue;
                }
                let size = match file.brotli.filter(|b| whole(b, &file.raw)) {
                    Some(there) => there.len(),
                    None => {
                        let made = brotli(&file.raw)?;
                        // under another name first: a server that runs must not read half of it
                        let half = small.join(format!("{print}.half"));
                        std::fs::write(&half, &made)?;
                        std::fs::rename(half, small.join(&print))?;
                        made.len()
                    }
                };
                let mut done = done.lock().unwrap_or_else(PoisonError::into_inner);
                (done.1, done.2) = (done.1 + gzip.len(), done.2 + size);
            }
        };
        std::thread::scope(|s| {
            let hands: Vec<_> = (0..std::thread::available_parallelism().map_or(1, |n| n.get())).map(|_| s.spawn(work)).collect();
            hands.into_iter().try_for_each(|h| h.join().map_err(|_| io::Error::other("a thread stopped"))?)
        })?;
        let (prints, gzip, size) = done.into_inner().unwrap_or_else(PoisonError::into_inner);
        for old in under(small).into_iter().filter(|p| !p.file_name().and_then(|n| n.to_str()).is_some_and(|n| prints.contains(n)))
        {
            std::fs::remove_file(old)?;
        }
        Ok((prints.len(), gzip, size))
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
        out.insert(header::VARY, HeaderValue::from_static("accept-encoding"));
        if url == "/" {
            out.insert(header::CONTENT_SECURITY_POLICY, HeaderValue::from_static(POLICY));
        }
        if headers.get(header::IF_NONE_MATCH) == Some(&file.etag) {
            *res.status_mut() = StatusCode::NOT_MODIFIED;
            return res;
        }
        let body = match (&file.brotli, &file.gzip) {
            (Some(brotli), _) if accepts(headers, "br") => {
                out.insert(header::CONTENT_ENCODING, HeaderValue::from_static("br"));
                brotli
            }
            (_, Some(gzip)) if accepts(headers, "gzip") => {
                out.insert(header::CONTENT_ENCODING, HeaderValue::from_static("gzip"));
                gzip
            }
            _ => &file.raw,
        };
        out.insert(header::CONTENT_LENGTH, HeaderValue::from(body.len()));
        if method != Method::HEAD {
            *res.body_mut() = Body::from(body.clone());
        }
        res
    }
}
