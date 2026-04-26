use std::sync::Arc;
use tokio::net::TcpListener;
use tokio::sync::Mutex;
use crate::state::app_state::{AppState, SharedState};

mod handlers;
mod state;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let listener = TcpListener::bind("0.0.0.0:8080").await?;
    let state: SharedState = Arc::new(Mutex::new(AppState::new()));

    println!("Listening on: {}", listener.local_addr()?);

    loop {
        // TODO: literally everything
        // USE client_handler in here
    }
}