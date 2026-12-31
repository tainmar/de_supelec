//! What the people cost the server, with 24 visitors around the campus. cargo test --release -p server --test cost -- --ignored --nocapture
mod common;
use common::{Drive, join, room};
use std::time::Instant;

#[test]
#[ignore = "a measure, for a machine that does nothing else"]
fn what_the_people_cost_with_24_visitors() {
    let mut r = room("campus");
    let ears: Vec<_> = (0..24).map(|i| join(&mut r, &format!("V{i}"))).collect();
    let mut times = vec![];
    for _ in 0..1320 {
        let from = Instant::now();
        r.steps(64);
        times.push(from.elapsed().as_secs_f64() * 1000.0);
        for (_, ear) in &ears {
            ear.forget();
        }
    }
    let n = times.len();
    let mean = times.iter().sum::<f64>() / n as f64;
    times.sort_by(f64::total_cmp);
    println!(
        "{:.2} ms of work per second on average, {:.2} at most; {} people",
        mean,
        times[n - 1],
        r.campus.as_ref().unwrap().people.all.len()
    );
}
