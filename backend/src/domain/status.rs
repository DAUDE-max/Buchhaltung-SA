#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Status {
    Entwurf,
    Gesendet,
    Storniert,
}

impl Status {
    pub fn als_text(self) -> &'static str {
        match self {
            Status::Entwurf => "entwurf",
            Status::Gesendet => "gesendet",
            Status::Storniert => "storniert",
        }
    }

    pub fn aus_text(text: &str) -> Option<Status> {
        match text {
            "entwurf" => Some(Status::Entwurf),
            "gesendet" => Some(Status::Gesendet),
            "storniert" => Some(Status::Storniert),
            _ => None,
        }
    }
}

pub fn darf_bearbeiten(status: Status) -> Result<(), &'static str> {
    match status {
        Status::Entwurf => Ok(()),
        Status::Gesendet => Err("Bereits versendet"),
        Status::Storniert => Err("Storniert"),
    }
}

pub fn darf_loeschen(status: Status) -> Result<(), &'static str> {
    match status {
        Status::Entwurf => Ok(()),
        _ => Err("Nur Entwürfe können gelöscht werden"),
    }
}

pub fn darf_senden(
    status: Status,
    hat_mail: bool,
    anzahl_positionen: usize,
) -> Result<(), &'static str> {
    match status {
        Status::Gesendet => Err("Bereits versendet"),
        Status::Storniert => Err("Storniert"),
        Status::Entwurf => {
            if !hat_mail {
                return Err("Empfänger hat keine E-Mail-Adresse");
            }
            if anzahl_positionen == 0 {
                return Err("Rechung ohne Positionen");
            }
            Ok(())
        }
    }
}

pub fn darf_stornieren(
    status: Status,
    ist_storno: bool,
    hat_mail: bool,
) -> Result<(), &'static str> {
    match status {
        Status::Entwurf => Err("Noch nicht versendet"),
        Status::Storniert => Err("Bereits Storniert"),
        Status::Gesendet => {
            if ist_storno {
                return Err("Eine Stornorechnung kann nicht storniert werden");
            }
            if !hat_mail {
                return Err("Empfänger hat keine E-Mail-Adresse");
            }
            Ok(())
        }
    }
}

pub fn ist_offen(status: Status, bezahlt: bool, original_bezahlt: Option<bool>) -> bool {
    status == Status::Gesendet && original_bezahlt.unwrap_or(true) && !bezahlt
}

pub fn darf_zahlung_zuruecknehmen(status: Status, bezahlt: bool) -> Result<(), &'static str> {
    if !bezahlt {
        Err("Keine Zahlung erfasst")
    } else if status != Status::Gesendet {
        Err("Rechnung ist storniert - Zahlung bleibt erfasst")
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use crate::domain::status::{
        Status, darf_bearbeiten, darf_loeschen, darf_senden, darf_stornieren,
        darf_zahlung_zuruecknehmen, ist_offen,
    };

    #[test]
    fn aus_text_test() {
        let s = Status::Entwurf;
        assert_eq!(Status::aus_text(s.als_text()), Some(s));
        assert_eq!(Status::aus_text("Gesendet"), None);
    }

    #[test]
    fn darf_bearbeiten_test() {
        assert_eq!(darf_bearbeiten(Status::Entwurf), Ok(()));
        assert_eq!(darf_bearbeiten(Status::Gesendet), Err("Bereits versendet"));
        assert_eq!(darf_bearbeiten(Status::Storniert), Err("Storniert"));
    }

    #[test]
    fn darf_loeschen_test() {
        assert_eq!(darf_loeschen(Status::Entwurf), Ok(()));
        assert_ne!(darf_loeschen(Status::Gesendet), Ok(()));
        assert_ne!(darf_loeschen(Status::Storniert), Ok(()));
    }

    #[test]
    fn darf_senden_test() {
        assert_eq!(darf_senden(Status::Entwurf, true, 1), Ok(()));
        assert_ne!(darf_senden(Status::Gesendet, true, 1), Ok(()));
        assert_ne!(darf_senden(Status::Storniert, true, 1), Ok(()));

        assert_ne!(darf_senden(Status::Entwurf, false, 1), Ok(()));
        assert_ne!(darf_senden(Status::Entwurf, true, 0), Ok(()));
    }

    #[test]
    fn darf_stornieren_test() {
        assert_eq!(darf_stornieren(Status::Gesendet, false, true), Ok(()));
        assert_ne!(darf_stornieren(Status::Entwurf, false, true), Ok(()));
        assert_ne!(darf_stornieren(Status::Storniert, false, true), Ok(()));

        assert_ne!(darf_stornieren(Status::Gesendet, true, true), Ok(()));
        assert_ne!(darf_stornieren(Status::Gesendet, false, false), Ok(()));
    }

    #[test]
    fn ist_offen_test() {
        assert_eq!(ist_offen(Status::Gesendet, false, None), true);
        assert_eq!(ist_offen(Status::Gesendet, true, None), false);
        assert_eq!(ist_offen(Status::Entwurf, false, None), false);
        assert_eq!(ist_offen(Status::Gesendet, false, Some(true)), true);
    }

    #[test]
    fn darf_zahlung_zuruecknehmen_test() {
        assert_eq!(darf_zahlung_zuruecknehmen(Status::Gesendet, true), Ok(()));
        assert_eq!(
            darf_zahlung_zuruecknehmen(Status::Gesendet, false),
            Err("Keine Zahlung erfasst")
        );
        assert_eq!(
            darf_zahlung_zuruecknehmen(Status::Storniert, false),
            Err("Keine Zahlung erfasst")
        );
        assert_eq!(
            darf_zahlung_zuruecknehmen(Status::Storniert, true),
            Err("Rechnung ist storniert - Zahlung bleibt erfasst")
        );
    }
}
