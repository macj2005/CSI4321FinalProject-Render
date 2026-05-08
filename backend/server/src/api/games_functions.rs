use std::time::SystemTime;
use serde::{Deserialize, Serialize};
use common::model::game::GameStatus;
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

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateGameRequest {
    pub fen: String,
    pub turn: String,
    pub move_history: Vec<String>,
    pub status: String,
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
pub fn infer_title(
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
pub fn frontend_status(status: &GameStatus) -> String {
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

pub fn iso_now() -> String {
    let now = SystemTime::now();
    format!("{now:?}")
}

pub fn game_to_response(game: &Game) -> GameResponse {
    GameResponse {
        id: game.id.0.clone(),
        title: game.title.clone(),
        mode: game.mode.clone(),
        status: frontend_status(&game.status),
        host_user_id: game.host_user_id.0.clone(),
        host_name: game.host_name.clone(),
        peer_friend_id: game.peer_friend_id.clone(),
        peer_friend_name: game.peer_friend_name.clone(),
        fen: game.fen.clone(),
        turn: game.turn.clone(),
        move_history: game.move_history.clone(),
        viewer_count: game.viewer_count(),
        created_at: game.created_at.clone(),
        updated_at: game.updated_at.clone(),

    }
}

pub fn parse_frontend_status(status: &str) -> Option<GameStatus> {
    match status {
        "active" => Some(GameStatus::InProgress),
        "finished" => Some(GameStatus::Resigned),
        _ => None,
    }
}