use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

use crate::{
    db::models::{InventoryItem, OrderReservation},
    error::AppError,
    state::AppState,
};
use super::routes::AllocateRoutePayload;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LoadBalancingStrategy {
    LeastLoaded,
    ProximityFirst,
    SplitFulfillment,
}

#[derive(Debug, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct FacilityLoadMetric {
    pub warehouse_id: Uuid,
    pub warehouse_code: String,
    pub warehouse_name: String,
    pub state: String,
    pub total_on_hand: i64,
    pub total_reserved: i64,
    pub total_available: i64,
    pub total_capacity: i64,
    pub load_utilization_pct: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AllocatedSplitLeg {
    pub warehouse_id: Uuid,
    pub warehouse_code: String,
    pub allocated_quantity: i32,
    pub reservation: OrderReservation,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutingAllocationResult {
    pub strategy_used: LoadBalancingStrategy,
    pub database_name: String,
    pub total_allocated: i32,
    pub legs: Vec<AllocatedSplitLeg>,
}

/// Reads aggregated warehouse load metrics off the read-replica PgPool (`NexusWMS`)
pub async fn compute_facility_load_metrics(
    read_pool: &PgPool,
    product_id: Option<Uuid>,
) -> Result<Vec<FacilityLoadMetric>, AppError> {
    let rows = sqlx::query_as::<_, FacilityLoadMetric>(
        r#"
        SELECT
            w.id AS warehouse_id,
            w.code AS warehouse_code,
            w.name AS warehouse_name,
            w.state,
            COALESCE(SUM(inv.quantity_on_hand), 0)::bigint AS total_on_hand,
            COALESCE(SUM(inv.quantity_reserved), 0)::bigint AS total_reserved,
            COALESCE(SUM(inv.quantity_on_hand - inv.quantity_reserved), 0)::bigint AS total_available,
            COALESCE(NULLIF(SUM(inv.max_capacity), 0), 1)::bigint AS total_capacity,
            ROUND(
                (COALESCE(SUM(inv.quantity_reserved), 0)::numeric /
                 GREATEST(COALESCE(SUM(inv.quantity_on_hand), 1), 1)::numeric) * 100.0,
                2
            )::float8 AS load_utilization_pct
        FROM warehouses w
        LEFT JOIN inventory_items inv
          ON inv.warehouse_id = w.id
         AND ($1::uuid IS NULL OR inv.product_id = $1)
        GROUP BY w.id, w.code, w.name, w.state
        ORDER BY load_utilization_pct ASC, total_available DESC
        "#,
    )
    .bind(product_id)
    .fetch_all(read_pool)
    .await?;

    Ok(rows)
}

#[derive(Debug, FromRow)]
struct CandidateSlot {
    inventory_id: Uuid,
    warehouse_id: Uuid,
    warehouse_code: String,
    bin_location_id: Uuid,
    quantity_on_hand: i32,
    quantity_reserved: i32,
    state: String,
}

/// Load-distributed reservation across multiple warehouses with deterministic UUID lock ordering
/// to eliminate hot-row contention and prevent deadlocks.
pub async fn allocate_load_distributed(
    state: &AppState,
    payload: AllocateRoutePayload,
) -> Result<RoutingAllocationResult, AppError> {
    if payload.requested_quantity <= 0 {
        return Err(AppError::BadRequest(
            "Requested quantity must be positive".into(),
        ));
    }

    // Read candidate warehouse stock snapshot from read pool
    let mut candidates = sqlx::query_as::<_, CandidateSlot>(
        r#"
        SELECT
            inv.id AS inventory_id,
            w.id AS warehouse_id,
            w.code AS warehouse_code,
            inv.bin_location_id,
            inv.quantity_on_hand,
            inv.quantity_reserved,
            w.state
        FROM inventory_items inv
        INNER JOIN warehouses w ON w.id = inv.warehouse_id
        WHERE inv.product_id = $1
          AND (inv.quantity_on_hand - inv.quantity_reserved) > 0
        "#,
    )
    .bind(payload.product_id)
    .fetch_all(&state.pools.read_pool)
    .await?;

    if candidates.is_empty() {
        return Err(AppError::Conflict(
            "No warehouse has available stock for this SKU".into(),
        ));
    }

    // Rank candidates according to load balancing strategy
    match payload.strategy {
        LoadBalancingStrategy::LeastLoaded => {
            candidates.sort_by(|a, b| {
                let avail_a = a.quantity_on_hand - a.quantity_reserved;
                let avail_b = b.quantity_on_hand - b.quantity_reserved;
                let ratio_a = (a.quantity_reserved as f64) / (a.quantity_on_hand.max(1) as f64);
                let ratio_b = (b.quantity_reserved as f64) / (b.quantity_on_hand.max(1) as f64);
                ratio_a
                    .partial_cmp(&ratio_b)
                    .unwrap_or(std::cmp::Ordering::Equal)
                    .then_with(|| avail_b.cmp(&avail_a))
            });
        }
        LoadBalancingStrategy::ProximityFirst => {
            let preferred = payload.preferred_region.as_deref().unwrap_or("NJ");
            candidates.sort_by(|a, b| {
                let match_a = a.state.eq_ignore_ascii_case(preferred);
                let match_b = b.state.eq_ignore_ascii_case(preferred);
                match_b
                    .cmp(&match_a)
                    .then_with(|| (b.quantity_on_hand - b.quantity_reserved).cmp(&(a.quantity_on_hand - a.quantity_reserved)))
            });
        }
        LoadBalancingStrategy::SplitFulfillment => {
            candidates.sort_by(|a, b| {
                (b.quantity_on_hand - b.quantity_reserved)
                    .cmp(&(a.quantity_on_hand - a.quantity_reserved))
            });
        }
    }

    // Plan allocation legs before locking
    let mut planned_legs: Vec<(Uuid, String, i32)> = Vec::new();
    if payload.strategy == LoadBalancingStrategy::SplitFulfillment {
        let mut remaining = payload.requested_quantity;
        for cand in &candidates {
            if remaining <= 0 {
                break;
            }
            let avail = cand.quantity_on_hand - cand.quantity_reserved;
            if avail > 0 {
                let take = remaining.min(avail);
                planned_legs.push((cand.warehouse_id, cand.warehouse_code.clone(), take));
                remaining -= take;
            }
        }
        if remaining > 0 {
            return Err(AppError::Conflict(format!(
                "Network-wide stock insufficient; short by {remaining} units"
            )));
        }
    } else {
        let single = candidates
            .iter()
            .find(|c| (c.quantity_on_hand - c.quantity_reserved) >= payload.requested_quantity)
            .ok_or_else(|| {
                AppError::Conflict(
                    "No single facility has enough stock; use SPLIT_FULFILLMENT strategy".into(),
                )
            })?;
        planned_legs.push((
            single.warehouse_id,
            single.warehouse_code.clone(),
            payload.requested_quantity,
        ));
    }

    // DEADLOCK PREVENTION: Sort locks deterministically by warehouse UUID ascending
    planned_legs.sort_by(|a, b| a.0.cmp(&b.0));

    let mut tx = state.pools.write_pool.begin().await?;
    let mut allocated_legs = Vec::with_capacity(planned_legs.len());
    let expires_at = Utc::now() + Duration::minutes(5);

    for (idx, (wh_id, wh_code, qty)) in planned_legs.into_iter().enumerate() {
        let inv = sqlx::query_as::<_, InventoryItem>(
            r#"
            SELECT * FROM inventory_items
            WHERE product_id = $1 AND warehouse_id = $2
            FOR UPDATE
            "#,
        )
        .bind(payload.product_id)
        .bind(wh_id)
        .fetch_one(&mut *tx)
        .await?;

        let available = inv.quantity_on_hand - inv.quantity_reserved;
        if available < qty {
            return Err(AppError::Conflict(format!(
                "Concurrent depletion at {wh_code}: {available} left, needed {qty}"
            )));
        }

        sqlx::query(
            r#"
            UPDATE inventory_items
            SET quantity_reserved = quantity_reserved + $2,
                version = version + 1,
                updated_at = NOW()
            WHERE id = $1
            "#,
        )
        .bind(inv.id)
        .bind(qty)
        .execute(&mut *tx)
        .await?;

        let leg_idem = format!("idem-{}-{}-leg{}", payload.order_id, wh_code, idx);
        let reservation = sqlx::query_as::<_, OrderReservation>(
            r#"
            INSERT INTO order_reservations (
                order_id, idempotency_key, product_id, warehouse_id,
                bin_location_id, reserved_quantity, status, expires_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, 'RESERVED', $7)
            RETURNING *
            "#,
        )
        .bind(&payload.order_id)
        .bind(&leg_idem)
        .bind(payload.product_id)
        .bind(wh_id)
        .bind(inv.bin_location_id)
        .bind(qty)
        .bind(expires_at)
        .fetch_one(&mut *tx)
        .await?;

        allocated_legs.push(AllocatedSplitLeg {
            warehouse_id: wh_id,
            warehouse_code: wh_code,
            allocated_quantity: qty,
            reservation,
        });
    }

    tx.commit().await?;

    let total_allocated = allocated_legs.iter().map(|l| l.allocated_quantity).sum();
    Ok(RoutingAllocationResult {
        strategy_used: payload.strategy,
        database_name: state.pools.database_name.clone(),
        total_allocated,
        legs: allocated_legs,
    })
}
