use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    db::models::{InventoryItem, TransferItem, TransferOrder, TransferStatus},
    error::AppError,
};
use super::routes::{CreateTransferPayload, DispatchTransferPayload, ReceiveTransferPayload};

pub async fn list_transfers(pool: &PgPool) -> Result<Vec<TransferOrder>, AppError> {
    let orders = sqlx::query_as::<_, TransferOrder>(
        "SELECT * FROM transfer_orders ORDER BY created_at DESC",
    )
    .fetch_all(pool)
    .await?;

    Ok(orders)
}

/// 1. CREATE INTER-WAREHOUSE TRANSFER (PENDING)
pub async fn create_transfer(
    pool: &PgPool,
    payload: CreateTransferPayload,
) -> Result<TransferOrder, AppError> {
    if payload.source_warehouse_id == payload.target_warehouse_id {
        return Err(AppError::BadRequest(
            "Source and target warehouses cannot be identical".to_string(),
        ));
    }
    if payload.quantity <= 0 {
        return Err(AppError::BadRequest(
            "Transfer quantity must be greater than zero".to_string(),
        ));
    }

    let mut tx = pool.begin().await?;
    let transfer_number = format!(
        "TRF-2026-{}",
        &Uuid::new_v4().simple().to_string()[..6].to_uppercase()
    );

    let order = sqlx::query_as::<_, TransferOrder>(
        r#"
        INSERT INTO transfer_orders (
            transfer_number, source_warehouse_id, target_warehouse_id, status, carrier, notes
        )
        VALUES ($1, $2, $3, 'PENDING', $4, $5)
        RETURNING *
        "#,
    )
    .bind(transfer_number)
    .bind(payload.source_warehouse_id)
    .bind(payload.target_warehouse_id)
    .bind(payload.carrier)
    .bind(payload.notes)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO transfer_items (
            transfer_order_id, product_id, source_bin_id, target_bin_id, requested_quantity
        )
        VALUES ($1, $2, $3, $4, $5)
        "#,
    )
    .bind(order.id)
    .bind(payload.product_id)
    .bind(payload.source_bin_id)
    .bind(payload.target_bin_id)
    .bind(payload.quantity)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(order)
}

