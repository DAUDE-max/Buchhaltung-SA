mod domain;
mod web;
use axum::{Router, routing::get};

#[tokio::main]
async fn main() {
    let frontend = std::path::PathBuf::from("../frontend");
    let app = Router::new()
        .route("/api/ping", get(ping))
        .merge(web::seiten::router(&frontend))
        .layer(web::sicherheit::kein_cache());

    let listener = tokio::net::TcpListener::bind("127.0.0.1:8081")
        .await
        .unwrap();
    println!("Läuft auf http://127.0.0.1:8081");
    axum::serve(listener, app).await.unwrap();
}

async fn ping() -> &'static str {
    "pong\n"
}
