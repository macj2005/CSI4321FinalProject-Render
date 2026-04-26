use serde::{Deserialize, Serialize};
use crate::model::ids::{GameId, UserId};
use crate::model::game::{GameStatus, Move};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ClientMessage {
    Login { username: String },
    CreateGame,
    JoinGame { game_id: GameId },
    MakeMove { game_id: GameId, mv: Move },
    SendChat { game_id: GameId, text: String },
    SpectateGame { game_id: GameId },
}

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