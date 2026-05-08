/// NOTE: the entire handlers module is legacy code
/// This was implemented assuming we would use a TCP connection rather than HTTP/websocket
/// TODO: Lowkey delete this later

use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpStream;
use tokio::sync::mpsc;
use common::protocol::messages::{ClientMessage, ServerMessage};
use crate::handlers::chat_handler::send_chat;
use crate::state::app_state::SharedState;
use crate::handlers::error_handler::send_error;
use crate::handlers::login_handler::*;
use crate::handlers::game_handler::*;
use crate::handlers::spectator_handler::spectate_game;

pub(crate) async fn handle_client(stream: TcpStream, state: SharedState) -> anyhow::Result<()> {
    let (reader, mut writer) = stream.into_split();
    let mut lines = BufReader::new(reader).lines();

    // tx: sender, rx: receiver
    let (tx, mut rx) = mpsc::unbounded_channel::<ServerMessage>();

    let writer_task = tokio::spawn(async move {
       while let Some(msg) = rx.recv().await {
           let json = match serde_json::to_string(&msg) {
               Ok(json) => json,
               Err(e) => {
                   eprintln!("Failed to serialize server message: {e}");
                   continue;
               }
           };
           
           if writer.write_all(json.as_bytes()).await.is_err() {
               break;
           }
           
           if writer.write_all(b"\n").await.is_err() {
               break;
           }
       }
    });
    
    let mut current_user = None;
    
    while let Some(line) = lines.next_line().await? {
        let msg: ClientMessage = match serde_json::from_str(&line) {
            Ok(json) => json,
            Err(e) => {
                send_error(&tx, &format!("Invalid JSON: {e}"));
                continue;
            }
        };
        
        match msg {
            ClientMessage::Login { username } => {
                current_user =
                    Some(login(state.clone(), tx.clone(), username).await);
            }
            ClientMessage::CreateGame => {
                create_game(state.clone(), tx.clone(), current_user.clone()).await;
            }
            ClientMessage::JoinGame { game_id } => {
                join_game(state.clone(), tx.clone(), current_user.clone(), game_id).await;
            }
            ClientMessage::MakeMove { game_id, mv} => {
                make_move(state.clone(), tx.clone(), current_user.clone(), game_id, mv).await;
            }
            ClientMessage::SendChat { game_id, text } => {
                send_chat(state.clone(), tx.clone(), current_user.clone(), game_id, text).await;
            }
            ClientMessage::SpectateGame { game_id } => {
                spectate_game(state.clone(), tx.clone(), current_user.clone(), game_id).await;
            }
        }
    }
    
    if let Some(user_id) = current_user {
        let mut state = state.lock().await;
        state.remove_client(&user_id);
    }
    
    writer_task.abort();
    
    Ok(())
}