use axum::http::{HeaderName, HeaderValue, header};
use tower_http::set_header::{SetRequestHeaderLayer, SetResponseHeaderLayer};

pub fn kein_cache() -> SetResponseHeaderLayer<HeaderValue> {
    SetResponseHeaderLayer::overriding(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"))
}

pub fn dev_user(
    name: &str,
) -> (
    SetRequestHeaderLayer<HeaderValue>,
    SetRequestHeaderLayer<HeaderValue>,
) {
    (
        SetRequestHeaderLayer::overriding(
            HeaderName::from_static("remote-user"),
            HeaderValue::from_str(name).unwrap(),
        ),
        SetRequestHeaderLayer::overriding(
            HeaderName::from_static("remote-groups"),
            HeaderValue::from_static("admins"),
        ),
    )
}
