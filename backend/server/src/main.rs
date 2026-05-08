use std::sync::Arc;
use tokio::net::TcpListener;
use tokio::sync::Mutex;
use crate::state::app_state::{AppState, SharedState};
use crate::handlers::client_handler::handle_client;

mod handlers;
mod state;
pub mod api;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let listener = TcpListener::bind("0.0.0.0:8080").await?;
    let state: SharedState = Arc::new(Mutex::new(AppState::new()));

    println!("HTTP server listening on: {}", listener.local_addr()?);

    let app = api::app().with_state(state);
    axum::serve(listener, app).await?;

    Ok(())
}