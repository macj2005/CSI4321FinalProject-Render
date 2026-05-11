use std::time::SystemTime;
use axum::{extract::{State, Path}, http::StatusCode, routing::post, Json, Router};
use axum::routing::{get, put};
use serde::{Deserialize, Serialize};
use common::model::game::{GameStatus, Move};
use common::model::ids::{GameId, UserId};
use crate::state::app_state::SharedState;
use crate::state::game_state::Game;
use crate::api::games_functions::*;

/// POST: create a game
async fn create_game(
    State(state): State<SharedState>,
    Json(payload): Json<CreateGameRequest>,
) -> Result<(StatusCode, Json<GameResponse>), (StatusCode, Json<ErrorResponse>)> {
    let mode = payload.mode.trim().to_lowercase();
    if mode != "peer" && mode != "broadcast" {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "mode must be either 'broadcast' or 'peer'".to_string(),
            }),
        ));
    }

    let host_name = payload.host_name.trim().to_string();
    if host_name.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "hostName is required".to_string(),
            }),
        ));
    }

    let mut state = state.lock().await;

    let host_user_id = payload
        .host_user_id.clone()
        .map(UserId)
        .unwrap_or_else(|| state.new_user_id());

    let title = infer_title(
        &mode,
        payload.title.as_deref(),
        &host_name,
        payload.peer_friend_name.as_deref(),
    );

    let game_id = state.new_game_id();
    let game = Game::new(
        game_id.clone(),
        host_user_id.clone(),
        host_name.clone(),
        mode.clone(),
        title.clone(),
        payload.peer_friend_id.clone(),
        payload.peer_friend_name.clone(),
    );

    // IMPORTANT: add game to the games list in the SharedState
    state.games.insert(game_id.clone(), game);

    let created_game = state.games.get(&game_id).unwrap();

    Ok((
        StatusCode::CREATED,
        Json(game_to_response(created_game)),
    ))
}

/// GET: get game
async fn get_game(
    State(state): State<SharedState>,
    Path(game_id): Path<String>,
) -> Result<Json<GameResponse>, (StatusCode, Json<ErrorResponse>)> {
    let state = state.lock().await;
    let game_id = GameId(game_id);

    let game = state.games.get(&game_id).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(ErrorResponse {
                error: "Game not found".to_string(),
            }),
        )
    })?;

    Ok(Json(game_to_response(game)))
}

/// PATCH: update game
async fn update_game(
    State(state): State<SharedState>,
    Path(game_id): Path<String>,
    Json(payload): Json<UpdateGameRequest>,
) -> Result<Json<GameResponse>, (StatusCode, Json<ErrorResponse>)> {
    if payload.turn != "w" && payload.turn != "b" {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "turn must be either 'w' or 'b'".to_string(),
            }),
        ));
    }

    let next_status = parse_frontend_status(&payload.status).ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "Status must be 'active' or 'finished'".to_string(),
            }),
        )
    })?;

    let mut state = state.lock().await;
    let game_id = GameId(game_id);

    let game = state.games.get_mut(&game_id).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(ErrorResponse {
                error: "Game not found".to_string(),
            }),
        )
    })?;

    game.fen = payload.fen;
    game.turn = payload.turn;
    game.move_history = payload.move_history;
    game.status = next_status;
    game.touch();

    Ok(Json(game_to_response(game)))
}

/// GET: get the list of broadcasted games
async fn list_broadcast_games(
    State(state): State<SharedState>,
) -> Json<Vec<GameResponse>> {
    let state = state.lock().await;


    let games = state
        .games
        .values()
        .filter(|game| game.mode == "broadcast")
        .filter(|game| frontend_status(&game.status) == "active")
        .map(game_to_response)
        .collect::<Vec<_>>();

    Json(games)
}

/// POST: join game
async fn join_game(
    State(state): State<SharedState>,
    Path(game_id): Path<String>,
    Json(payload): Json<JoinGameRequest>,
) -> Result<Json<GameResponse>, (StatusCode, Json<ErrorResponse>)> {
    let mut state = state.lock().await;
    let game_id = GameId(game_id);
    let joining_user_id = UserId(payload.user_id);

    let game = state.games.get_mut(&game_id).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(ErrorResponse {
                error: "Game not found".to_string(),
            }),
        )
    })?;

    if game.black.is_some() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "Game already has two players".to_string(),
            }),
        ));
    }

    if game.white.as_ref() == Some(&joining_user_id) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "You cannot join your own game".to_string(),
            }),
        ));
    }

    game.black = Some(joining_user_id);
    game.status = GameStatus::InProgress;
    game.touch();

    Ok(Json(game_to_response(game)))
}

/// POST: make a move
async fn make_move(
    State(state): State<SharedState>,
    Path(game_id): Path<String>,
    Json(payload): Json<MakeMoveRequest>,
) -> Result<Json<GameResponse>, (StatusCode, Json<ErrorResponse>)> {
    let mut state = state.lock().await;
    let mut game_id = GameId(game_id);
    let user_id = UserId(payload.user_id);

    let game = state.games.get_mut(&game_id).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(ErrorResponse {
                error: "Game not found".to_string(),
            }),
        )
    })?;

    let is_white = game.white.as_ref() == Some(&user_id);
    let is_black = game.black.as_ref() == Some(&user_id);

    if !is_white && !is_black {
        return Err((
            StatusCode::FORBIDDEN,
            Json(ErrorResponse {
                error: "Only players in the game can make moves".to_string(),
            }),
        ));
    }

    // if the request comes from the player out of turn
    let expected_player_is_white = game.turn == "w";
    if expected_player_is_white && !is_white {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "It is white's turn".to_string(),
            }),
        ));
    }

    // if the request comes from the player out of turn, in the other case
    if !expected_player_is_white && !is_black {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "It is black's turn".to_string(),
            }),
        ));
    }

    let mv = Move {
        from: payload.from,
        to: payload.to,
        promotion: payload.promotion,
    };

    let move_text = move_to_string(&mv);

    game.fen = fake_apply_move(&game.fen, &mv);
    game.move_history.push(move_text);
    game.turn = next_turn(&game.turn);
    game.status = GameStatus::InProgress;
    game.touch();

    Ok(Json(game_to_response(game)))
}

/// POST: spectate a game
async fn spectate_game(
    State(state): State<SharedState>,
    Path(game_id): Path<String>,
    Json(payload): Json<SpectateGameRequest>,
) -> Result<Json<GameResponse>, (StatusCode, Json<ErrorResponse>)> {
    let mut state = state.lock().await;
    let game_id = GameId(game_id);
    let spectator_id = UserId(payload.user_id);

    let game = state.games.get_mut(&game_id).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(ErrorResponse {
                error: "Game not found".to_string(),
            }),
        )
    })?;

    if game.white.as_ref() == Some(&spectator_id) || game.black.as_ref() == Some(&spectator_id) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                error: "Players in the game cannot spectate it".to_string(),
            })
        ));
    }

    game.spectators.insert(spectator_id);
    game.touch();

    Ok(Json(game_to_response(game)))
}

/// routes function. Determines what is exposed on what route for what method.
/// linked to api.rs for the master route
pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/api/games", post(create_game))
        .route("/api/games/:gameId", get(get_game).patch(update_game))
        .route("/api/games/:gameId/join", post(join_game))
        .route("/api/games/:gameId/move", post(make_move))
        .route("/api/games/:gameId/spectate", post(spectate_game))
        .route("/api/games/broadcast", get(list_broadcast_games))

}