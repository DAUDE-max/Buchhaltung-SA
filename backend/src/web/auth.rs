use axum::{
    extract::FromRequestParts,
    http::{StatusCode, request::Parts},
};

pub struct User {
    pub name: String,
    pub groups: Vec<String>,
}

impl<S: Send + Sync> FromRequestParts<S> for User {
    type Rejection = StatusCode;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let name = parts
            .headers
            .get("remote-user")
            .and_then(|value| value.to_str().ok())
            .ok_or(StatusCode::UNAUTHORIZED)?;

        let groups: Vec<String> = parts
            .headers
            .get("remote-groups")
            .and_then(|value| value.to_str().ok())
            .unwrap_or("")
            .split(",")
            .map(|val| val.trim().to_string())
            .filter(|g| !g.is_empty())
            .collect();

        if !groups.contains(&"seniorenassistenz".to_string())
            && !groups.contains(&"admins".to_string())
        {
            return Err(StatusCode::FORBIDDEN);
        }

        Ok(User {
            name: name.to_string(),
            groups,
        })
    }
}

pub async fn me(user: User) -> String {
    format!("{}: {}", user.name, &user.groups.join(", "))
}
