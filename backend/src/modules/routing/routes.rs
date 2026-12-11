use axum::{
    extract::{Query, State},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{error::AppError, state::AppState};
use super::service::{self, FacilityLoadMetric, LoadBalancingStrategy, RoutingAllocationResult};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadMetricsQuery {
    pub product_id: Option<Uuid>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AllocateRoutePayload {
    pub order_id: String,
    pub product_id: Uuid,
    pub requested_quantity: i32,
    pub strategy: LoadBalancingStrategy,
    pub preferred_region: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PoolDistributionTelemetry {
    pub database_name: String,
    pub primary_pool_size: u32,
    pub primary_pool_idle: usize,
    pub replica_pool_size: u32,
    pub replica_pool_idle: usize,
    pub available_checkout_permits: usize,
    pub facilities: Vec<FacilityLoadMetric>,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/load-distribution", get(get_load_distribution))
        .route("/allocate", post(allocate_with_load_distribution))
}

async fn get_load_distribution(
    State(state): State<AppState>,
    Query(query): Query<LoadMetricsQuery>,
) -> Result<Json<PoolDistributionTelemetry>, AppError> {
    let facilities =
        service::compute_facility_load_metrics(&state.pools.read_pool, query.product_id).await?;

    Ok(Json(PoolDistributionTelemetry {
        database_name: state.pools.database_name.clone(),
        primary_pool_size: state.pools.write_pool.size(),
        primary_pool_idle: state.pools.write_pool.num_idle(),
        replica_pool_size: state.pools.read_pool.size(),
        replica_pool_idle: state.pools.read_pool.num_idle(),
        available_checkout_permits: state.checkout_permits.available_permits(),
        facilities,
    }))
}

async fn allocate_with_load_distribution(
    State(state): State<AppState>,
    Json(payload): Json<AllocateRoutePayload>,
) -> Result<Json<RoutingAllocationResult>, AppError> {
    let _permit = state
        .checkout_permits
        .acquire()
        .await
        .map_err(|_| AppError::Conflict("Checkout concurrency semaphore closed".into()))?;

    let result = service::allocate_load_distributed(&state, payload).await?;
    Ok(Json(result))
}
