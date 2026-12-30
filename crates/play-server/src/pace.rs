//! Whether a browser follows what is sent to it.
use axum::extract::ws::Message;
use std::collections::VecDeque;
use std::time::Duration;
use tokio::time::Instant;

const MARK_EVERY: Duration = Duration::from_millis(50);
/// How late the picture may be, besides the time that an answer takes on this network.
const LATE: Duration = Duration::from_millis(250);
/// Longer than that is a browser that was busy, not a network.
const LONGEST: Duration = Duration::from_secs(2);
/// How long a network may seem slower than it was before one measures it again, at first, and at most when nothing changes.
const DOUBT: [Duration; 2] = [Duration::from_secs(2), Duration::from_secs(32)];
/// A phone that loads the campus may read nothing for 40 s. After this long, nobody is there any more.
pub const GONE: Duration = Duration::from_secs(60);

/// What leaves the server may still wait for seconds in the network of a slow phone, where it cannot be taken back. So a
/// numbered ping follows it now and then: the answer says that everything before it was read.
pub struct Pace {
    number: u32,
    marked: Option<Instant>,
    /// pings without an answer, from the oldest
    unread: VecDeque<Ping>,
    /// when the last answers came
    answers: VecDeque<Instant>,
    /// what an answer takes when nothing waits on the way
    trip: Duration,
    measured: bool,
    /// when it was last seen to be so
    sure: Instant,
    doubt: Duration,
    /// nothing more is sent until everything is read: the next answer then measures the network alone
    emptying: bool,
}

struct Ping {
    number: u32,
    sent: Instant,
    /// nothing was on its way before it
    alone: bool,
}

impl Default for Pace {
    fn default() -> Self {
        let trip = Duration::from_secs(1);
        let (unread, answers) = (VecDeque::new(), VecDeque::new());
        Self {
            number: 0,
            marked: None,
            unread,
            answers,
            trip,
            measured: false,
            sure: Instant::now(),
            doubt: DOUBT[0],
            emptying: false,
        }
    }
}

impl Pace {
    /// What an answer takes when nothing else waits on the way, there and back. None before the first one.
    pub fn trip(&self) -> Option<Duration> {
        self.measured.then_some(self.trip)
    }

    /// The ping to send after a message, if it is time for one.
    pub fn mark(&mut self) -> Option<Message> {
        self.marked.is_none_or(|at| at.elapsed() >= MARK_EVERY).then(|| self.ping())
    }

    pub fn ping(&mut self) -> Message {
        let now = Instant::now();
        self.marked = Some(now);
        self.number = self.number.wrapping_add(1);
        let alone = self.unread.is_empty();
        self.unread.push_back(Ping { number: self.number, sent: now, alone });
        self.emptying &= !alone;
        Message::Ping(self.number.to_le_bytes().to_vec().into())
    }

    /// ping: what the answer brings back. Of several pings, a browser may answer the last one only.
    pub fn answered(&mut self, ping: &[u8]) {
        let now = Instant::now();
        let Some(last) = self.unread.iter().position(|p| p.number.to_le_bytes() == ping) else { return };
        for Ping { sent, alone, .. } in self.unread.drain(..=last) {
            let took = (now - sent).min(LONGEST);
            if alone {
                // the network itself, even if it takes longer than before: a phone that goes from the wifi to a train
                self.doubt = if took > self.trip + LATE { DOUBT[0] } else { (self.doubt * 2).min(DOUBT[1]) };
                (self.trip, self.sure) = (took, now);
                self.measured = true;
            } else if took <= self.trip + LATE / 2 {
                (self.trip, self.sure) = (self.trip.min(took), now);
                self.measured = true;
            }
            self.answers.push_back(now);
        }
        let moment = self.trip + LATE;
        self.answers.retain(|at| now - *at < moment);
        // further away, or only slow? What waits on the way hides it
        self.emptying |= self.is_late() && now - self.sure > self.doubt;
    }

    /// More waits for them than they have read in the last moment. Positions sent now would be old when they arrive: better
    /// send the next ones instead, a little later.
    pub fn is_late(&self) -> bool {
        let moment = self.trip + LATE;
        let read = self.answers.iter().filter(|at| at.elapsed() < moment).count();
        self.unread.len() > read.max(1) || self.emptying && !self.unread.is_empty()
    }

