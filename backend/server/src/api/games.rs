use std::time::SystemTime;
use axum::{extract::State, http::StatusCode, routing::post, Json, Router};
use serde::{Deserialize, Serialize};
use common::model::game::GameStatus;
use common::model::ids::UserId;
use crate::state::app_state::SharedState;
use crate::state::game_state::Game;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateGameRequest {
    pub mode: String,
    pub title: Option<String>,
    pub host_name: String,
    pub host_user_id: Option<String>,
    pub peer_friend_id: Option<String>,
    pub peer_friend_name: Option<String>,
}

/// struct outlining the JSON response for the game endpoint.
/// some info may not be used, but I wanted to be more thorough
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameResponse {
    pub id: String,
    pub title: String,
    pub mode: String, // can be either 'peer' (not live) or 'broadcast' (live)
    pub status: String,
    pub host_user_id: String,
    pub host_name: String,
    pub peer_friend_id: Option<String>,
    pub peer_friend_name: Option<String>,
    pub fen: String,
    pub turn: String, // either 'w' or 'b'
    pub move_history: Vec<String>,
    pub viewer_count: usize,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Serialize)]
pub struct ErrorResponse {
    pub error: String,
}

async fn create_game(
    State(state): State<SharedState>,
    Json(payload): Json<CreateGameRequest>,
) -> Result<(StatusCode, Json<GameResponse>), (StatusCode, Json<ErrorResponse>)> {
    let mode = payload.mode.trim().to_lowercase();
    if mode != "peer" && mode != "broadcast" {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "mode must be either 'broadcast' or 'peer'".to_string(),
            }),
        ));
    }

    let host_name = payload.host_name.trim().to_string();
    if host_name.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "hostName is required".to_string(),
            }),
        ));
    }

    let mut state = state.lock().await;

    let host_user_id = payload
        .host_user_id.clone()
        .map(UserId)
        .unwrap_or_else(|| state.new_user_id());

    let game_id = state.new_game_id();
    let game = Game::new(game_id.clone(), host_user_id.clone());

    // IMPORTANT: add game to the games list in the SharedState
    state.games.insert(game_id.clone(), game);

    let title = infer_title(
        &mode,
        payload.title.as_deref(),
        &host_name,
        payload.peer_friend_id.as_deref(),
    );

    let now = iso_now();

    Ok((
        StatusCode::CREATED,
        Json(GameResponse {
            id: game_id.0,
            title,
            mode,
            status: frontend_status(&GameStatus::WaitingForPlayer),
            host_user_id: host_user_id.0,
            host_name,
            peer_friend_id: payload.peer_friend_id,
            peer_friend_name: payload.peer_friend_name,
            fen: "startpos".to_string(),
            turn: "w".to_string(),
            move_history: vec![],
            viewer_count: 0,
            created_at: now.clone(),
            updated_at: now,
        }),
    ))
}

fn infer_title(
    mode: &str,
    explicit_title: Option<&str>,
    host_name: &str,
    peer_friend_name: Option<&str>,
) -> String {
    // if user specifies a title
    if let Some(title) = explicit_title {
        let trimmed = title.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }

    // if its a broadcast, state so in title
    if mode == "broadcast" {
        return format!("{host_name}'s broadcast");
    }

    // if another user is connected
    if let Some(friend_name) = peer_friend_name {
        let trimmed = friend_name.trim();
        if !trimmed.is_empty() {
            return format!("{host_name} vs {trimmed}");
        }
    }

    // generic title
    format!("{host_name}'s game")
}

// communicates 'active' or 'finished' game status to frontend
fn frontend_status(status: &GameStatus) -> String {
    match status {
        GameStatus::WaitingForPlayer | GameStatus::InProgress | GameStatus::Check => {
            "active".to_string()
        }
        GameStatus::Checkmate |
        GameStatus::Stalemate |
        GameStatus::Draw |
        GameStatus::Resigned => "finished".to_string(),
    }
}

fn iso_now() -> String {
    let now = SystemTime::now();
    format!("{now:?}")
}

/// routes function. Determines what is exposed on what route for what method.
/// linked to api.rs for the master route
pub fn routes() -> Router<SharedState> {
    Router::new().route("/api/games", post(create_game))
}