use serde::{Deserialize, Serialize};
use super::ids::{UserId};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: UserId,
    pub username: String,
}


