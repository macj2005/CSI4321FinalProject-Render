use axum::{routing::post, Json, Router};
use serde::{Deserialize, Serialize };
use crate::state::app_state::SharedState;

#[derive(Deserialize)]
pub struct LoginRequest {
    pub username: String,
}

#[derive(Serialize)]
pub struct LoginResponse {
    pub id: String,
    pub username: String,
}

async fn login(Json(payload): Json<LoginRequest>) -> Json<LoginResponse> {
    let username = payload.username.trim().to_string();
    
    Json(LoginResponse {
        id: "u1".to_string(),
        username,
    })
}

pub fn routes() -> Router<SharedState> {
    Router::new().route("/api/login", post(login))
}