use std::collections::HashMap;
use tokio::sync::{mpsc, Mutex};
use std::sync::Arc;
use common::model::ids::{GameId, UserId};
use common::protocol::messages::ServerMessage;
use crate::state::game_state::Game;

/// struct that defines each client connecting to the game server.
/// Used for both spectators and players.
#[derive(Clone)]
pub struct ClientHandle {
    pub user_id: UserId,
    pub username: String,
    pub tx: mpsc::UnboundedSender<ServerMessage>,
}

/// The global struct that defines all shared app data.
/// Only one will be created, and it will be protected by an Arc/Mutex.
/// - Uses next_user_id and next_game_id to generate unique ids. Starts at 1.
/// - Has a HashMap of clients and games, identified by the corresponding ID type.
pub struct AppState {
    pub next_user_id: usize, // can be usize instead of UserId because its just iterating
    pub next_game_id: usize,
    pub clients: HashMap<UserId, ClientHandle>,
    pub games: HashMap<GameId, Game>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            next_user_id: 1,
            next_game_id: 1,
            clients: HashMap::new(),
            games: HashMap::new(),
        }
    }
    
    pub fn new_user_id(&mut self) -> UserId {
        let id = UserId(format!("u{}", self.next_user_id));
        self.next_user_id += 1;
        id
    }
    
    pub fn new_game_id(&mut self) -> GameId {
        let id = GameId(format!("g{}", self.next_game_id));
        self.next_game_id += 1;
        id
    }
    
    pub fn remove_client(&mut self, id: &UserId) {
        self.clients.remove(id);
        
        for game in self.games.values_mut() {
            game.spectators.remove(id);
        }
    }
}

/// The ultimate shared game state of the entire app.
/// An AppState struct wrapped in thread safe Arc/Mutex.
/// Only one of these will be alive at a time.
pub type SharedState = Arc<Mutex<AppState>>;