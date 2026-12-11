use chrono::{Duration, Utc};
use rand::Rng;
use sqlx::PgPool;
use tokio::time::sleep;
use uuid::Uuid;

use crate::{
    db::models::{InventoryItem, OrderReservation, ReservationStatus},
    error::AppError,
    state::AppState,
};
use super::routes::{PaymentResultDto, ProcessPaymentPayload, ReserveStockPayload};

/// RACE-CONDITION-SAFE STOCK RESERVATION ENGINE
/// 1. Bounded Tokio Semaphore backpressure (`state.checkout_permits`)
/// 2. Sub-millisecond Redis Cache Pre-check
/// 3. Distributed Redis Mutex with exponential jitter spin-wait
/// 4. PostgreSQL ACID Transaction (`NexusWMS`) with `SELECT ... FOR UPDATE` + idempotency check
pub async fn reserve_stock_safe(
    state: &AppState,
    payload: ReserveStockPayload,
) -> Result<OrderReservation, AppError> {
    if payload.quantity <= 0 {
        return Err(AppError::BadRequest(
            "Requested quantity must be positive".to_string(),
        ));
    }

    // Bounded concurrency permit prevents Postgres connection pool exhaustion during spikes
    let _permit = state
        .checkout_permits
        .acquire()
        .await
        .map_err(|_| AppError::Conflict("Server under heavy load; retry shortly".into()))?;

    let wh_str = payload.warehouse_id.to_string();
    let prod_str = payload.product_id.to_string();
    let idempotency_key = format!("idem-{}-{}", payload.order_id, payload.product_id);

    // 1. Sub-millisecond Redis availability pre-check
    if let Some(cached_avail) = state.redis.get_cached_available(&wh_str, &prod_str).await? {
        if cached_avail < payload.quantity {
            return Err(AppError::Conflict(format!(
                "Fast pre-check: only {cached_avail} available, requested {}",
                payload.quantity
            )));
        }
    }

    // 2. Acquire Distributed Redis Mutex with exponential backoff + jitter (up to 4 attempts)
    let resource_key = format!("stock:{wh_str}:{prod_str}");
    let lock_token = Uuid::new_v4().to_string();
    let mut acquired = false;
    for attempt in 0..4 {
        if state.redis.acquire_lock(&resource_key, &lock_token, 5000).await? {
            acquired = true;
            break;
        }
        let jitter_ms = rand::thread_rng().gen_range(12..35) * (1 << attempt);
        sleep(std::time::Duration::from_millis(jitter_ms)).await;
    }

    if !acquired {
        return Err(AppError::Conflict(
            "High concurrency contention on warehouse SKU lock. Retry shortly.".to_string(),
        ));
    }

    // 3. Execute PostgreSQL ACID Transaction with Pessimistic Write Lock on primary write_pool
    let tx_result = async {
        let mut tx = state.pools.write_pool.begin().await?;

        // Idempotency guard: return existing reservation if client retried same order_id
        if let Some(existing) = sqlx::query_as::<_, OrderReservation>(
            "SELECT * FROM order_reservations WHERE idempotency_key = $1",
        )
        .bind(&idempotency_key)
        .fetch_optional(&mut *tx)
        .await?
        {
            tx.commit().await?;
            return Ok(existing);
        }

        let inv = sqlx::query_as::<_, InventoryItem>(
            r#"
            SELECT * FROM inventory_items
            WHERE product_id = $1 AND warehouse_id = $2
            FOR UPDATE
            "#,
        )
        .bind(payload.product_id)
        .bind(payload.warehouse_id)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| {
            AppError::NotFound("Inventory record not found for product in warehouse".to_string())
        })?;

        let available = inv.quantity_on_hand - inv.quantity_reserved;
        if available < payload.quantity {
            return Err(AppError::Conflict(format!(
                "Insufficient stock: {available} available, requested {}",
                payload.quantity
            )));
        }

        let new_reserved = inv.quantity_reserved + payload.quantity;
        sqlx::query(
            r#"
            UPDATE inventory_items
            SET quantity_reserved = $2,
                version = version + 1,
                updated_at = NOW()
            WHERE id = $1
            "#,
        )
        .bind(inv.id)
        .bind(new_reserved)
        .execute(&mut *tx)
        .await?;

        let expires_at = Utc::now() + Duration::minutes(5);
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
        .bind(&idempotency_key)
        .bind(payload.product_id)
        .bind(payload.warehouse_id)
        .bind(inv.bin_location_id)
        .bind(payload.quantity)
        .bind(expires_at)
        .fetch_one(&mut *tx)
        .await?;

        tx.commit().await?;

        let next_available = inv.quantity_on_hand - new_reserved;
        let _ = state
            .redis
            .set_cached_available(&wh_str, &prod_str, next_available)
            .await;

        Ok(reservation)
    }
    .await;

    // 4. Always release distributed Redis lock atomically
    let _ = state.redis.release_lock(&resource_key, &lock_token).await;

    tx_result
}

