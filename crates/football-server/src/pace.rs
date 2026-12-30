//! Whether a browser follows what is sent to it.
use axum::extract::ws::Message;
use std::collections::VecDeque;
use std::time::Duration;
use tokio::time::Instant;

const MARK_EVERY: Duration = Duration::from_millis(50);
/// How late the picture may be, besides the time that an answer takes on this network.
const LATE: Duration = Duration::from_millis(250);
/// A phone that loads the campus may read nothing for 40 s. After this long, nobody is there any more.
pub const GONE: Duration = Duration::from_secs(60);

/// What leaves the server may still wait for seconds in the network of a slow phone, where it cannot be taken back. So a
/// numbered ping follows it now and then: the answer says that everything before it was read.
pub struct Pace {
    number: u32,
    marked: Option<Instant>,
    /// pings without an answer, from the oldest
    unread: VecDeque<(u32, Instant)>,
    /// when the last answers came
    answers: VecDeque<Instant>,
    /// the shortest time an answer took
    trip: Duration,
}

impl Default for Pace {
    fn default() -> Self {
        let trip = Duration::from_secs(1);
        Self { number: 0, marked: None, unread: VecDeque::new(), answers: VecDeque::new(), trip }
    }
}

impl Pace {
    /// The ping to send after a message, if it is time for one.
    pub fn mark(&mut self) -> Option<Message> {
        self.marked.is_none_or(|at| at.elapsed() >= MARK_EVERY).then(|| self.ping())
    }

    pub fn ping(&mut self) -> Message {
        let now = Instant::now();
        self.marked = Some(now);
        self.number = self.number.wrapping_add(1);
        self.unread.push_back((self.number, now));
        Message::Ping(self.number.to_le_bytes().to_vec().into())
    }

    /// ping: what the answer brings back. Of several pings, a browser may answer the last one only.
    pub fn answered(&mut self, ping: &[u8]) {
        let now = Instant::now();
        let Some(last) = self.unread.iter().position(|(number, _)| number.to_le_bytes() == ping) else { return };
        for (_, sent) in self.unread.drain(..=last) {
            self.trip = self.trip.min(now - sent);
            self.answers.push_back(now);
        }
        let moment = self.trip + LATE;
        self.answers.retain(|at| now - *at < moment);
    }

    /// More waits for them than they have read in the last moment. Positions sent now would be old when they arrive: better
    /// send the next ones instead, a little later.
    pub fn is_late(&self) -> bool {
        let moment = self.trip + LATE;
        let read = self.answers.iter().filter(|at| at.elapsed() < moment).count();
        self.unread.len() > read.max(1)
    }

    /// Slow is not gone: as long as they read on, however little, they stay.
    pub fn is_gone(&self) -> bool {
        self.unread.front().is_some_and(|(_, sent)| sent.elapsed() > GONE)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::time::sleep;

    /// Something to send 32 times a second for a minute, to a browser that reads so many of them a second, on a network where
    /// it takes so long to go there and back. How many were sent, and how late the last ones were read.
    async fn minute(per_second: f64, trip: Duration) -> (usize, Duration) {
        let mut pace = Pace::default();
        let (mut sent, mut late) = (0, Duration::ZERO);
        let mut answers: VecDeque<(Instant, axum::body::Bytes)> = VecDeque::new();
        let mut free = Instant::now(); // when the browser is done with what it has
        for n in 0..32 * 60 {
            sleep(Duration::from_millis(if n % 4 == 0 { 32 } else { 31 })).await;
            while answers.front().is_some_and(|(at, _)| *at <= Instant::now()) {
                pace.answered(&answers.pop_front().unwrap().1);
            }
            if pace.is_late() {
                continue;
            }
            sent += 1;
            free = free.max(Instant::now()) + Duration::from_secs_f64(1.0 / per_second);
            late = late.max(free - Instant::now());
            if let Some(Message::Ping(ping)) = pace.mark() {
                answers.push_back((free + trip, ping));
            }
        }
        (sent, late)
    }

    #[tokio::test(start_paused = true)]
    async fn who_reads_everything_gets_everything_even_from_far_away() {
        for trip in [0, 50, 200, 500, 900] {
            let (sent, _) = minute(1000.0, Duration::from_millis(trip)).await;
            assert!(sent > 32 * 55, "{trip} ms: {sent}"); // all but the first moments
        }
    }

    #[tokio::test(start_paused = true)]
    async fn who_reads_slowly_gets_what_they_can_read_and_soon() {
        for (per_second, trip) in [(20.0, 50), (10.0, 50), (10.0, 400), (4.0, 100)] {
            let (sent, late) = minute(per_second, Duration::from_millis(trip)).await;
            assert!(sent as f64 > per_second * 60.0 * 0.9, "{per_second} a second: {sent}");
            assert!(late < Duration::from_secs(2), "{per_second} a second: {late:?}");
        }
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
