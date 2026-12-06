use crate::state::AppState;
use crate::trending::refresh_all_trending;
use axum::extract::State;
use axum::http::header;
use axum::response::{IntoResponse, Json, Response};
use axum::routing::{get, post};
use axum::Router;

async fn get_home(State(state): State<AppState>) -> Response {
    {
        let trending = state.trending.read().await;
        if let Some(ref cached) = trending.cached_home_json {
            return (
                [(header::CONTENT_TYPE, "application/json")],
                cached.as_ref().clone(),
            )
                .into_response();
        }
    }

    let mut trending = state.trending.write().await;
    let arc_json = trending.get_or_build_home_json();
    (
        [(header::CONTENT_TYPE, "application/json")],
        arc_json.as_ref().clone(),
    )
        .into_response()
}

async fn refresh_home(State(state): State<AppState>) -> Response {
    match refresh_all_trending(&state.trending).await {
        Ok(_) => get_home(State(state)).await,
        Err(e) => Json(serde_json::json!({
            "status": "error",
            "message": e.to_string(),
        }))
        .into_response(),
    }
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(get_home))
        .route("/refresh", post(refresh_home))
}
