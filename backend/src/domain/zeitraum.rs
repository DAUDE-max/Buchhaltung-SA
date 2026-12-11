use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Zeitraum {
    Monat { jahr: i32, monat: u32 },     // 1..=12
    Quartal { jahr: i32, quartal: u32 }, // 1..=4
    Jahr(i32),
}

pub fn ist_schaltjahr(jahr: i32) -> bool {
    (jahr % 4 == 0 && jahr % 100 != 0) || jahr % 400 == 0
}

pub fn tage_im_monat(jahr: i32, monat: u32) -> u32 {
    match monat {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        _ => {
            if ist_schaltjahr(jahr) {
                29
            } else {
                28
            }
        }
    }
}

/// Genau `stellen` Ziffern → Zahl, sonst None ("+1", "1 ", "ä" fallen hier raus)
fn ziffern(text: &str, stellen: usize) -> Option<u32> {
    if text.len() != stellen || !text.chars().all(|c| c.is_ascii_digit()) {
        None
    } else {
        text.parse().ok() // Result → Option: Ok(x) wird Some(x), Err wird None
    }
}

impl Zeitraum {
    /// "2026-11" → Monat, "2026-Q4" → Quartal, "2026" → Jahr, alles andere → None
    pub fn parse(text: &str) -> Option<Zeitraum> {
        // Jahr und Rest trennen. Ohne '-' ist der ganze Text das Jahr.
        let (jahr_text, rest) = match text.split_once('-') {
            Some((jahr, rest)) => (jahr, Some(rest)),
            None => (text, None),
        };

        // ? bei Option: ist es None, gibt parse sofort None zurück
        let jahr = ziffern(jahr_text, 4)? as i32;

        let Some(rest) = rest else {
            return Some(Zeitraum::Jahr(jahr));
        };

        if let Some(q) = rest.strip_prefix('Q') {
            let quartal = ziffern(q, 1)?;
            if !(1..=4).contains(&quartal) {
                return None;
            }
            return Some(Zeitraum::Quartal { jahr, quartal });
        }

        let monat = ziffern(rest, 2)?;
        if !(1..=12).contains(&monat) {
            None
        } else {
            Some(Zeitraum::Monat { jahr, monat })
        }
    }

    pub fn erster_und_letzter_monat(&self) -> (u32, u32) {
        match self {
            Zeitraum::Jahr(..) => (1, 12),
            Zeitraum::Monat { jahr: _, monat } => (*monat, *monat),
            Zeitraum::Quartal { jahr: _, quartal } => {
                (1 + 3 * (*quartal - 1), 3 + (3 * (quartal - 1)))
            }
        }
    }

    pub fn grenzen(&self) -> (String, String) {
        let jahr = match self {
            Zeitraum::Jahr(jahr)
            | Zeitraum::Monat { jahr, .. }
            | Zeitraum::Quartal { jahr, .. } => jahr,
        };
        let (anfang, ende) = self.erster_und_letzter_monat();
        (
            format!("{}-{:02}-01", jahr, anfang),
            format!("{}-{:02}-{:02}", jahr, ende, tage_im_monat(*jahr, ende)),
        )
    }

    pub fn enthaelt(&self, datum: &str) -> bool {
        let (lower, upper) = self.grenzen();
        lower.as_str() <= datum && datum <= upper.as_str()
    }

    pub fn enthaltend(datum: &str, quartalsweise: bool) -> Zeitraum {
        let (jahr, rest) = datum.split_once("-").unwrap();
        let (monat, ..) = rest.split_once("-").unwrap();

        let jahr = jahr.parse().unwrap();
        let monat = monat.parse().unwrap();

        if !quartalsweise {
            Zeitraum::Monat { jahr, monat }
        } else {
            Zeitraum::Quartal {
                jahr,
                quartal: (monat - 1) / 3 + 1,
            }
        }
    }

