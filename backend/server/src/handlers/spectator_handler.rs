use tokio::sync::mpsc;
use common::model::ids::{GameId, UserId};
use common::protocol::messages::ServerMessage;
use crate::handlers::error_handler::send_error;
use crate::state::app_state::SharedState;

pub async fn spectate_game(
    state: SharedState,
    tx: mpsc::UnboundedSender<ServerMessage>,
    current_user: Option<UserId>,
    game_id: GameId,
) {
    let Some(user_id) = current_user else {
        send_error(&tx, "You must login first");
        return;
    };
    
    let mut state = state.lock().await;
    
    let Some(game) = state.games.get_mut(&game_id) else {
        send_error(&tx, "Game not found");
        return;
    };
    
    game.spectators.insert(user_id);
    
    let _ = tx.send(ServerMessage::GameState {
        game_id: game_id.clone(),
        fen: game.fen.clone(),
        status: game.status.clone(),
    });
}