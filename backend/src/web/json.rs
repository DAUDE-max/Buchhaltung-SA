use std::iter::Sum;

use crate::domain::berechnung::{Gruppe, Position, Summe};
use serde::{Deserialize, Serialize};

/// Eine Position, wie das Frontend sie schickt und bekommt.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PositionJson {
    pub text: String,
    pub menge: Option<f64>,
    pub einheit: String,
    pub einzelpreis_cent: Option<i64>,
    pub regel_id: Option<i64>,
    pub steuersatz: i64,
    #[serde(default)]
    pub steuerhinweis: String,
    #[serde(default)]
    pub manuell: bool,
}

#[derive(Serialize)]
pub struct ZeileJson {
    #[serde(flatten)]
    pub position: PositionJson,
    pub netto_cent: i64,
}

#[derive(Serialize)]
pub struct GruppeJson {
    pub regel_id: Option<i64>,
    pub steuersatz: i64,
    pub hinweis: String,
    pub netto_cent: i64,
    pub ust_cent: i64,
}

#[derive(Serialize)]
pub struct SummeJson {
    pub zeilen: Vec<ZeileJson>,
    pub gruppen: Vec<GruppeJson>,
    pub netto_cent: i64,
    pub ust_cent: i64,
    pub brutto_cent: i64,
}

impl PositionJson {
    pub fn to_domain(&self) -> Position {
        let menge_milli = if let Some(n) = self.menge {
            (n * 1000.0).round() as i64
        } else {
            0
        };

        Position {
            text: self.text.clone(),
            menge_milli,
            einheit: self.einheit.clone(),
            einzelpreis_cent: self.einzelpreis_cent.unwrap_or(0),
            regel_id: self.regel_id,
            steuersatz: self.steuersatz,
            steuerhinweis: self.steuerhinweis.clone(),
        }
    }
}

impl From<&Gruppe> for GruppeJson {
    fn from(value: &Gruppe) -> Self {
        GruppeJson {
            regel_id: value.regel_id,
            steuersatz: value.steuersatz,
            hinweis: value.hinweis.clone(),
            netto_cent: value.netto_cent,
            ust_cent: value.ust_cent,
        }
    }
}

impl SummeJson {
    pub fn neu(positionen: &[PositionJson], summe: &Summe) -> SummeJson {
        let zeilen: Vec<ZeileJson> = positionen
            .iter()
            .zip(summe.zeilen_netto_cent.iter())
            .map(|(p, n)| ZeileJson {
                position: p.clone(),
                netto_cent: *n,
            })
            .collect();

        let gruppen: Vec<GruppeJson> = summe
            .gruppen
            .iter()
            .map(|gruppe| GruppeJson::from(gruppe))
            .collect();

        SummeJson {
            zeilen,
            gruppen,
            netto_cent: summe.netto_cent,
            ust_cent: summe.ust_cent,
            brutto_cent: summe.brutto_cent,
        }
    }
}
