use axum::{routing::get, Json, Router};
use serde::Serialize;
use crate::state::app_state::SharedState;

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
}

async fn health() -> Json<HealthResponse> {
    Json(HealthResponse { status: "ok" })
}

pub fn routes() -> Router<SharedState> {
    Router::new().route("/health", get(health))
}