/// Teilt und rundet kaufmännisch, symmetrisch um 0 (2,5 → 3, −2,5 → −3).
/// Der Nenner muss positiv sein – oder Zähler und Nenner haben beide das Vorzeichen gewechselt.
pub fn teile_gerundet(zaehler: i64, nenner: i64) -> i64 {
    // negativer Nenner (Erstattung ÷ negatives Brutto): beide Vorzeichen tauschen
    let (zaehler, nenner) = if nenner < 0 {
        (-zaehler, -nenner)
    } else {
        (zaehler, nenner)
    };
    if zaehler > 0 {
        (zaehler + nenner / 2) / nenner
    } else {
        (zaehler - nenner / 2) / nenner
    }
}

fn netto_cent(menge_milli: i64, preis_cent: i64) -> i64 {
    teile_gerundet(menge_milli * preis_cent, 1000)
}

fn ust_cent(netto_cent: i64, satz_prozent: i64) -> i64 {
    teile_gerundet(netto_cent * satz_prozent, 100)
}

#[derive(Debug, Clone, PartialEq)]
pub struct Position {
    pub text: String,
    pub menge_milli: i64,
    pub einheit: String,
    pub einzelpreis_cent: i64,
    pub regel_id: Option<i64>,
    pub steuersatz: i64,
    pub steuerhinweis: String,
}

impl Position {
    pub fn netto_cent(&self) -> i64 {
        netto_cent(self.menge_milli, self.einzelpreis_cent)
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Gruppe {
    pub regel_id: Option<i64>,
    pub steuersatz: i64,
    pub hinweis: String,
    pub netto_cent: i64,
    pub ust_cent: i64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Summe {
    pub zeilen_netto_cent: Vec<i64>,
    pub gruppen: Vec<Gruppe>,
    pub netto_cent: i64,
    pub ust_cent: i64,
    pub brutto_cent: i64,
}

pub fn berechnen(positionen: &[Position]) -> Summe {
    let mut vector_cent: Vec<i64> = Vec::new();
    let mut vector_group: Vec<Gruppe> = Vec::new();
    for p in positionen {
        vector_cent.push(p.netto_cent());

        let group = Gruppe {
            regel_id: p.regel_id,
            steuersatz: p.steuersatz,
            hinweis: p.steuerhinweis.clone(),
            netto_cent: p.netto_cent(),
            ust_cent: ust_cent(p.netto_cent(), p.steuersatz),
        };

        let mut group_found = false;
        for g in vector_group.iter_mut() {
            if g.steuersatz == group.steuersatz && g.hinweis == group.hinweis {
                group_found = true;
                g.netto_cent += group.netto_cent;
                g.ust_cent = ust_cent(g.netto_cent, g.steuersatz);
            }
        }
        if !group_found {
            vector_group.push(group);
        }
    }
    let netto = vector_cent.iter().sum();
    let ust = vector_group.iter().map(|g| g.ust_cent).sum();
    let brutto = netto + ust;

    Summe {
        zeilen_netto_cent: vector_cent,
        gruppen: vector_group,
        netto_cent: netto,
        ust_cent: ust,
        brutto_cent: brutto,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_pos(
        menge_milli: i64,
        einzelpreis_cent: i64,
        steuersatz: i64,
        steuerhinweis: &str,
    ) -> Position {
        Position {
            text: "Nothing".to_string(),
            menge_milli,
            einheit: "h".to_string(),
            einzelpreis_cent,
            regel_id: Some(1),
            steuersatz,
            steuerhinweis: steuerhinweis.to_string(),
        }
    }

    #[test]
    fn netto_cent_test() {
        assert_eq!(netto_cent(1000, 150), 150);
        assert_eq!(netto_cent(250, 3010), 753);
        assert_eq!(netto_cent(-250, 3010), -753);
    }

    #[test]
    fn ust_cent_test() {
        assert_eq!(ust_cent(150, 19), 29);
        assert_eq!(ust_cent(-150, 19), -29);
        assert_eq!(ust_cent(6400, 0), 0);
    }

    #[test]
    fn teile_gerundet_test() {
        assert_eq!(teile_gerundet(5, 2), 3);
        assert_eq!(teile_gerundet(-5, 2), -3);
        assert_eq!(teile_gerundet(5, -2), -3);
        assert_eq!(teile_gerundet(-5, -2), 3);
        assert_eq!(teile_gerundet(0, 7), 0);
    }

    #[test]
    fn netto_cent_position_test() {
        let tmp: Position = Position {
            text: "Test".to_string(),
            menge_milli: 8_000,
            einheit: "h".to_string(),
            einzelpreis_cent: 3_500,
            regel_id: Some(2),
            steuersatz: 0,
            steuerhinweis: "Test".to_string(),
        };
        assert_eq!(tmp.netto_cent(), 28_000);
    }

    #[test]
    fn berechnen_1() {
        let arr: [Position; 2] = [
            create_pos(8000, 3500, 0, "frei"),
            create_pos(42000, 30, 19, ""),
        ];
        let res = berechnen(&arr);
        assert_eq!(res.netto_cent, 29260);
        assert_eq!(res.ust_cent, 239);
        assert_eq!(res.brutto_cent, 29499);
        assert_eq!(res.gruppen.len(), 2);
    }

    #[test]
    fn berechnen_2() {
        let arr: [Position; 2] = [
            create_pos(8000, 3500, 19, "frei"),
            create_pos(8000, 3500, 19, ""),
        ];
        let res = berechnen(&arr);
        assert_eq!(res.gruppen.len(), 2);
    }

    #[test]
    fn berechnen_3() {
        let res = berechnen(&[]);
        assert_eq!(res.netto_cent, 0);
        assert_eq!(res.ust_cent, 0);
        assert_eq!(res.brutto_cent, 0);
        assert_eq!(res.gruppen.len(), 0);
    }

    #[test]
    fn berechnen_4() {
        let arr: [Position; 2] = [
            create_pos(-8000, 3500, 19, "frei"),
            create_pos(8000, 3500, 19, ""),
        ];
        let res = berechnen(&arr);
        assert_eq!(res.gruppen.len(), 2);
    }
}
