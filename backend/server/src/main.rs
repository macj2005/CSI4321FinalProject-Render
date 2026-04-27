use std::sync::Arc;
use tokio::net::TcpListener;
use tokio::sync::Mutex;
use crate::state::app_state::{AppState, SharedState};
use crate::handlers::client_handler::handle_client;

mod handlers;
mod state;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let listener = TcpListener::bind("0.0.0.0:8080").await?;
    let state: SharedState = Arc::new(Mutex::new(AppState::new()));

    println!("Listening on: {}", listener.local_addr()?);

    loop {
        let (stream, addr) = listener.accept().await?;
        println!("Client connected: {}", addr);
        
        let state = state.clone();
        
        tokio::spawn(async move {
            if let Err(e) = handle_client(stream, state).await {
                eprintln!("Client error: {e}");
            }
        });
    }
}