use axum::Router;
use std::path::Path;
use tower_http::services::{ServeDir, ServeFile};

/// URL → Datei relativ zum frontend-Ordner
const SEITEN: [(&str, &str); 5] = [
    ("/", "overview/overview.html"),
    ("/stammdaten", "stammdaten/stammdaten.html"),
    ("/rechnungen", "rechnungen/rechnungen.html"),
    ("/auswertung", "auswertung/auswertung.html"),
    ("/rechnungen/bearbeiten", "rechnungen/bearbeiten.html"),
];

pub fn router(frontend: &Path) -> Router {
    let mut router = Router::new();
    for (url, datei) in SEITEN {
        router = router.route_service(url, ServeFile::new(frontend.join(datei)));
    }
    router.fallback_service(ServeDir::new(frontend))
}
