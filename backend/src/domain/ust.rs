use crate::domain::berechnung::{Gruppe, teile_gerundet};
use crate::domain::zahlung::Zahlung;
use crate::domain::zeitraum::Zeitraum;

/// Eine versendete Rechnung (oder Stornorechnung), so weit die Auswertung sie braucht.
pub struct UstBeleg {
    pub id: i64,
    pub brutto_cent: i64,
    pub gruppen: Vec<Gruppe>,    // aus berechnen()
    pub zahlungen: Vec<Zahlung>, // bei Stornos negativ (Erstattungen)
}

/// Eine Zeile der Voranmeldung: je Steuersatz + Hinweis. Erstattungen stecken negativ mit drin.
#[derive(Debug, Clone, PartialEq)]
pub struct UstZeile {
    pub regel_id: Option<i64>,
    pub steuersatz: i64,
    pub hinweis: String,
    pub rechnungen: usize, // wie viele VERSCHIEDENE Rechnungen beitragen
    pub netto_cent: i64,
    pub ust_cent: i64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Auswertung {
    pub zeilen: Vec<UstZeile>, // sortiert nach Satz, dann Hinweis
    pub netto_cent: i64,
    pub ust_cent: i64,
}

// Wie UstZeile, aber mit den Beleg-ids: Zahlen Kasse und Kunde im selben Zeitraum,
// trägt dieselbe Rechnung zweimal zu einer Zeile bei – gezählt werden soll sie einmal.
struct Sammelzeile {
    regel_id: Option<i64>,
    steuersatz: i64,
    hinweis: String,
    ids: Vec<i64>,
    netto_cent: i64,
    ust_cent: i64,
}

/// Ist-Versteuerung: Jede Zahlung zählt im Zeitraum ihres Datums, anteilig an der Rechnung.
pub fn auswerten(belege: &[UstBeleg], zeitraum: &Zeitraum) -> Auswertung {
    let mut sammel: Vec<Sammelzeile> = Vec::new();

    for beleg in belege {
        if beleg.brutto_cent == 0 {
            continue; // nichts aufzuteilen
        }
        for zahlung in &beleg.zahlungen {
            if !zeitraum.enthaelt(&zahlung.datum) {
                continue;
            }
            for g in &beleg.gruppen {
                // Zahlung ÷ Brutto × Gruppenwert, je Gruppe gerundet. Bei Erstattungen sind
                // Zahlung und Brutto negativ – der Anteil ist positiv, die Gruppenwerte negativ.
                let netto = teile_gerundet(g.netto_cent * zahlung.betrag_cent, beleg.brutto_cent);
                let ust = teile_gerundet(g.ust_cent * zahlung.betrag_cent, beleg.brutto_cent);

                match sammel
                    .iter_mut()
                    .find(|z| z.steuersatz == g.steuersatz && z.hinweis == g.hinweis)
                {
                    Some(z) => {
                        z.netto_cent += netto;
                        z.ust_cent += ust;
                        if !z.ids.contains(&beleg.id) {
                            z.ids.push(beleg.id);
                        }
                    }
                    None => sammel.push(Sammelzeile {
                        regel_id: g.regel_id,
                        steuersatz: g.steuersatz,
                        hinweis: g.hinweis.clone(),
                        ids: vec![beleg.id],
                        netto_cent: netto,
                        ust_cent: ust,
                    }),
                }
            }
        }
    }

    let mut zeilen: Vec<UstZeile> = sammel
        .into_iter()
        .map(|s| UstZeile {
            regel_id: s.regel_id,
            steuersatz: s.steuersatz,
            hinweis: s.hinweis,
            rechnungen: s.ids.len(),
            netto_cent: s.netto_cent,
            ust_cent: s.ust_cent,
        })
        .collect();
    zeilen.sort_by(|a, b| {
        a.steuersatz
            .cmp(&b.steuersatz)
            .then_with(|| a.hinweis.cmp(&b.hinweis))
    });

    let netto_cent = zeilen.iter().map(|z| z.netto_cent).sum();
    let ust_cent = zeilen.iter().map(|z| z.ust_cent).sum();
    Auswertung {
        zeilen,
        netto_cent,
        ust_cent,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::zahlung::Zahler;

    const FREI: &str = "Steuerfrei nach § 4 Nr. 16 UStG";

    fn gruppe(steuersatz: i64, hinweis: &str, netto_cent: i64, ust_cent: i64) -> Gruppe {
        Gruppe {
            regel_id: None,
            steuersatz,
            hinweis: hinweis.to_string(),
            netto_cent,
            ust_cent,
        }
    }

    fn zahlung(datum: &str, betrag_cent: i64, von: Zahler) -> Zahlung {
        Zahlung {
            datum: datum.to_string(),
            betrag_cent,
            von,
        }
    }

    fn zeile(
        steuersatz: i64,
        hinweis: &str,
        rechnungen: usize,
        netto_cent: i64,
        ust_cent: i64,
    ) -> UstZeile {
        UstZeile {
            regel_id: None,
            steuersatz,
            hinweis: hinweis.to_string(),
            rechnungen,
            netto_cent,
            ust_cent,
        }
    }

    fn zeitraum(text: &str) -> Zeitraum {
        Zeitraum::parse(text).unwrap()
    }

    /// 1: Kassenrechnung, im September geschrieben, im Oktober voll bezahlt
    /// 2: Selbstzahler 19 %, im Oktober bezahlt
    /// 3: Selbstzahler 19 %, nie bezahlt
    /// 4: Kassenrechnung: Kasse zahlt im November einen Teil, der Kunde den Rest im Dezember
    /// 5: Storno von 2, Erstattung im November
    fn belege() -> Vec<UstBeleg> {
        vec![
            UstBeleg {
                id: 1,
                brutto_cent: 28000,
                gruppen: vec![gruppe(0, FREI, 28000, 0)],
                zahlungen: vec![zahlung("2026-10-02", 28000, Zahler::Kasse)],
            },
            UstBeleg {
                id: 2,
                brutto_cent: 11424,
                gruppen: vec![gruppe(19, "", 9600, 1824)],
                zahlungen: vec![zahlung("2026-10-15", 11424, Zahler::Kunde)],
            },
            UstBeleg {
                id: 3,
                brutto_cent: 22134,
                gruppen: vec![gruppe(19, "", 18600, 3534)],
                zahlungen: vec![],
            },
            UstBeleg {
                id: 4,
                brutto_cent: 16950,
                gruppen: vec![gruppe(0, FREI, 16950, 0)],
                zahlungen: vec![
                    zahlung("2026-11-20", 13100, Zahler::Kasse),
                    zahlung("2026-12-03", 3850, Zahler::Kunde),
                ],
            },
            UstBeleg {
                id: 5,
                brutto_cent: -11424,
                gruppen: vec![gruppe(19, "", -9600, -1824)],
                zahlungen: vec![zahlung("2026-11-25", -11424, Zahler::Kunde)],
            },
        ]
    }

    #[test]
    fn quartal() {
        let a = auswerten(&belege(), &zeitraum("2026-Q4"));
        assert_eq!(
            a.zeilen,
            vec![
                zeile(0, FREI, 2, 44950, 0), // Rechnung 4 trotz zwei Zahlungen nur einmal gezählt
                zeile(19, "", 2, 0, 0),      // Rechnung 2 und ihre Erstattung heben sich auf
            ]
        );
        assert_eq!(a.netto_cent, 44950);
        assert_eq!(a.ust_cent, 0);
    }

    #[test]
    fn monate() {
        let oktober = auswerten(&belege(), &zeitraum("2026-10"));
        assert_eq!(
            oktober.zeilen,
            vec![zeile(0, FREI, 1, 28000, 0), zeile(19, "", 1, 9600, 1824)]
        );

        let november = auswerten(&belege(), &zeitraum("2026-11"));
        assert_eq!(
            november.zeilen,
            vec![zeile(0, FREI, 1, 13100, 0), zeile(19, "", 1, -9600, -1824)]
        );
        assert_eq!(november.ust_cent, -1824);

        let dezember = auswerten(&belege(), &zeitraum("2026-12"));
        assert_eq!(dezember.zeilen, vec![zeile(0, FREI, 1, 3850, 0)]);
    }

    #[test]
    fn geschrieben_ist_nicht_bezahlt() {
        // Rechnung 1 stammt aus dem September, das Geld kam im Oktober: Q3 ist leer
        let q3 = auswerten(&belege(), &zeitraum("2026-Q3"));
        assert_eq!(q3.zeilen, vec![]);
        assert_eq!((q3.netto_cent, q3.ust_cent), (0, 0));
    }

    #[test]
    fn teilzahlung_19_prozent_anteilig() {
        // Hälfte einer 19-%-Rechnung bezahlt → halbes Netto, halbe USt
        let beleg = UstBeleg {
            id: 9,
            brutto_cent: 11900,
            gruppen: vec![gruppe(19, "", 10000, 1900)],
            zahlungen: vec![zahlung("2026-11-02", 5950, Zahler::Kunde)],
        };
        let a = auswerten(&[beleg], &zeitraum("2026-11"));
        assert_eq!(a.zeilen, vec![zeile(19, "", 1, 5000, 950)]);
    }

    #[test]
    fn gemischte_rechnung_anteilig_je_gruppe() {
        // 100 € steuerfrei + 10 € zu 19 % = 111,90 €; ein Drittel bezahlt
        let beleg = UstBeleg {
            id: 10,
            brutto_cent: 11190,
            gruppen: vec![gruppe(0, FREI, 10000, 0), gruppe(19, "", 1000, 190)],
            zahlungen: vec![zahlung("2026-11-02", 3730, Zahler::Kasse)],
        };
        let a = auswerten(&[beleg], &zeitraum("2026-11"));
        assert_eq!(
            a.zeilen,
            vec![zeile(0, FREI, 1, 3333, 0), zeile(19, "", 1, 333, 63)]
        );
    }
}
