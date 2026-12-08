use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Nummer {
    pub jahr: i32,
    pub laufend: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum NummerFehler {
    Format,
}

impl Nummer {
    pub fn parse(text: &str) -> Result<Nummer, NummerFehler> {
        text.split_once('-')
    }
}

impl fmt::Display for Nummer {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}-{:04}", self.jahr, self.laufend) // {:04}: auf 4 Stellen mit Nullen auffüllen
    }
}
