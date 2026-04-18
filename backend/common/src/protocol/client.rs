use serde::{Deserialize, Serialize};
use crate::model::ids::{GameId};
use crate::model::game::Move;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ClientMessage {
    Login { username: String },
    CreateGame,
    JoinGame { game_id: GameId },
    MakeMove { game_id: GameId, mv: Move },
    SendChat { game_id: GameId, text: String },
    SpectateGame { game_id: GameId },
    Heartbeat,
}