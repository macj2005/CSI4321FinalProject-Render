use tokio::sync::mpsc;
use common::model::ids::UserId;
use common::protocol::messages::ServerMessage;
use crate::state::app_state::{ClientHandle, SharedState};

pub async fn login(
    state: SharedState,
    tx: mpsc::UnboundedSender<ServerMessage>,
    username: String,
) -> UserId {
    let mut state = state.lock().await;

    let user_id = state.new_user_id();

    state.clients.insert(
        user_id.clone(),
        ClientHandle {
            user_id: user_id.clone(),
            username,
            tx: tx.clone(),
        },
    );

    let _ = tx.send(ServerMessage::LoginOk {
        user_id: user_id.clone(),
    });

    user_id
}