    pub fn vorheriger(&self) -> Zeitraum {
        match self {
            Zeitraum::Jahr(jahr) => Zeitraum::Jahr(jahr - 1),
            Zeitraum::Monat { jahr, monat } => {
                if *monat == 1 {
                    Zeitraum::Monat {
                        jahr: jahr - 1,
                        monat: 12,
                    }
                } else {
                    Zeitraum::Monat {
                        jahr: *jahr,
                        monat: *monat - 1,
                    }
                }
            }
            Zeitraum::Quartal { jahr, quartal } => {
                if *quartal == 1 {
                    Zeitraum::Quartal {
                        jahr: *jahr - 1,
                        quartal: 4,
                    }
                } else {
                    Zeitraum::Quartal {
                        jahr: *jahr,
                        quartal: *quartal - 1,
                    }
                }
            }
        }
    }

    pub fn frist(&self) -> String {
        let jahr = match self {
            Zeitraum::Jahr(jahr)
            | Zeitraum::Monat { jahr, .. }
            | Zeitraum::Quartal { jahr, .. } => *jahr,
        };

        let (.., ende) = self.erster_und_letzter_monat();
        let (ende, jahr) = if ende == 12 {
            (1, jahr + 1)
        } else {
            (ende + 1, jahr)
        };

        format!("{}-{:02}-10", jahr, ende)
    }
}

impl fmt::Display for Zeitraum {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Zeitraum::Jahr(jahr) => write!(f, "{jahr}"),
            Zeitraum::Quartal { jahr, quartal } => write!(f, "{jahr}-Q{quartal}"),
            Zeitraum::Monat { jahr, monat } => write!(f, "{jahr}-{:02}", monat),
        }
    }
}

