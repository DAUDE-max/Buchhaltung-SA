use std::path::PathBuf;

const FRONTEND_STANDARD: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../frontend");
const DB_STANDARD: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/daten/buchhaltung.db");

pub struct Config {
    pub adresse: String,
    pub frontend: PathBuf,
    pub db_path: PathBuf,
    pub dev_user: Option<String>,
}

impl Config {
    pub fn aus_env() -> Config {
        let conf = Config {
            adresse: std::env::var("ADDRESS").unwrap_or_else(|_| "127.0.0.1:8080".to_string()),
            frontend: path("FRONTEND_PATH", FRONTEND_STANDARD),
            db_path: path("DB_PATH", DB_STANDARD),
            dev_user: std::env::var("DEV_USER").ok(),
        };

        assert!(
            conf.frontend.join("overview/overview.html").exists(),
            "Kein Frontend unter {}",
            conf.frontend.display()
        );

        conf
    }
}

fn path(name: &str, standard: &str) -> PathBuf {
    match std::env::var(name) {
        Ok(path) => PathBuf::from(path),
        Err(_) if cfg!(debug_assertions) => PathBuf::from(standard),
        Err(_) => panic!("ENV_Variable {} missing!", name),
    }
}