    /// Slow is not gone: as long as they read on, however little, they stay.
    pub fn is_gone(&self) -> bool {
        self.unread.front().is_some_and(|p| p.sent.elapsed() > GONE)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::time::sleep;

    struct Leg {
        sent: usize,
        /// how late the last ones were read
        late: Duration,
        /// the longest time with nothing sent
        hole: Duration,
    }

    /// Something to send 32 times a second, to a browser that reads so many of them a second. legs: seconds, and how many ms it
    /// takes to go there and back.
    async fn visit(per_second: f64, legs: &[(u64, u64)]) -> Vec<Leg> {
        let mut pace = Pace::default();
        let mut answers: VecDeque<(Instant, axum::body::Bytes)> = VecDeque::new();
        let (mut free, mut last) = (Instant::now(), Instant::now()); // when the browser is done with what it has
        let mut out = vec![];
        for (seconds, trip) in legs {
            let mut leg = Leg { sent: 0, late: Duration::ZERO, hole: Duration::ZERO };
            for n in 0..32 * seconds {
                sleep(Duration::from_millis(if n % 4 == 0 { 32 } else { 31 })).await;
                while answers.front().is_some_and(|(at, _)| *at <= Instant::now()) {
                    pace.answered(&answers.pop_front().unwrap().1);
                }
                if pace.is_late() {
                    continue;
                }
                leg.sent += 1;
                leg.hole = leg.hole.max(last.elapsed());
                last = Instant::now();
                free = free.max(last) + Duration::from_secs_f64(1.0 / per_second);
                leg.late = leg.late.max(free - last);
                if let Some(Message::Ping(ping)) = pace.mark() {
                    let after = answers.back().map_or(free, |(at, _)| *at); // in their order
                    answers.push_back((after.max(free + Duration::from_millis(*trip)), ping));
                }
            }
            out.push(leg);
        }
        out
    }

    #[tokio::test(start_paused = true)]
    async fn who_reads_everything_gets_everything_even_from_far_away() {
        for (trip, first) in [(0, 5), (50, 5), (200, 5), (500, 5), (900, 5), (1200, 10)] {
            let Leg { sent, .. } = visit(1000.0, &[(60, trip)]).await[0];
            assert!(sent > 32 * (60 - first), "{trip} ms: {sent}"); // all but the first moments
        }
    }

    #[tokio::test(start_paused = true)]
    async fn who_reads_slowly_gets_what_they_can_read_and_soon() {
        for (per_second, trip) in [(20.0, 50), (10.0, 50), (10.0, 400), (4.0, 100)] {
            let Leg { sent, late, hole } = visit(per_second, &[(300, trip)]).await[0];
            assert!(sent as f64 > per_second * 300.0 * 0.9, "{per_second} a second: {sent}");
            assert!(late < Duration::from_secs(2), "{per_second} a second: {late:?}");
            assert!(hole < Duration::from_millis(1500), "{per_second} a second: nothing for {hole:?}");
        }
    }

    #[tokio::test(start_paused = true)]
    async fn who_goes_further_away_during_the_visit_soon_gets_everything_again() {
        for far in [200, 450, 600, 900] {
            let legs = visit(1000.0, &[(20, 50), (12, far), (30, far), (12, 50), (30, 50)]).await;
            for (n, seconds) in [(2, 30), (4, 30)] {
                assert!(legs[n].sent >= 32 * seconds * 95 / 100, "{far} ms, part {n}: {}", legs[n].sent);
                assert!(legs[n].hole < Duration::from_millis(400), "{far} ms, part {n}: nothing for {:?}", legs[n].hole);
            }
            assert!(legs[1].hole < Duration::from_millis(far + 500), "{far} ms: nothing for {:?}", legs[1].hole);
        }
        // further and slower
        let legs = visit(10.0, &[(20, 50), (300, 600)]).await;
        assert!(legs[1].late < Duration::from_secs(2) && legs[1].sent > 2500, "{:?} late, {}", legs[1].late, legs[1].sent);
    }

    #[tokio::test(start_paused = true)]
    async fn who_reads_nothing_is_gone_after_a_minute() {
        let mut pace = Pace::default();
        for _ in 0..59 {
            if !pace.is_late() {
                pace.mark();
            }
            sleep(Duration::from_secs(1)).await;
        }
        assert!(pace.is_late() && !pace.is_gone());
        assert_eq!(pace.unread.len(), 2);
        pace.answered(&1_u32.to_le_bytes());
        sleep(Duration::from_millis(1500)).await;
        assert!(!pace.is_gone(), "they have read something");
        pace.answered(b"");
        sleep(Duration::from_secs(1)).await;
        assert!(pace.is_gone(), "nothing more");
        pace.answered(&2_u32.to_le_bytes());
        assert!(!pace.is_late() && !pace.is_gone());
    }
}
