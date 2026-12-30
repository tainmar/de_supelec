//! How many connections the server holds, so that one visitor cannot take the place of all the others.
use crate::hub::lock;
use axum::extract::{Request, State};
use axum::http::{HeaderMap, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use play_server::{Game, Held};
use std::collections::HashMap;
use std::net::{IpAddr, Ipv6Addr};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const MOST: usize = 2000;
const MOST_FROM_ONE: usize = 100; // a whole residence may share one address
/// Arrivals of one address: everybody at once after a restart of the server, then one per second.
const BURST: f64 = 100.0;
const PER_SECOND: f64 = 1.0;
const REMEMBERED: usize = 10_000; // addresses, before those that came long ago are forgotten
const SAID_AGAIN: Duration = Duration::from_secs(10);

/// Connections by address. Cloning it shares them.
#[derive(Clone, Default)]
pub struct Crowd(Arc<Mutex<Everybody>>);

#[derive(Default)]
struct Everybody {
    /// None: those whose address nobody gave, see address()
    by: HashMap<Option<IpAddr>, Visitors>,
    refused: usize,
    said: Option<Instant>,
}

struct Visitors {
    here: usize,
    arrivals: f64,
    last: Instant,
}

/// The place of one connection, given back when dropped.
struct Place {
    crowd: Crowd,
    from: Option<IpAddr>,
}

impl Everybody {
    fn here(&self) -> usize {
        self.by.values().map(|v| v.here).sum()
    }
}

impl Crowd {
    pub fn len(&self) -> usize {
        lock(&self.0).here()
    }
    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }
    /// How many addresses the connections come from. With visitors on several networks and only one address here, Railway
    /// no longer says who comes: they would soon all share the places of one.
    pub fn addresses(&self) -> usize {
        lock(&self.0).by.iter().filter(|(from, v)| from.is_some() && v.here > 0).count()
    }

    /// None when there are too many already. from: None when nobody knows.
    pub fn enter(&self, from: Option<IpAddr>) -> Option<Held> {
        self.enter_at(from, Instant::now())
    }

    fn enter_at(&self, from: Option<IpAddr>, now: Instant) -> Option<Held> {
        let from = from.map(visitor);
        let mut all = lock(&self.0);
        let total = all.here();
        if all.by.len() >= REMEMBERED {
            all.by.retain(|_, v| v.here > 0 || v.arrivals_at(now) < BURST);
        }
        let v = all.by.entry(from).or_insert(Visitors { here: 0, arrivals: BURST, last: now });
        v.arrivals = v.arrivals_at(now);
        v.last = now;
        if total >= MOST || from.is_some() && (v.here >= MOST_FROM_ONE || v.arrivals < 1.0) {
            let here = v.here;
            all.refused += 1;
            if all.said.is_none_or(|t| now.duration_since(t) >= SAID_AGAIN) {
                all.said = Some(now);
                eprintln!(
                    "connections refused: {}; {here} open from that address, {total} in all",
                    std::mem::take(&mut all.refused)
                );
            }
            return None;
        }
        v.here += 1;
        v.arrivals = (v.arrivals - 1.0).max(0.0);
        Some(Arc::new(Place { crowd: self.clone(), from }))
    }
}

impl Visitors {
    fn arrivals_at(&self, now: Instant) -> f64 {
        (self.arrivals + now.duration_since(self.last).as_secs_f64() * PER_SECOND).min(BURST)
    }
}

impl Drop for Place {
    fn drop(&mut self) {
        if let Some(v) = lock(&self.crowd.0).by.get_mut(&self.from) {
            v.here -= 1;
        }
    }
}

/// One subscriber has at least 2^64 addresses in IPv6: the first half says who it is.
fn visitor(from: IpAddr) -> IpAddr {
    match from.to_canonical() {
        IpAddr::V6(ip) => Ipv6Addr::from_bits(ip.to_bits() >> 64 << 64).into(),
        ip => ip,
    }
}

/// Railway writes the address of the visitor in X-Real-IP, over whatever they wrote there themselves. Without it, this is
/// the computer of a developer, or all the visitors come from the proxy: they are only counted all together.
fn address(headers: &HeaderMap) -> Option<IpAddr> {
    let ip = headers.get("x-real-ip")?.to_str().ok()?.trim().parse::<IpAddr>().ok()?;
    Some(ip).filter(|ip| !ip.to_canonical().is_loopback())
}

