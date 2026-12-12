#![allow(dead_code)]

mod config;
mod domain;
mod web;
use axum::{
    Router,
    routing::{get, post},
};

use crate::config::Config;

#[tokio::main]
async fn main() {
    let conf = Config::aus_env();
    let mut app = Router::new()
        .route("/api/ping", get(ping))
        .route("/api/me", get(web::auth::me))
        .route("/api/berechnen", post(web::berechnen::berechnen))
        .merge(web::seiten::router(&conf.frontend))
        .layer(web::sicherheit::kein_cache());

    if let Some(name) = &conf.dev_user {
        let (user, groups) = web::sicherheit::dev_user(name);
        app = app.layer(user).layer(groups);
        println!("DEV-Modus: angemeldet als {name}");
    }

    let listener = tokio::net::TcpListener::bind(conf.adresse.clone())
        .await
        .unwrap();
    println!("Läuft auf {}", conf.adresse);
    axum::serve(listener, app).await.unwrap();
}

async fn ping() -> &'static str {
    "pong\n"
}
