use std::fmt::format;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Quelle {
    Kunde,
    Kostentraeger,
}

impl Quelle {
    pub fn beschreibung(&self, kostentraeger_name: &str) -> String {
        match &self {
            Quelle::Kostentraeger => format!("aus Kostenträger {}", kostentraeger_name),
            Quelle::Kunde => format!("aus Kunde"),
        }
    }
}

pub fn regel_fuer(kunden_regel: Option<i64>, kostentraeger_regel: i64) -> (i64, Quelle) {
    if kunden_regel.is_some() {
        return (kunden_regel.unwrap(), Quelle::Kunde);
    }
    (kostentraeger_regel, Quelle::Kostentraeger)
}

#[cfg(test)]
mod test {
    use crate::domain::steuer::{Quelle, regel_fuer};

    #[test]
    fn beschreibung_test() {
        let q = Quelle::Kunde;
        assert_eq!(q.beschreibung(""), "aus Kunde".to_string());
        let q = Quelle::Kostentraeger;
        assert_eq!(q.beschreibung("AOK"), "aus Kostenträger AOK".to_string());
    }
    //Spokmai,

    #[test]
    fn regel_fuer_test() {
        assert_eq!(regel_fuer(Some(2), 1), (2, Quelle::Kunde));
        assert_eq!(regel_fuer(None, 1), (1, Quelle::Kostentraeger));
    }
}
