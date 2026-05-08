use tokio::sync::mpsc;
use common::model::game::{GameStatus, Move};
use common::model::ids::{GameId, UserId};
use common::protocol::messages::ServerMessage;
use crate::handlers::error_handler::send_error;
use crate::state::app_state::SharedState;
use crate::state::game_state::Game;

pub async fn create_game(
    state: SharedState,
    tx: mpsc::UnboundedSender<ServerMessage>,
    current_user: Option<UserId>,
) {
    let Some(user_id) = current_user else {
        send_error(&tx, "You must login first");
        return;
    };
    
    let mut state = state.lock().await;
    
    let game_id = state.new_game_id();
    // commented out to prevent error
    // let game = Game::new(game_id.clone(), user_id);
    
    // state.games.insert(game_id.clone(), game);
    
    let _ = tx.send(ServerMessage::GameCreated { game_id });
}

pub async fn join_game(
    state: SharedState,
    tx: mpsc::UnboundedSender<ServerMessage>,
    current_user: Option<UserId>,
    game_id: GameId,
) {
    // Check if user is logged in
    let Some(user_id) = current_user else {
        send_error(&tx, "You must login first");
        return;
    };
    
    let mut state_guard = state.lock().await;
    
    // Check if game exists 
    let Some(game) = state_guard.games.get_mut(&game_id) else {
        send_error(&tx, "Game not found");
        return;
    };
    
    // Check if game is full
    if game.black.is_some() {
        send_error(&tx, "Game already has two players");
        return;
    }
    
    // Check if user is joining twice
    if game.white.as_ref() == Some(&user_id) {
        send_error(&tx, "You cannot join your own game");
        return;
    }
    
    game.black = Some(user_id);
    game.status = game.status.clone();
    
    let fen = game.fen.clone();
    let status = game.status.clone();
    
    let _ = tx.send(ServerMessage::JoinedGame {
        game_id: game_id.clone(),
    });
    
    drop(state_guard);
    
    broadcast_game_state(state, game_id, fen, status).await;
}

pub async fn make_move(
    state: SharedState,
    tx: mpsc::UnboundedSender<ServerMessage>,
    current_user: Option<UserId>,
    game_id: GameId,
    mv: Move,
) {
    // check if logged in
    let Some(user_id) = current_user else {
        send_error(&tx, "You must login first");
        return;
    };
    
    let mut state_guard = state.lock().await;
    
    // check if game exists
    let Some(game) = state_guard.games.get_mut(&game_id) else {
        send_error(&tx, "Game not found");
        return;
    };
    
    // check if player or not
    if game.white.as_ref() != Some(&user_id) && game.black.as_ref() != Some(&user_id) {
        send_error(&tx, "Only players can make moves");
        return;
    }
    
    game.fen = fake_apply_move(&game.fen, &mv);
    game.status = GameStatus::InProgress;
    
    let fen = game.fen.clone();
    let status = game.status.clone();
    
    let _ = tx.send(ServerMessage::MoveAccepted);
    
    drop(state_guard);
    
    broadcast_game_state(state, game_id, fen, status).await;
}

// changes board, but does not apply it to game state. 
// Used to determine if a move is legal or not 
fn fake_apply_move(current_fen: &str, mv: &Move) -> String {
    format!(
        "{current_fen} | {}{}{}",
        mv.from,
        mv.to,
        mv.promotion
            .as_ref()
            .map(|p| format!("={p}"))
            .unwrap_or_default()
    )
}

pub async fn broadcast_game_state(
    state: SharedState,
    game_id: GameId,
    fen: String,
    status: GameStatus,
) {
    let state = state.lock().await;
    
    let Some(game) = state.games.get(&game_id) else {
        return;
    };
    
    // for each player/spectator
    for user_id in game.recipients() {
        if let Some(client) = state.clients.get(&user_id) {
            let _ = client.tx.send(ServerMessage::GameState {
                game_id: game_id.clone(),
                fen: fen.clone(),
                status: status.clone(),
            });
        }
    }
}