/// 2. DISPATCH TRANSFER (PENDING -> IN_TRANSIT) WITH PESSIMISTIC WRITE LOCK
pub async fn dispatch_transfer(
    pool: &PgPool,
    transfer_id: Uuid,
    payload: DispatchTransferPayload,
) -> Result<TransferOrder, AppError> {
    let mut tx = pool.begin().await?;

    let order = sqlx::query_as::<_, TransferOrder>(
        "SELECT * FROM transfer_orders WHERE id = $1 FOR UPDATE",
    )
    .bind(transfer_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("Transfer order {transfer_id} not found")))?;

    if order.status != TransferStatus::Pending {
        return Err(AppError::Conflict(
            "Only PENDING transfer orders can be dispatched".to_string(),
        ));
    }

    let items = sqlx::query_as::<_, TransferItem>(
        "SELECT * FROM transfer_items WHERE transfer_order_id = $1 FOR UPDATE",
    )
    .bind(transfer_id)
    .fetch_all(&mut *tx)
    .await?;

    for item in items {
        let inv = sqlx::query_as::<_, InventoryItem>(
            r#"
            SELECT * FROM inventory_items
            WHERE warehouse_id = $1 AND product_id = $2 AND bin_location_id = $3
            FOR UPDATE
            "#,
        )
        .bind(order.source_warehouse_id)
        .bind(item.product_id)
        .bind(item.source_bin_id)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::NotFound("Source bin inventory record not found".to_string()))?;

        let available = inv.quantity_on_hand - inv.quantity_reserved;
        if available < item.requested_quantity {
            return Err(AppError::Conflict(format!(
                "Insufficient available stock in source bin: {available} available, requested {}",
                item.requested_quantity
            )));
        }

        sqlx::query(
            r#"
            UPDATE inventory_items
            SET quantity_on_hand = quantity_on_hand - $2,
                quantity_in_transit = quantity_in_transit + $2,
                version = version + 1,
                updated_at = NOW()
            WHERE id = $1
            "#,
        )
        .bind(inv.id)
        .bind(item.requested_quantity)
        .execute(&mut *tx)
        .await?;

        sqlx::query(
            "UPDATE transfer_items SET dispatched_quantity = requested_quantity WHERE id = $1",
        )
        .bind(item.id)
        .execute(&mut *tx)
        .await?;
    }

    let updated = sqlx::query_as::<_, TransferOrder>(
        r#"
        UPDATE transfer_orders
        SET status = 'IN_TRANSIT',
            carrier = $2,
            tracking_number = $3,
            dispatched_at = NOW(),
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(transfer_id)
    .bind(payload.carrier)
    .bind(payload.tracking_number)
    .fetch_one(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(updated)
}

/// 3. RECEIVE TRANSFER (IN_TRANSIT -> RECEIVED | DISCREPANCY)
pub async fn receive_transfer(
    pool: &PgPool,
    transfer_id: Uuid,
    payload: ReceiveTransferPayload,
) -> Result<TransferOrder, AppError> {
    let mut tx = pool.begin().await?;

    let order = sqlx::query_as::<_, TransferOrder>(
        "SELECT * FROM transfer_orders WHERE id = $1 FOR UPDATE",
    )
    .bind(transfer_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("Transfer order {transfer_id} not found")))?;

    if order.status != TransferStatus::InTransit {
        return Err(AppError::Conflict(
            "Only IN_TRANSIT shipments can be received".to_string(),
        ));
    }

    let item = sqlx::query_as::<_, TransferItem>(
        "SELECT * FROM transfer_items WHERE transfer_order_id = $1 LIMIT 1 FOR UPDATE",
    )
    .bind(transfer_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Transfer line item missing".to_string()))?;

    let discrepancy_qty = payload.received_quantity - item.dispatched_quantity;
    let has_discrepancy = discrepancy_qty != 0 || payload.discrepancy_reason.is_some();

    // Clear in-transit count at source warehouse
    sqlx::query(
        r#"
        UPDATE inventory_items
        SET quantity_in_transit = GREATEST(0, quantity_in_transit - $3),
            updated_at = NOW()
        WHERE warehouse_id = $1 AND product_id = $2
        "#,
    )
    .bind(order.source_warehouse_id)
    .bind(item.product_id)
    .bind(item.dispatched_quantity)
    .execute(&mut *tx)
    .await?;

    // Upsert received stock into destination warehouse bin
    sqlx::query(
        r#"
        INSERT INTO inventory_items (warehouse_id, product_id, bin_location_id, quantity_on_hand)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (warehouse_id, product_id, bin_location_id)
        DO UPDATE SET
            quantity_on_hand = inventory_items.quantity_on_hand + EXCLUDED.quantity_on_hand,
            version = inventory_items.version + 1,
            updated_at = NOW()
        "#,
    )
    .bind(order.target_warehouse_id)
    .bind(item.product_id)
    .bind(payload.target_bin_id)
    .bind(payload.received_quantity)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        UPDATE transfer_items
        SET received_quantity = $2,
            discrepancy_quantity = $3,
            target_bin_id = $4,
            inspection_notes = $5
        WHERE id = $1
        "#,
    )
    .bind(item.id)
    .bind(payload.received_quantity)
    .bind(discrepancy_qty)
    .bind(payload.target_bin_id)
    .bind(&payload.inspection_notes)
    .execute(&mut *tx)
    .await?;

    let next_status = if has_discrepancy {
        TransferStatus::Discrepancy
    } else {
        TransferStatus::Received
    };

    let updated = sqlx::query_as::<_, TransferOrder>(
        r#"
        UPDATE transfer_orders
        SET status = $2,
            received_at = NOW(),
            discrepancy_reason = $3,
            is_discrepancy_resolved = $4,
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(transfer_id)
    .bind(next_status)
    .bind(payload.discrepancy_reason)
    .bind(!has_discrepancy)
    .fetch_one(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(updated)
}

/// 4. RESOLVE DISCREPANCY
pub async fn resolve_discrepancy(
    pool: &PgPool,
    transfer_id: Uuid,
    resolution_notes: String,
) -> Result<TransferOrder, AppError> {
    let updated = sqlx::query_as::<_, TransferOrder>(
        r#"
        UPDATE transfer_orders
        SET is_discrepancy_resolved = TRUE,
            discrepancy_resolution_notes = $2,
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(transfer_id)
    .bind(resolution_notes)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("Transfer order {transfer_id} not found")))?;

    Ok(updated)
}
