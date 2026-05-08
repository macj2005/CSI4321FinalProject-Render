mod health;
mod login;
mod games;
pub mod games_functions;

use axum::Router;
use crate::state::app_state::SharedState;

/// Main API router. Merge all API routes here.
pub fn app() -> Router<SharedState> {
    Router::new()
        .merge(health::routes())
        .merge(login::routes())
        .merge(games::routes())
}