use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DisconnectReason {
    Timeout,
    InvalidMessage,
    ServerShutdown, // or etc
}