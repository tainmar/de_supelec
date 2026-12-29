//! The way back to a player's browser, whatever it is made of.

pub trait Link: Send {
    /// Is the connection open?
    fn is_open(&self) -> bool;
    /// Bytes accepted by `send` that have not left yet.
    fn waiting(&self) -> usize;
    fn send(&self, text: String);
    fn close(&self, code: u16, reason: &'static str);
}
