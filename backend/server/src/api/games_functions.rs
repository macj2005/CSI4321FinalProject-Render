use std::time::SystemTime;
use serde::{Deserialize, Serialize};
use common::model::game::{GameStatus, Move};
use crate::state::game_state::Game;

/// This file stores all structs and helper functions used in /game endpoints.

/// Struct used for creating games.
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

/// Struct used for updating games with PATCH
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateGameRequest {
    pub fen: String,
    pub turn: String,
    pub move_history: Vec<String>,
    pub status: String,
}

/// Struct used for joining a game with POST
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JoinGameRequest {
    pub user_id: String,
}

/// Struct used for making a move with POST
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MakeMoveRequest {
    pub user_id: String,
    pub from: String,
    pub to: String,
    pub promotion: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpectateGameRequest {
    pub user_id: String,
}

/// struct outlining the JSON response for all /game endpoints.
/// some info may not be used. Feel free to add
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

/// Response to organize error messages
#[derive(Serialize)]
pub struct ErrorResponse {
    pub error: String,
}

/// Helper function to get a title for when a game is created.
/// Has a few defaults if left blank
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

/// communicates 'active' or 'finished' game status to frontend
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

/// Get current timestamp
pub fn iso_now() -> String {
    let now = SystemTime::now();
    format!("{now:?}")
}

/// Parse a Game struct into a GameResponse struct.
/// Used in replies from server.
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

/// maybe add more functionality to this. not sure how useful it'll be
pub fn parse_frontend_status(status: &str) -> Option<GameStatus> {
    match status {
        "active" => Some(GameStatus::InProgress),
        "finished" => Some(GameStatus::Resigned),
        _ => None,
    }
}

/// Parses a Move struct into a string. Used for fen strings
pub fn move_to_string(mv: &Move) -> String {
    match &mv.promotion {
        Some(promotion) => format!("{}{}={}", mv.from, mv.to, promotion),
        None => format!("{}{}", mv.from, mv.to),
    }
}

/// Flips the turn from white to black and vice versa
pub fn next_turn(current_turn: &str) -> String {
    match current_turn {
        "w" => "b".to_string(),
        _ => "w".to_string(),
    }
}

/// Changes fen. Use to verify game state
pub fn fake_apply_move(current_fen: &str, mv: &Move) -> String {
    format!(
        "{current_fen} | {}{}{}",
        mv.from,
        mv.to,
        mv.promotion.as_ref().map(|p| format!("={p}")).unwrap_or_default()
    )
}