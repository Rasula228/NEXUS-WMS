pub mod checkout;
pub mod inventory;
pub mod routing;
pub mod transfers;

use axum::{extract::State, routing::get, Json, Router};
use serde_json::{json, Value};
use sqlx::Row;

use crate::{error::AppError, state::AppState};

pub fn api_router() -> Router<AppState> {
    Router::new()
        .route("/health", get(health_check))
        .route("/api/v1/health/db", get(db_diagnostics))
        .nest("/api/v1/inventory", inventory::routes::router())
        .nest("/api/v1/transfers", transfers::routes::router())
        .nest("/api/v1/checkout", checkout::routes::router())
        .nest("/api/v1/routing", routing::routes::router())
}

async fn health_check(State(state): State<AppState>) -> Result<Json<Value>, AppError> {
    let row = sqlx::query("SELECT current_database() AS db_name")
        .fetch_one(&state.pools.read_pool)
        .await?;
    let db_name: String = row.try_get("db_name")?;

    Ok(Json(json!({
        "service": "nexus-wms-rust-api",
        "status": "ok",
        "database": db_name,
        "engine": "axum + sqlx + redis",
        "writePoolSize": state.pools.write_pool.size(),
        "readPoolSize": state.pools.read_pool.size()
    })))
}

async fn db_diagnostics(State(state): State<AppState>) -> Result<Json<Value>, AppError> {
    let row = sqlx::query(
        "SELECT current_database() AS db_name, version() AS pg_version, pg_backend_pid() AS pid",
    )
    .fetch_one(&state.pools.write_pool)
    .await?;

    let db_name: String = row.try_get("db_name")?;
    let pg_version: String = row.try_get("pg_version")?;
    let pid: i32 = row.try_get("pid")?;

    Ok(Json(json!({
        "databaseName": db_name,
        "postgresVersion": pg_version,
        "primaryBackendPid": pid,
        "writePool": {
            "size": state.pools.write_pool.size(),
            "idle": state.pools.write_pool.num_idle()
        },
        "readPool": {
            "size": state.pools.read_pool.size(),
            "idle": state.pools.read_pool.num_idle()
        },
        "availableCheckoutPermits": state.checkout_permits.available_permits()
    })))
}
