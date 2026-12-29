//! The only emails the game sends: codes to sign in, through Resend.
use serde_json::json;
use std::env;
use std::sync::{Arc, Mutex};
use std::time::Duration;

pub enum Mailer {
    Resend {
        http: reqwest::Client,
        key: String,
        /// "Name <address>", on a domain that Resend knows
        from: String,
    },
    /// on the terminal, for local runs
    Printed,
    /// for tests: (address, code)
    Kept(Arc<Mutex<Vec<(String, String)>>>),
}

impl Mailer {
    pub fn from_env() -> Option<Self> {
        let set = |name: &str| env::var(name).ok().filter(|v| !v.is_empty());
        let (key, from) = (set("RESEND_API_KEY")?, set("EMAIL_FROM")?);
        let http = reqwest::Client::builder().timeout(Duration::from_secs(10)).build();
        Some(Self::Resend { http: http.inspect_err(|e| eprintln!("no emails: {e}")).ok()?, key, from })
    }

    pub async fn send_code(&self, to: &str, code: &str) -> Result<(), String> {
        match self {
            Self::Printed => println!("code for {to}: {code}"),
            Self::Kept(sent) => sent.lock().map_err(|e| e.to_string())?.push((to.into(), code.into())),
            Self::Resend { http, key, from } => {
                let request = http.post("https://api.resend.com/emails").bearer_auth(key).json(&message(from, to, code));
                let answer = request.send().await.map_err(|e| e.to_string())?;
                if !answer.status().is_success() {
                    // says what is wrong with the domain or the key; never holds the code
                    return Err(format!("Resend answered {}: {}", answer.status(), answer.text().await.unwrap_or_default()));
                }
            }
        }
        Ok(())
    }
}

fn message(from: &str, to: &str, code: &str) -> serde_json::Value {
    let (a, b) = code.split_at(3);
    let text = format!(
        "Ton code : {a} {b}\n\nTape-le dans le jeu pour confirmer ton pseudo. Il marche pendant 10 minutes, une seule fois.\n\n\
         Si tu n’as rien demandé, ignore cet e-mail : sans le code, il ne se passe rien.\n"
    );
    let html = format!(
        "<div style=\"font:16px/1.5 system-ui,sans-serif;color:#1b1e24;max-width:420px\"><p>Ton code :</p>\
         <p style=\"font-size:32px;font-weight:700;letter-spacing:4px;margin:0\">{a} {b}</p>\
         <p>Tape-le dans le jeu pour confirmer ton pseudo. Il marche pendant 10 minutes, une seule fois.</p>\
         <p style=\"color:#6b7280;font-size:14px\">Si tu n’as rien demandé, ignore cet e-mail : sans le code, il ne se passe rien.</p></div>"
    );
    json!({ "from": from, "to": [to], "subject": format!("{a} {b} : ton code pour de_supelec"), "text": text, "html": html })
}
