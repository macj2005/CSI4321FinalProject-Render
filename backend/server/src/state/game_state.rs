use common::model::game::GameStatus;
use common::model::ids::{GameId, UserId};

use std::collections::HashSet;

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

    // recipients func maybe
}