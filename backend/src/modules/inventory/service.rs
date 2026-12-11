use serde::Serialize;
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

use crate::{db::models::InventoryItem, error::AppError};

#[derive(Debug, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct LowStockAlertDto {
    pub inventory_id: Uuid,
    pub sku: String,
    pub product_name: String,
    pub warehouse_id: Uuid,
    pub warehouse_name: String,
    pub available_quantity: i32,
    pub safety_stock_level: i32,
    pub reorder_point: i32,
}

pub async fn list_inventory(
    pool: &PgPool,
    warehouse_id: Option<Uuid>,
) -> Result<Vec<InventoryItem>, AppError> {
    let rows = match warehouse_id {
        Some(wh_id) => {
            sqlx::query_as::<_, InventoryItem>(
                r#"
                SELECT * FROM inventory_items
                WHERE warehouse_id = $1
                ORDER BY (quantity_on_hand - quantity_reserved) ASC
                "#,
            )
            .bind(wh_id)
            .fetch_all(pool)
            .await?
        }
        None => {
            sqlx::query_as::<_, InventoryItem>(
                r#"
                SELECT * FROM inventory_items
                ORDER BY (quantity_on_hand - quantity_reserved) ASC
                "#,
            )
            .fetch_all(pool)
            .await?
        }
    };
    Ok(rows)
}

pub async fn fetch_low_stock_alerts(
    pool: &PgPool,
    warehouse_id: Option<Uuid>,
) -> Result<Vec<LowStockAlertDto>, AppError> {
    let rows = sqlx::query_as::<_, LowStockAlertDto>(
        r#"
        SELECT
            inv.id AS inventory_id,
            p.sku,
            p.name AS product_name,
            w.id AS warehouse_id,
            w.name AS warehouse_name,
            (inv.quantity_on_hand - inv.quantity_reserved) AS available_quantity,
            inv.safety_stock_level,
            inv.reorder_point
        FROM inventory_items inv
        INNER JOIN products p ON p.id = inv.product_id
        INNER JOIN warehouses w ON w.id = inv.warehouse_id
        WHERE (inv.quantity_on_hand - inv.quantity_reserved) <= inv.safety_stock_level
          AND ($1::uuid IS NULL OR inv.warehouse_id = $1)
        ORDER BY (inv.quantity_on_hand - inv.quantity_reserved) ASC
        "#,
    )
    .bind(warehouse_id)
    .fetch_all(pool)
    .await?;

    Ok(rows)
}

pub async fn update_safety_thresholds(
    pool: &PgPool,
    inventory_id: Uuid,
    safety_stock_level: i32,
    reorder_point: i32,
) -> Result<InventoryItem, AppError> {
    if safety_stock_level < 0 || reorder_point < 0 {
        return Err(AppError::BadRequest(
            "Safety stock and reorder point must be non-negative".to_string(),
        ));
    }

    let updated = sqlx::query_as::<_, InventoryItem>(
        r#"
        UPDATE inventory_items
        SET safety_stock_level = $2,
            reorder_point = $3,
            version = version + 1,
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(inventory_id)
    .bind(safety_stock_level)
    .bind(reorder_point)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("Inventory item {inventory_id} not found")))?;

    Ok(updated)
}

pub async fn adjust_on_hand(
    pool: &PgPool,
    inventory_id: Uuid,
    quantity_on_hand: i32,
) -> Result<InventoryItem, AppError> {
    if quantity_on_hand < 0 {
        return Err(AppError::BadRequest(
            "Quantity on hand cannot be negative".to_string(),
        ));
    }

    let updated = sqlx::query_as::<_, InventoryItem>(
        r#"
        UPDATE inventory_items
        SET quantity_on_hand = $2,
            version = version + 1,
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(inventory_id)
    .bind(quantity_on_hand)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("Inventory item {inventory_id} not found")))?;

    Ok(updated)
}
