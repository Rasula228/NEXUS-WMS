use axum::{
    extract::{Path, State},
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use uuid::Uuid;

use crate::{db::models::TransferOrder, error::AppError, state::AppState};
use super::service;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTransferPayload {
    pub source_warehouse_id: Uuid,
    pub target_warehouse_id: Uuid,
    pub product_id: Uuid,
    pub source_bin_id: Uuid,
    pub target_bin_id: Option<Uuid>,
    pub quantity: i32,
    pub carrier: Option<String>,
    pub notes: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchTransferPayload {
    pub carrier: String,
    pub tracking_number: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReceiveTransferPayload {
    pub received_quantity: i32,
    pub target_bin_id: Uuid,
    pub inspection_notes: Option<String>,
    pub discrepancy_reason: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolveDiscrepancyPayload {
    pub resolution_notes: String,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list_transfers).post(create_transfer))
        .route("/:id/dispatch", post(dispatch_transfer))
        .route("/:id/receive", post(receive_transfer))
        .route("/:id/resolve", post(resolve_discrepancy))
}

async fn list_transfers(
    State(state): State<AppState>,
) -> Result<Json<Vec<TransferOrder>>, AppError> {
    let orders = service::list_transfers(&state.pools.read_pool).await?;
    Ok(Json(orders))
}

async fn create_transfer(
    State(state): State<AppState>,
    Json(payload): Json<CreateTransferPayload>,
) -> Result<Json<TransferOrder>, AppError> {
    let order = service::create_transfer(&state.pools.write_pool, payload).await?;
    Ok(Json(order))
}

async fn dispatch_transfer(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<DispatchTransferPayload>,
) -> Result<Json<TransferOrder>, AppError> {
    let order = service::dispatch_transfer(&state.pools.write_pool, id, payload).await?;
    Ok(Json(order))
}

async fn receive_transfer(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<ReceiveTransferPayload>,
) -> Result<Json<TransferOrder>, AppError> {
    let order = service::receive_transfer(&state.pools.write_pool, id, payload).await?;
    Ok(Json(order))
}

async fn resolve_discrepancy(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<ResolveDiscrepancyPayload>,
) -> Result<Json<TransferOrder>, AppError> {
    let order =
        service::resolve_discrepancy(&state.pools.write_pool, id, payload.resolution_notes).await?;
    Ok(Json(order))
}