pub fn naechste_voranmeldung(heute: &str, quartalsweise: bool) -> (Zeitraum, String) {
    let res = Zeitraum::enthaltend(heute, quartalsweise);
    let vorheriger = res.vorheriger();
    if heute <= vorheriger.frist().as_str() {
        (vorheriger, vorheriger.frist())
    } else {
        (res, res.frist())
    }
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn ist_schaltjahr_test() {
        assert_eq!(ist_schaltjahr(2028), true);
        assert_eq!(ist_schaltjahr(2100), false);
        assert_eq!(ist_schaltjahr(2000), true);
        assert_eq!(ist_schaltjahr(2026), false);
    }

    #[test]
    fn tage_im_monat_test() {
        assert_eq!(tage_im_monat(2026, 2), 28);
        assert_eq!(tage_im_monat(2028, 2), 29);
        assert_eq!(tage_im_monat(2026, 12), 31);
        assert_eq!(tage_im_monat(2026, 4), 30);
    }

    #[test]
    fn parse_gueltig() {
        assert_eq!(
            Zeitraum::parse("2026-11"),
            Some(Zeitraum::Monat {
                jahr: 2026,
                monat: 11
            })
        );
        assert_eq!(
            Zeitraum::parse("2026-01"),
            Some(Zeitraum::Monat {
                jahr: 2026,
                monat: 1
            })
        );
        assert_eq!(
            Zeitraum::parse("2026-Q4"),
            Some(Zeitraum::Quartal {
                jahr: 2026,
                quartal: 4
            })
        );
        assert_eq!(Zeitraum::parse("2026"), Some(Zeitraum::Jahr(2026)));
    }

    #[test]
    fn parse_ungueltig() {
        for text in [
            "2026-13", "2026-00", "2026-Q5", "2026-Q0", "2026-1", "2026-", "26", "x", "", "2026-Q",
            "2026-q4", "2026-ä1", "+026-11",
        ] {
            assert_eq!(Zeitraum::parse(text), None, "{text} müsste ungültig sein");
        }
    }

    #[test]
    fn erster_und_letzter_monat_test() {
        assert_eq!(Zeitraum::Jahr(2026).erster_und_letzter_monat(), (1, 12));
        assert_eq!(
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 1
            }
            .erster_und_letzter_monat(),
            (1, 3)
        );
        assert_eq!(
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 2
            }
            .erster_und_letzter_monat(),
            (4, 6)
        );
        assert_eq!(
            Zeitraum::Monat {
                jahr: 2026,
                monat: 5
            }
            .erster_und_letzter_monat(),
            (5, 5)
        );
    }

    // Hilfsfunktion: (von, bis) als &str vergleichen statt jedes Mal .to_string()
    fn grenzen_von(text: &str) -> (String, String) {
        Zeitraum::parse(text).unwrap().grenzen()
    }

    #[test]
    fn grenzen_test() {
        assert_eq!(
            grenzen_von("2026-11"),
            ("2026-11-01".to_string(), "2026-11-30".to_string())
        );
        assert_eq!(
            grenzen_von("2026-01"),
            ("2026-01-01".to_string(), "2026-01-31".to_string())
        );
        assert_eq!(
            grenzen_von("2026-Q1"),
            ("2026-01-01".to_string(), "2026-03-31".to_string())
        );
        assert_eq!(
            grenzen_von("2026-Q4"),
            ("2026-10-01".to_string(), "2026-12-31".to_string())
        );
        assert_eq!(
            grenzen_von("2026"),
            ("2026-01-01".to_string(), "2026-12-31".to_string())
        );
        // Februar: Schaltjahr und normales Jahr
        assert_eq!(
            grenzen_von("2028-02"),
            ("2028-02-01".to_string(), "2028-02-29".to_string())
        );
        assert_eq!(
            grenzen_von("2026-02"),
            ("2026-02-01".to_string(), "2026-02-28".to_string())
        );
    }

    #[test]
    fn enthaelt_test() {
        let q4 = Zeitraum::Quartal {
            jahr: 2026,
            quartal: 4,
        };
        assert!(q4.enthaelt("2026-11-15"));
        assert!(q4.enthaelt("2026-10-01")); // erster Tag zählt mit
        assert!(q4.enthaelt("2026-12-31")); // letzter Tag zählt mit
        assert!(!q4.enthaelt("2026-09-30")); // einen Tag zu früh
        assert!(!q4.enthaelt("2027-01-01")); // einen Tag zu spät
        assert!(!q4.enthaelt("2025-11-15")); // richtiger Monat, falsches Jahr

        let februar = Zeitraum::Monat {
            jahr: 2028,
            monat: 2,
        };
        assert!(februar.enthaelt("2028-02-29")); // Schalttag
        assert!(!februar.enthaelt("2028-03-01"));

        let jahr = Zeitraum::Jahr(2026);
        assert!(jahr.enthaelt("2026-01-01"));
        assert!(jahr.enthaelt("2026-12-31"));
        assert!(!jahr.enthaelt("2025-12-31"));
    }

    #[test]
    fn display_test() {
        assert_eq!(
            Zeitraum::Monat {
                jahr: 2026,
                monat: 11
            }
            .to_string(),
            "2026-11"
        );
        assert_eq!(
            Zeitraum::Monat {
                jahr: 2026,
                monat: 3
            }
            .to_string(),
            "2026-03"
        ); // mit Null
        assert_eq!(
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 4
            }
            .to_string(),
            "2026-Q4"
        );
        assert_eq!(Zeitraum::Jahr(2026).to_string(), "2026");
    }

    #[test]
    fn display_ist_umkehrung_von_parse() {
        for text in ["2026-11", "2026-03", "2026-Q1", "2026-Q4", "2026"] {
            assert_eq!(Zeitraum::parse(text).unwrap().to_string(), text);
        }
    }

    // ---------- 1.11 ----------

    #[test]
    fn enthaltend_test() {
        assert_eq!(
            Zeitraum::enthaltend("2026-11-15", false),
            Zeitraum::Monat {
                jahr: 2026,
                monat: 11
            }
        );
        assert_eq!(
            Zeitraum::enthaltend("2026-11-15", true),
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 4
            }
        );
        assert_eq!(
            Zeitraum::enthaltend("2026-01-01", true),
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 1
            }
        );
        assert_eq!(
            Zeitraum::enthaltend("2026-03-31", true),
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 1
            }
        );
        assert_eq!(
            Zeitraum::enthaltend("2026-04-01", true),
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 2
            }
        );
        assert_eq!(
            Zeitraum::enthaltend("2026-12-31", false),
            Zeitraum::Monat {
                jahr: 2026,
                monat: 12
            }
        );
    }

    #[test]
    fn vorheriger_test() {
        assert_eq!(
            Zeitraum::Monat {
                jahr: 2026,
                monat: 11
            }
            .vorheriger(),
            Zeitraum::Monat {
                jahr: 2026,
                monat: 10
            }
        );
        assert_eq!(
            Zeitraum::Monat {
                jahr: 2026,
                monat: 1
            }
            .vorheriger(),
            Zeitraum::Monat {
                jahr: 2025,
                monat: 12
            }
        ); // Jahreswechsel
        assert_eq!(
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 3
            }
            .vorheriger(),
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 2
            }
        );
        assert_eq!(
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 1
            }
            .vorheriger(),
            Zeitraum::Quartal {
                jahr: 2025,
                quartal: 4
            }
        ); // Jahreswechsel
        assert_eq!(Zeitraum::Jahr(2026).vorheriger(), Zeitraum::Jahr(2025));
    }

    #[test]
    fn frist_test() {
        assert_eq!(
            Zeitraum::Monat {
                jahr: 2026,
                monat: 11
            }
            .frist(),
            "2026-12-10"
        );
        assert_eq!(
            Zeitraum::Monat {
                jahr: 2026,
                monat: 3
            }
            .frist(),
            "2026-04-10"
        ); // mit Null
        assert_eq!(
            Zeitraum::Monat {
                jahr: 2026,
                monat: 12
            }
            .frist(),
            "2027-01-10"
        ); // Jahreswechsel
        assert_eq!(
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 1
            }
            .frist(),
            "2026-04-10"
        );
        assert_eq!(
            Zeitraum::Quartal {
                jahr: 2026,
                quartal: 4
            }
            .frist(),
            "2027-01-10"
        ); // Jahreswechsel
        assert_eq!(Zeitraum::Jahr(2026).frist(), "2027-01-10");
    }

    #[test]
    fn naechste_voranmeldung_test() {
        let monat = |jahr, monat| Zeitraum::Monat { jahr, monat };
        let quartal = |jahr, quartal| Zeitraum::Quartal { jahr, quartal };

        // Monatlich: bis zum 10. ist noch der Vormonat dran, danach der laufende
        assert_eq!(
            naechste_voranmeldung("2026-12-05", false),
            (monat(2026, 11), "2026-12-10".to_string())
        );
        assert_eq!(
            naechste_voranmeldung("2026-12-10", false),
            (monat(2026, 11), "2026-12-10".to_string())
        ); // der 10. zählt noch
        assert_eq!(
            naechste_voranmeldung("2026-12-11", false),
            (monat(2026, 12), "2027-01-10".to_string())
        );
        assert_eq!(
            naechste_voranmeldung("2027-01-05", false),
            (monat(2026, 12), "2027-01-10".to_string())
        ); // über den Jahreswechsel

        // Quartalsweise
        assert_eq!(
            naechste_voranmeldung("2026-11-28", true),
            (quartal(2026, 4), "2027-01-10".to_string())
        );
        assert_eq!(
            naechste_voranmeldung("2027-01-05", true),
            (quartal(2026, 4), "2027-01-10".to_string())
        );
        assert_eq!(
            naechste_voranmeldung("2027-01-10", true),
            (quartal(2026, 4), "2027-01-10".to_string())
        ); // der 10. zählt noch
        assert_eq!(
            naechste_voranmeldung("2027-01-11", true),
            (quartal(2027, 1), "2027-04-10".to_string())
        );
        // Mitten im Quartal, aber erster Monat vor dem 10.: noch das Vorquartal
        assert_eq!(
            naechste_voranmeldung("2026-10-03", true),
            (quartal(2026, 3), "2026-10-10".to_string())
        );
        // Zweiter Monat des Quartals: das laufende
        assert_eq!(
            naechste_voranmeldung("2026-11-05", true),
            (quartal(2026, 4), "2027-01-10".to_string())
        );
    }
}
