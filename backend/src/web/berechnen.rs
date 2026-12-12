use crate::domain::berechnung::{self, Position};
use crate::web::auth::User;
use crate::web::json::{PositionJson, SummeJson};
use axum::Json;

/// POST /api/berechnen – Positionen rein, Summen raus
pub async fn berechnen(
    _benutzer: User, // nur Angemeldete (2.4); "_" = im Rumpf nicht gebraucht
    Json(positionen): Json<Vec<PositionJson>>, // Body → Vec<PositionJson> (serde); muss der LETZTE Parameter sein
) -> Json<SummeJson> {
    let domain: Vec<Position> = positionen.iter().map(|p| p.to_domain()).collect();
    let summe = berechnung::berechnen(&domain);
    Json(SummeJson::neu(&positionen, &summe))
}
