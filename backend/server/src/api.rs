mod health;
mod login;
mod games;

use axum::Router;

/// Main API router. Merge all API routes here.
pub fn app() -> Router {
    Router::new()
        .merge(health::routes())
        .merge(login::routes())
}