/// Whether a path is that of a game: a connection that lasts, for the campus and the matches or for a mini-game.
pub fn is_game(path: &str) -> bool {
    path == "/ws" || GAMES.contains(&path)
}
const GAMES: [&str; 2] = [<football_server::Pitch as Game>::PATH, <relay_server::Table as Game>::PATH];

/// Leaves the place in the request, for whoever keeps the connection.
pub async fn admit(State(crowd): State<Crowd>, mut req: Request, next: Next) -> Response {
    if is_game(req.uri().path()) {
        let Some(place) = crowd.enter(address(req.headers())) else {
            return (StatusCode::SERVICE_UNAVAILABLE, "Too many connections").into_response();
        };
        req.extensions_mut().insert(place);
    }
    next.run(req).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fill(crowd: &Crowd, from: Option<&str>) -> Vec<Held> {
        // a minute between two arrivals: only the places count
        let (from, start) = (from.map(|ip| ip.parse().unwrap()), Instant::now());
        (0..5000).map_while(|i| crowd.enter_at(from, start + Duration::from_secs(60 * i))).collect()
    }

    #[test]
    fn one_address_never_takes_every_place_and_gives_its_own_back() {
        let crowd = Crowd::default();
        let enter = |from: &str| crowd.enter(Some(from.parse().unwrap()));
        let one = fill(&crowd, Some("203.0.113.7"));
        assert_eq!(one.len(), MOST_FROM_ONE);
        assert!(enter("::ffff:203.0.113.7").is_none(), "the same, written otherwise");
        let other = enter("203.0.113.8");
        assert!(other.is_some());
        // a subscriber who changes address within their own network
        let six = fill(&crowd, Some("2001:db8:1:2::1"));
        assert_eq!(six.len(), MOST_FROM_ONE);
        assert!(enter("2001:db8:1:2:ffff::9").is_none());
        assert_eq!(crowd.addresses(), 3);
        assert!(enter("2001:db8:1:3::1").is_some());
        drop((one, six, other));
        assert!(crowd.is_empty());
        assert_eq!(crowd.addresses(), 0);
    }

    #[test]
    fn without_an_address_only_the_total_counts() {
        let crowd = Crowd::default();
        let all = fill(&crowd, None);
        assert_eq!(all.len(), MOST, "the site is not reduced to the places of one visitor");
        assert_eq!(crowd.addresses(), 0);
        assert!(crowd.enter(Some("203.0.113.7".parse().unwrap())).is_none(), "full");
    }

    #[test]
    fn coming_and_going_is_limited_too_but_not_a_whole_residence_at_once() {
        let (crowd, start) = (Crowd::default(), Instant::now());
        let from = Some("203.0.113.7".parse().unwrap());
        let come =
            |seconds: u64| (0..1000).filter(|_| crowd.enter_at(from, start + Duration::from_secs(seconds)).is_some()).count();
        assert_eq!(come(0), 100);
        assert_eq!(come(0), 0);
        assert_eq!(come(10), 10);
        assert_eq!(come(10_000), 100);
        assert!(crowd.enter_at(Some("203.0.113.8".parse().unwrap()), start).is_some(), "the others are not concerned");
    }

    #[test]
    fn old_addresses_are_forgotten() {
        let (crowd, start) = (Crowd::default(), Instant::now());
        let stays = crowd.enter_at(Some("203.0.113.7".parse().unwrap()), start);
        for i in 0..3 * REMEMBERED as u32 {
            let from = IpAddr::V4((0x0a00_0000 + i).into());
            assert!(crowd.enter_at(Some(from), start + Duration::from_millis(u64::from(i))).is_some());
        }
        let kept = lock(&crowd.0).by.len();
        assert!(kept < 2 * REMEMBERED, "{kept}");
        assert_eq!(crowd.len(), 1);
        drop(stays);
        assert!(crowd.is_empty());
    }

    #[test]
    fn the_address_is_the_one_railway_gives_and_never_this_computer() {
        let of = |value: &str| {
            address(&[("x-real-ip".parse().unwrap(), value.parse().unwrap())].into_iter().collect()).map(|ip| ip.to_string())
        };
        assert_eq!(of("203.0.113.7").as_deref(), Some("203.0.113.7"));
        for nobody in ["127.0.0.1", "::1", "::ffff:127.0.0.1", "nonsense", ""] {
            assert_eq!(of(nobody), None, "{nobody}");
        }
        assert_eq!(address(&HeaderMap::new()), None);
    }
}
