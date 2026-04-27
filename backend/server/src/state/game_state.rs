use common::model::game::GameStatus;
use common::model::ids::{GameId, UserId};

use std::collections::HashSet;

/// Struct that holds data for each game instance.
/// Uses Forsyth-Edwards Notation (fen) to uniquely represent the 
///  chessboard game state in one string. Lookup how to do that
pub struct Game {
    pub id: GameId,
    pub white: Option<UserId>,
    pub black: Option<UserId>,
    pub spectators: HashSet<UserId>,
    pub fen: String, // SUPER cool: string format to represent complete chess game in single line
    pub status: GameStatus,
}

impl Game {
    pub fn new(id: GameId, white: UserId) -> Self {
        Self {
            id,
            white: Some(white),
            black: None,
            spectators: HashSet::new(),
            fen: "startpos".to_string(), // fen for starting board
            status: GameStatus::WaitingForPlayer,
        }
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