/// 2-PHASE COMMIT UPON DUMMY PAYMENT AUTHORIZATION (4242...)
pub async fn commit_payment_and_stock(
    state: &AppState,
    payload: ProcessPaymentPayload,
) -> Result<PaymentResultDto, AppError> {
    let normalized_card: String = payload
        .card_number
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect();

    if !normalized_card.starts_with("4242") || payload.card_cvc.trim().len() < 3 {
        return Err(AppError::BadRequest(
            "Payment rejected: Use dummy test card 4242-4242-4242-4242".to_string(),
        ));
    }

    let mut tx = state.pools.write_pool.begin().await?;

    let reservation = sqlx::query_as::<_, OrderReservation>(
        r#"
        SELECT * FROM order_reservations
        WHERE id = $1 AND status = 'RESERVED'
        FOR UPDATE
        "#,
    )
    .bind(payload.reservation_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| {
        AppError::NotFound("Active reservation not found or already expired".to_string())
    })?;

    if reservation.expires_at < Utc::now() {
        return Err(AppError::Conflict("Reservation hold TTL has expired".to_string()));
    }

    let inv = sqlx::query_as::<_, InventoryItem>(
        r#"
        SELECT * FROM inventory_items
        WHERE product_id = $1 AND warehouse_id = $2
        FOR UPDATE
        "#,
    )
    .bind(reservation.product_id)
    .bind(reservation.warehouse_id)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        UPDATE inventory_items
        SET quantity_on_hand = GREATEST(0, quantity_on_hand - $2),
            quantity_reserved = GREATEST(0, quantity_reserved - $2),
            version = version + 1,
            updated_at = NOW()
        WHERE id = $1
        "#,
    )
    .bind(inv.id)
    .bind(reservation.reserved_quantity)
    .execute(&mut *tx)
    .await?;

    let payment_intent_id = format!("pi_rust_{}", Utc::now().timestamp_millis());
    let committed = sqlx::query_as::<_, OrderReservation>(
        r#"
        UPDATE order_reservations
        SET status = 'COMMITTED',
            payment_intent_id = $2
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(reservation.id)
    .bind(&payment_intent_id)
    .fetch_one(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok(PaymentResultDto {
        success: true,
        message: format!(
            "Payment authorized: ${:.2} captured via merchant {}. Stock committed in NexusWMS.",
            payload.amount, state.config.payment_gateway_merchant_id
        ),
        reservation: committed,
    })
}

/// RELEASE HOLD BACK TO AVAILABLE POOL
pub async fn release_reservation(
    state: &AppState,
    reservation_id: Uuid,
) -> Result<OrderReservation, AppError> {
    let mut tx = state.pools.write_pool.begin().await?;

    let reservation = sqlx::query_as::<_, OrderReservation>(
        "SELECT * FROM order_reservations WHERE id = $1 FOR UPDATE",
    )
    .bind(reservation_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Reservation not found".to_string()))?;

    if reservation.status != ReservationStatus::Reserved {
        return Ok(reservation);
    }

    sqlx::query(
        r#"
        UPDATE inventory_items
        SET quantity_reserved = GREATEST(0, quantity_reserved - $3),
            version = version + 1,
            updated_at = NOW()
        WHERE product_id = $1 AND warehouse_id = $2
        "#,
    )
    .bind(reservation.product_id)
    .bind(reservation.warehouse_id)
    .bind(reservation.reserved_quantity)
    .execute(&mut *tx)
    .await?;

    let released = sqlx::query_as::<_, OrderReservation>(
        "UPDATE order_reservations SET status = 'RELEASED' WHERE id = $1 RETURNING *",
    )
    .bind(reservation_id)
    .fetch_one(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(released)
}

/// BACKGROUND TTL SWEEPER: Reclaims expired checkout holds atomically
pub async fn expire_stale_reservations(write_pool: &PgPool) -> Result<u64, AppError> {
    let mut tx = write_pool.begin().await?;

    let expired = sqlx::query_as::<_, OrderReservation>(
        r#"
        UPDATE order_reservations
        SET status = 'EXPIRED'
        WHERE status = 'RESERVED' AND expires_at < NOW()
        RETURNING *
        "#,
    )
    .fetch_all(&mut *tx)
    .await?;

    let count = expired.len() as u64;
    for res in expired {
        sqlx::query(
            r#"
            UPDATE inventory_items
            SET quantity_reserved = GREATEST(0, quantity_reserved - $3),
                version = version + 1,
                updated_at = NOW()
            WHERE product_id = $1 AND warehouse_id = $2
            "#,
        )
        .bind(res.product_id)
        .bind(res.warehouse_id)
        .bind(res.reserved_quantity)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(count)
}
