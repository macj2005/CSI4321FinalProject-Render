use axum::{routing::post, Json, Router};
use axum::extract::State;
use axum::http::StatusCode;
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

/// Response to organize error messages
#[derive(Serialize)]
pub struct ErrorResponse {
    pub error: String,
}

async fn login(
    State(state): State<SharedState>,
    Json(payload): Json<LoginRequest>,
) -> Result<Json<LoginResponse>, (StatusCode, Json<ErrorResponse>)> {
    let username = payload.username.trim().to_string();

    if username.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "username is required".to_string(),
            }),
        ));
    }

    let mut state = state.lock().await;
    let user_id = state.new_user_id();

    Ok(Json(LoginResponse {
        id: user_id.0,
        username,
    }))
}

pub fn routes() -> Router<SharedState> {
    Router::new().route("/api/login", post(login))
}