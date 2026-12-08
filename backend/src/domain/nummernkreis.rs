use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Nummer {
    pub jahr: i32,
    pub laufend: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum NummerFehler {
    Format,
    FalschesJahr{erwartet: i32},
    SchonVergeben{kleinste: Nummer},
    BegruendungFehlt,
}

impl Nummer {
    pub fn parse(text: &str) -> Result<Nummer, NummerFehler> {
        if text.len() != 9 || !text.is_ascii() {return Err(NummerFehler::Format)}

        let jahr_text = &text[0..4];
        if !jahr_text.chars().all(|c| c.is_ascii_digit()){
            return Err(NummerFehler::Format);
        }

        let strich = &text[4..5];
        if strich != "-" {
            return Err(NummerFehler::Format)
        }

        let laufend_text = &text[5..9];
        if !laufend_text.chars().all(|c| c.is_ascii_digit()){
            return Err(NummerFehler::Format)
        }

        let jahr: i32 = jahr_text.parse().map_err(|_| NummerFehler::Format)?;
        let laufend: u32 = laufend_text.parse().map_err(|_| NummerFehler::Format)?;

        Ok(Nummer {jahr, laufend})

    }
}

impl fmt::Display for Nummer {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}-{:04}", self.jahr, self.laufend) // {:04}: auf 4 Stellen mit Nullen auffüllen
    }
}

impl fmt::Display for NummerFehler {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            NummerFehler::Format => write!(f, "Rechnungsnummer im Format JJJJ-NNNN angeben, z. B. 2026-0050."),
            NummerFehler::FalschesJahr { erwartet } => write!(f, "Die Nummer muss mit dem aktuellen Jahr {} beginnen.", erwartet),
            NummerFehler::SchonVergeben { kleinste } => write!(f, "Nummern unter {} sind schon vergeben oder würden doppelt vergeben.", kleinste)
            NummerFehler::BegruendungFehlt => write!(f, "Die neue Nummer lässt eine Lücke – bitte eine Begründung angeben."),
        }
    }
}

pub fn naechste(jahr: i32, letzte_laufend: u32, von_hand: Option<Nummer>) -> Nummer {
    if let Some(n) = von_hand && n.jahr == jahr && n.laufend > letzte_laufend {
        return von_hand.unwrap()
    } 
    Nummer{jahr: jahr, laufend: letzte_laufend + 1}
}



#[cfg(test)]
mod test {
    use crate::domain::nummernkreis::{Nummer, NummerFehler};


    #[test]
    fn parse_test_1(){
        assert_eq!(Nummer::parse("123456789"), Err(NummerFehler::Format));
        assert_eq!(Nummer::parse("abcd-abcd"), Err(NummerFehler::Format));
        assert_eq!(Nummer::parse("12394-6789"), Err(NummerFehler::Format));
        assert_eq!(Nummer::parse("12ä-6789"), Err(NummerFehler::Format));
        assert_eq!(Nummer::parse("2006-0001"), Ok(Nummer{jahr: 2006, laufend: 0001}));
    }
}
