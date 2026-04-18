use serde::{Serialize, Deserialize};
use crate::model::ids::{GameId, UserId};
use crate::model::game::GameStatus;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ServerMessage {
    LoginOk { user_id: UserId },
    GameCreated { game_id: GameId },
    JoinedGame { game_id: GameId },
    GameState {
        game_id: GameId,
        fen: String,
        status: GameStatus,
    },
    MoveAccepted,
    MoveRejected { reason: String },
    ChatReceived { from: String, text: String },
    Error { message: String },
}