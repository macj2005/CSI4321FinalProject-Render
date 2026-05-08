use common::model::game::GameStatus;
use common::model::ids::{GameId, UserId};

use std::collections::HashSet;
use std::time::SystemTime;

/// Struct that holds data for each game instance.
/// Uses Forsyth-Edwards Notation (fen) to uniquely represent the 
///  chessboard game state in one string. Lookup how to do that
pub struct Game {
    pub id: GameId,
    pub white: Option<UserId>,
    pub black: Option<UserId>,
    pub spectators: HashSet<UserId>,

    pub title: String,
    pub mode: String,
    pub host_user_id: UserId,
    pub host_name: String,
    pub peer_friend_id: Option<String>,
    pub peer_friend_name: Option<String>,

    pub fen: String, // SUPER cool: string format to represent complete chess game in single line
    pub turn: String,
    pub move_history: Vec<String>,
    pub status: GameStatus,

    pub created_at: String,
    pub updated_at: String,
}

/// Struct that holds all game data. Used for API responses and server replies
impl Game {
    pub fn new(
        id: GameId,
        host_user_id: UserId,
        host_name: String,
        mode: String,
        title: String,
        peer_friend_id: Option<String>,
        peer_friend_name: Option<String>,
    ) -> Self {
        let now = iso_now();

        Self {
            id,
            white: Some(host_user_id.clone()),
            black: None,
            spectators: HashSet::new(),

            title,
            mode,
            host_user_id: host_user_id.clone(),
            host_name,
            peer_friend_id,
            peer_friend_name,

            fen: "startpos".to_string(),
            turn: "w".to_string(),
            move_history: Vec::new(),
            status: GameStatus::WaitingForPlayer,

            created_at: now.clone(),
            updated_at: now.clone(),
        }
    }

    pub fn touch(&mut self) {
        self.updated_at = iso_now()
    }

    pub fn viewer_count(&self) -> usize {
        self.spectators.len()
    }

    pub fn recipients(&self) -> Vec<UserId> {
        let mut recipients = Vec::new();
        
        if let Some(user_id) = &self.white {
            recipients.push(user_id.clone());
        }
        
        if let Some(user_id) = &self.black {
            recipients.push(user_id.clone());
        }
        
        recipients.extend(self.spectators.iter().cloned());
        
        recipients
    }
}

/// Function that returns current timestamp. Not currently ISO format
fn iso_now() -> String {
    let now = SystemTime::now();
    format!("{now:?}")
}