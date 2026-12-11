use axum::{
    extract::{Path, State},
    routing::{delete, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{db::models::OrderReservation, error::AppError, state::AppState};
use super::service;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReserveStockPayload {
    pub order_id: String,
    pub product_id: Uuid,
    pub warehouse_id: Uuid,
    pub quantity: i32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessPaymentPayload {
    pub reservation_id: Uuid,
    pub card_number: String,
    pub card_expiry: String,
    pub card_cvc: String,
    pub amount: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PaymentResultDto {
    pub success: bool,
    pub message: String,
    pub reservation: OrderReservation,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/reserve", post(reserve_stock))
        .route("/pay", post(process_payment))
        .route("/reserve/:id", delete(release_hold))
}

async fn reserve_stock(
    State(state): State<AppState>,
    Json(payload): Json<ReserveStockPayload>,
) -> Result<Json<OrderReservation>, AppError> {
    let reservation = service::reserve_stock_safe(&state, payload).await?;
    Ok(Json(reservation))
}

async fn process_payment(
    State(state): State<AppState>,
    Json(payload): Json<ProcessPaymentPayload>,
) -> Result<Json<PaymentResultDto>, AppError> {
    let result = service::commit_payment_and_stock(&state, payload).await?;
    Ok(Json(result))
}

async fn release_hold(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<OrderReservation>, AppError> {
    let released = service::release_reservation(&state, id).await?;
    Ok(Json(released))
}
