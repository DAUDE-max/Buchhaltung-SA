use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Nummer {
    pub jahr: i32,
    pub laufend: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum NummerFehler {
    Format,
    FalschesJahr { erwartet: i32 },
    SchonVergeben { kleinste: Nummer },
    BegruendungFehlt,
}

impl Nummer {
    pub fn parse(text: &str) -> Result<Nummer, NummerFehler> {
        if text.len() != 9 || !text.is_ascii() {
            return Err(NummerFehler::Format);
        }

        let jahr_text = &text[0..4];
        if !jahr_text.chars().all(|c| c.is_ascii_digit()) {
            return Err(NummerFehler::Format);
        }

        let strich = &text[4..5];
        if strich != "-" {
            return Err(NummerFehler::Format);
        }

        let laufend_text = &text[5..9];
        if !laufend_text.chars().all(|c| c.is_ascii_digit()) {
            return Err(NummerFehler::Format);
        }

        let jahr: i32 = jahr_text.parse().map_err(|_| NummerFehler::Format)?;
        let laufend: u32 = laufend_text.parse().map_err(|_| NummerFehler::Format)?;

        Ok(Nummer { jahr, laufend })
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
            NummerFehler::Format => write!(
                f,
                "Rechnungsnummer im Format JJJJ-NNNN angeben, z. B. 2026-0050."
            ),
            NummerFehler::FalschesJahr { erwartet } => write!(
                f,
                "Die Nummer muss mit dem aktuellen Jahr {} beginnen.",
                erwartet
            ),
            NummerFehler::SchonVergeben { kleinste } => write!(
                f,
                "Nummern unter {} sind schon vergeben oder würden doppelt vergeben.",
                kleinste
            ),
            NummerFehler::BegruendungFehlt => write!(
                f,
                "Die neue Nummer lässt eine Lücke – bitte eine Begründung angeben."
            ),
        }
    }
}

pub fn naechste(jahr: i32, letzte_laufend: u32, von_hand: Option<Nummer>) -> Nummer {
    if let Some(n) = von_hand
        && n.jahr == jahr
        && n.laufend > letzte_laufend
    {
        return von_hand.unwrap();
    }
    Nummer {
        jahr: jahr,
        laufend: letzte_laufend + 1,
    }
}

pub fn pruefe_neue(
    neu: &str,
    jahr: i32,
    letzte_laufend: u32,
    begruendung: &str,
) -> Result<Option<Nummer>, NummerFehler> {
    let num = Nummer::parse(neu)?;
    if num.jahr != jahr {
        return Err(NummerFehler::FalschesJahr { erwartet: jahr });
    }
    if num.laufend <= letzte_laufend {
        return Err(NummerFehler::SchonVergeben {
            kleinste: Nummer {
                jahr: jahr,
                laufend: letzte_laufend + 1,
            },
        });
    } else if num.laufend == letzte_laufend + 1 {
        return Ok(None);
    }
    if begruendung.trim().is_empty() {
        return Err(NummerFehler::BegruendungFehlt);
    }
    return Ok(Some(num));
}

#[cfg(test)]
mod test {
    use crate::domain::nummernkreis::{Nummer, NummerFehler, naechste, pruefe_neue};

    #[test]
    fn parse_test_1() {
        assert_eq!(Nummer::parse("123456789"), Err(NummerFehler::Format));
        assert_eq!(Nummer::parse("abcd-abcd"), Err(NummerFehler::Format));
        assert_eq!(Nummer::parse("12394-6789"), Err(NummerFehler::Format));
        assert_eq!(Nummer::parse("12ä-6789"), Err(NummerFehler::Format));
        assert_eq!(
            Nummer::parse("2006-0001"),
            Ok(Nummer {
                jahr: 2006,
                laufend: 0001
            })
        );
    }

    #[test]
    fn naechste_test() {
        assert_eq!(
            naechste(2026, 42, None),
            Nummer {
                jahr: 2026,
                laufend: 43
            }
        );
        assert_eq!(
            naechste(
                2026,
                49,
                Some(Nummer {
                    jahr: 2026,
                    laufend: 50
                })
            ),
            Nummer {
                jahr: 2026,
                laufend: 50
            }
        );
        assert_eq!(
            naechste(
                2026,
                49,
                Some(Nummer {
                    jahr: 2026,
                    laufend: 49
                })
            ),
            Nummer {
                jahr: 2026,
                laufend: 50
            }
        );
        assert_eq!(
            naechste(
                2026,
                49,
                Some(Nummer {
                    jahr: 2025,
                    laufend: 50
                })
            ),
            Nummer {
                jahr: 2026,
                laufend: 50
            }
        );
    }

    #[test]
    fn pruefe_neue_test() {
        assert_eq!(
            pruefe_neue("2222-22222", 2026, 40, "Hm"),
            Err(NummerFehler::Format)
        );
        assert_eq!(
            pruefe_neue("2025-0041", 2026, 40, "Hm"),
            Err(NummerFehler::FalschesJahr { erwartet: 2026 })
        );
        assert_eq!(
            pruefe_neue("2026-0040", 2026, 40, "Hm"),
            Err(NummerFehler::SchonVergeben {
                kleinste: Nummer {
                    jahr: 2026,
                    laufend: 41
                }
            })
        );
        assert_eq!(pruefe_neue("2026-0041", 2026, 40, ""), Ok(None));
        assert_eq!(
            pruefe_neue("2026-0042", 2026, 40, ""),
            Err(NummerFehler::BegruendungFehlt)
        );
        assert_eq!(
            pruefe_neue("2026-0044", 2026, 40, "Grund"),
            Ok(Some(Nummer {
                jahr: 2026,
                laufend: 44
            }))
        );
    }
}
