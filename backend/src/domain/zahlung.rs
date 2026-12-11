use crate::domain::status::Status;

/// Wer gezahlt hat – bei Erstattungen: an wen erstattet wurde.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Zahler {
    Kasse,
    Kunde,
}

impl Zahler {
    pub fn als_text(self) -> &'static str {
        match self {
            Zahler::Kasse => "kasse",
            Zahler::Kunde => "kunde",
        }
    }

    pub fn aus_text(text: &str) -> Option<Zahler> {
        match text {
            "kasse" => Some(Zahler::Kasse),
            "kunde" => Some(Zahler::Kunde),
            _ => None,
        }
    }
}

/// Ein Geldeingang auf eine Rechnung. Bei Stornorechnungen negativ (Erstattung).
#[derive(Debug, Clone, PartialEq)]
pub struct Zahlung {
    pub datum: String,
    pub betrag_cent: i64,
    pub von: Zahler,
}

/// Was insgesamt fließen muss. Normale Rechnung: ihr Brutto.
/// Stornorechnung: minus das, was aufs Original gezahlt wurde – erstattet wird nur, was geflossen ist.
pub fn soll_cent(brutto_cent: i64, original_bezahlt_cent: Option<i64>) -> i64 {
    match original_bezahlt_cent {
        Some(bezahlt) => -bezahlt,
        None => brutto_cent,
    }
}

pub fn bezahlt_cent(zahlungen: &[Zahlung]) -> i64 {
    zahlungen.iter().map(|z| z.betrag_cent).sum()
}

/// Offen heißt: versendet und es fehlt noch Geld (bzw. eine Erstattung steht aus).
/// Ein storniertes Original ist nie offen.
pub fn ist_offen(status: Status, rest_cent: i64) -> bool {
    status == Status::Gesendet && rest_cent != 0
}

pub fn darf_zahlung_erfassen(
    status: Status,
    rest_cent: i64,
    betrag_cent: i64,
    datum: &str,
    heute: &str,
) -> Result<(), &'static str> {
    match status {
        Status::Entwurf => return Err("Noch nicht versendet"),
        Status::Storniert => return Err("Rechnung ist storniert"),
        Status::Gesendet => {}
    }
    if rest_cent == 0 {
        return Err("Diese Rechnung wartet auf keine Zahlung");
    }
    if betrag_cent == 0 {
        return Err("Betrag angeben");
    }
    // gleiches Vorzeichen wie der Rest und nicht mehr als der Rest
    if betrag_cent.signum() != rest_cent.signum() || betrag_cent.abs() > rest_cent.abs() {
        return Err("Betrag ist höher als der offene Rest");
    }
    if datum > heute {
        return Err("Das Datum liegt in der Zukunft");
    }
    Ok(())
}

/// Beim stornierten Original hängt die Erstattung an den Zahlungen – dann nicht mehr löschen.
pub fn darf_zahlung_loeschen(status: Status) -> Result<(), &'static str> {
    if status != Status::Gesendet {
        return Err("Rechnung ist storniert – Zahlungen bleiben erfasst");
    }
    Ok(())
}

/// Zahlungsaufforderung über den Rest an den Kunden – nur wenn die Kasse schon (teilweise) gezahlt hat.
pub fn darf_aufforderung(
    status: Status,
    an_kostentraeger: bool,
    zahlungen: &[Zahlung],
    rest_cent: i64,
) -> Result<(), &'static str> {
    match status {
        Status::Entwurf => return Err("Noch nicht versendet"),
        Status::Storniert => return Err("Rechnung ist storniert"),
        Status::Gesendet => {}
    }
    if !an_kostentraeger {
        return Err("Nur bei Rechnungen an einen Kostenträger");
    }
    if !zahlungen.iter().any(|z| z.von == Zahler::Kasse) {
        return Err("Erst die Zahlung der Kasse erfassen");
    }
    if rest_cent <= 0 {
        return Err("Kein Rest offen");
    }
    Ok(())
}

