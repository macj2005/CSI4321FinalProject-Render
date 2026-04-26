use std::collections::HashMap;
use tokio::sync::{mpsc, Mutex};
use std::sync::Arc;
use common::model::ids::{GameId, UserId};
use common::protocol::messages::ServerMessage;
use crate::state::game_state::Game;

pub type SharedState = Arc<Mutex<AppState>>;

#[derive(Clone)]
pub struct ClientHandle {
    pub user_id: UserId,
    pub username: String,
    pub tx: mpsc::UnboundedSender<ServerMessage>,
}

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