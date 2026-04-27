use tokio::sync::mpsc;
use common::model::ids::{GameId, UserId};
use common::protocol::messages::ServerMessage;
use crate::handlers::error_handler::send_error;
use crate::state::app_state::SharedState;

pub async fn send_chat(
    state: SharedState,
    tx: mpsc::UnboundedSender<ServerMessage>,
    current_user: Option<UserId>,
    game_id: GameId,
    text: String,
) {
    let Some(user_id) = current_user else {
        send_error(&tx, "You must login first");
        return;
    };
    
    let state = state.lock().await;
    
    let Some(sender) = state.clients.get(&user_id) else {
        send_error(&tx, "Unknown user");
        return;
    };
    
    let Some(game) = state.games.get(&game_id) else {
        send_error(&tx, "Game not found");
        return;
    };
    
    let from = sender.username.clone();
    
    for recipient_id in game.recipients() {
        if let Some(client) = state.clients.get(&recipient_id) {
            let _ = client.tx.send(ServerMessage::ChatReceived {
                from: from.clone(),
                text: text.clone(),
            });
        }
    }
}