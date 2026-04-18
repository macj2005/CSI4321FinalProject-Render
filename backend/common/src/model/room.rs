use crate::model::ids::{GameId, RoomId};

pub struct Room {
    pub id: RoomId,
    pub game_id: Option<GameId>,
    pub spectators: usize,
}