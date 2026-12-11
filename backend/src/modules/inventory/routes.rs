use axum::{
    extract::{Path, Query, State},
    routing::{get, patch},
    Json, Router,
};
use serde::Deserialize;
use uuid::Uuid;

use crate::{db::models::InventoryItem, error::AppError, state::AppState};
use super::service::{self, LowStockAlertDto};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InventoryFilterQuery {
    pub warehouse_id: Option<Uuid>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSafetyStockPayload {
    pub safety_stock_level: i32,
    pub reorder_point: i32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdjustStockPayload {
    pub quantity_on_hand: i32,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list_inventory))
        .route("/alerts", get(get_safety_alerts))
        .route("/:id/safety-stock", patch(update_safety_stock))
        .route("/:id/adjust", patch(adjust_stock))
}

async fn list_inventory(
    State(state): State<AppState>,
    Query(query): Query<InventoryFilterQuery>,
) -> Result<Json<Vec<InventoryItem>>, AppError> {
    // Distributed onto read-replica pool
    let items = service::list_inventory(&state.pools.read_pool, query.warehouse_id).await?;
    Ok(Json(items))
}

async fn get_safety_alerts(
    State(state): State<AppState>,
    Query(query): Query<InventoryFilterQuery>,
) -> Result<Json<Vec<LowStockAlertDto>>, AppError> {
    // Distributed onto read-replica pool
    let alerts = service::fetch_low_stock_alerts(&state.pools.read_pool, query.warehouse_id).await?;
    Ok(Json(alerts))
}

async fn update_safety_stock(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateSafetyStockPayload>,
) -> Result<Json<InventoryItem>, AppError> {
    let item = service::update_safety_thresholds(
        &state.pools.write_pool,
        id,
        payload.safety_stock_level,
        payload.reorder_point,
    )
    .await?;
    Ok(Json(item))
}

async fn adjust_stock(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<AdjustStockPayload>,
) -> Result<Json<InventoryItem>, AppError> {
    let item =
        service::adjust_on_hand(&state.pools.write_pool, id, payload.quantity_on_hand).await?;
    Ok(Json(item))
}