/// Wer zahlt vermutlich als Nächstes? Die Kasse, solange sie bei einer Kassenrechnung
/// noch nichts gezahlt hat – danach (Rest) oder bei Selbstzahlern der Kunde.
pub fn naechster_zahler(an_kostentraeger: bool, zahlungen: &[Zahlung]) -> Zahler {
    if an_kostentraeger && !zahlungen.iter().any(|z| z.von == Zahler::Kasse) {
        Zahler::Kasse
    } else {
        Zahler::Kunde
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn zahlung(datum: &str, betrag_cent: i64, von: Zahler) -> Zahlung {
        Zahlung {
            datum: datum.to_string(),
            betrag_cent,
            von,
        }
    }

    #[test]
    fn zahler_text() {
        for z in [Zahler::Kasse, Zahler::Kunde] {
            assert_eq!(Zahler::aus_text(z.als_text()), Some(z));
        }
        assert_eq!(Zahler::aus_text("Kasse"), None);
    }

    #[test]
    fn soll_test() {
        assert_eq!(soll_cent(16950, None), 16950); // normale Rechnung
        assert_eq!(soll_cent(-16950, Some(16950)), -16950); // Storno, Original voll bezahlt
        assert_eq!(soll_cent(-16950, Some(13100)), -13100); // Storno, Original nur von der Kasse bezahlt
        assert_eq!(soll_cent(-16950, Some(0)), 0); // Storno, Original nie bezahlt: es fließt nichts
    }

    #[test]
    fn bezahlt_test() {
        assert_eq!(bezahlt_cent(&[]), 0);
        let z = [
            zahlung("2026-11-20", 13100, Zahler::Kasse),
            zahlung("2026-12-01", 3850, Zahler::Kunde),
        ];
        assert_eq!(bezahlt_cent(&z), 16950);
    }

    #[test]
    fn offen_test() {
        assert!(ist_offen(Status::Gesendet, 3850)); // Rest beim Kunden
        assert!(ist_offen(Status::Gesendet, -13100)); // Erstattung steht aus
        assert!(!ist_offen(Status::Gesendet, 0));
        assert!(!ist_offen(Status::Entwurf, 16950));
        assert!(!ist_offen(Status::Storniert, 3850));
    }

    #[test]
    fn zahlung_erfassen_test() {
        let heute = "2026-12-11";
        assert_eq!(
            darf_zahlung_erfassen(Status::Gesendet, 16950, 13100, heute, heute),
            Ok(())
        );
        assert_eq!(
            darf_zahlung_erfassen(Status::Gesendet, 16950, 16950, heute, heute),
            Ok(())
        );
        assert_eq!(
            darf_zahlung_erfassen(Status::Gesendet, -13100, -13100, heute, heute),
            Ok(())
        ); // Erstattung
        assert_eq!(
            darf_zahlung_erfassen(Status::Entwurf, 16950, 100, heute, heute),
            Err("Noch nicht versendet")
        );
        assert_eq!(
            darf_zahlung_erfassen(Status::Storniert, 16950, 100, heute, heute),
            Err("Rechnung ist storniert")
        );
        assert_eq!(
            darf_zahlung_erfassen(Status::Gesendet, 0, 100, heute, heute),
            Err("Diese Rechnung wartet auf keine Zahlung")
        );
        assert_eq!(
            darf_zahlung_erfassen(Status::Gesendet, 16950, 0, heute, heute),
            Err("Betrag angeben")
        );
        assert_eq!(
            darf_zahlung_erfassen(Status::Gesendet, 16950, 16951, heute, heute),
            Err("Betrag ist höher als der offene Rest")
        );
        assert_eq!(
            darf_zahlung_erfassen(Status::Gesendet, 16950, -100, heute, heute),
            Err("Betrag ist höher als der offene Rest")
        );
        assert_eq!(
            darf_zahlung_erfassen(Status::Gesendet, 16950, 100, "2026-12-12", heute),
            Err("Das Datum liegt in der Zukunft")
        );
    }

    #[test]
    fn zahlung_loeschen_test() {
        assert_eq!(darf_zahlung_loeschen(Status::Gesendet), Ok(()));
        assert_eq!(
            darf_zahlung_loeschen(Status::Storniert),
            Err("Rechnung ist storniert – Zahlungen bleiben erfasst")
        );
    }

    #[test]
    fn aufforderung_test() {
        let kasse = [zahlung("2026-11-20", 13100, Zahler::Kasse)];
        assert_eq!(
            darf_aufforderung(Status::Gesendet, true, &kasse, 3850),
            Ok(())
        );
        assert_eq!(
            darf_aufforderung(Status::Entwurf, true, &kasse, 3850),
            Err("Noch nicht versendet")
        );
        assert_eq!(
            darf_aufforderung(Status::Storniert, true, &kasse, 3850),
            Err("Rechnung ist storniert")
        );
        assert_eq!(
            darf_aufforderung(Status::Gesendet, false, &kasse, 3850),
            Err("Nur bei Rechnungen an einen Kostenträger")
        );
        assert_eq!(
            darf_aufforderung(Status::Gesendet, true, &[], 16950),
            Err("Erst die Zahlung der Kasse erfassen")
        );
        assert_eq!(
            darf_aufforderung(Status::Gesendet, true, &kasse, 0),
            Err("Kein Rest offen")
        );
    }

    #[test]
    fn naechster_zahler_test() {
        let kasse = [zahlung("2026-11-20", 13100, Zahler::Kasse)];
        assert_eq!(naechster_zahler(true, &[]), Zahler::Kasse);
        assert_eq!(naechster_zahler(true, &kasse), Zahler::Kunde); // Rest nach Teilzahlung
        assert_eq!(naechster_zahler(false, &[]), Zahler::Kunde); // Selbstzahler
    }
}
