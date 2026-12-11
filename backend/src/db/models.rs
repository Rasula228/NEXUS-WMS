use chrono::{DateTime, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, Type};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[sqlx(type_name = "transfer_status_enum", rename_all = "SCREAMING_SNAKE_CASE")]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum TransferStatus {
    Pending,
    InTransit,
    Received,
    Discrepancy,
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[sqlx(type_name = "zone_type_enum", rename_all = "SCREAMING_SNAKE_CASE")]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ZoneType {
    FastPick,
    BulkStorage,
    Staging,
    Quarantine,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[sqlx(type_name = "reservation_status_enum", rename_all = "SCREAMING_SNAKE_CASE")]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ReservationStatus {
    Reserved,
    Committed,
    Released,
    Expired,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Warehouse {
    pub id: Uuid,
    pub code: String,
    pub name: String,
    pub warehouse_type: String,
    pub address: String,
    pub city: String,
    pub state: String,
    pub capacity_sqft: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct BinLocation {
    pub id: Uuid,
    pub warehouse_id: Uuid,
    pub aisle: String,
    pub rack: String,
    pub shelf: String,
    pub bin: String,
    pub code: String,
    pub zone: ZoneType,
    pub max_weight_kg: Decimal,
    pub current_weight_kg: Decimal,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Product {
    pub id: Uuid,
    pub sku: String,
    pub name: String,
    pub barcode: Option<String>,
    pub category: String,
    pub unit_price: Decimal,
    pub weight_kg: Decimal,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct InventoryItem {
    pub id: Uuid,
    pub warehouse_id: Uuid,
    pub product_id: Uuid,
    pub bin_location_id: Uuid,
    pub quantity_on_hand: i32,
    pub quantity_reserved: i32,
    pub quantity_in_transit: i32,
    pub safety_stock_level: i32,
    pub reorder_point: i32,
    pub max_capacity: i32,
    pub version: i32,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct TransferOrder {
    pub id: Uuid,
    pub transfer_number: String,
    pub source_warehouse_id: Uuid,
    pub target_warehouse_id: Uuid,
    pub status: TransferStatus,
    pub carrier: Option<String>,
    pub tracking_number: Option<String>,
    pub dispatched_at: Option<DateTime<Utc>>,
    pub received_at: Option<DateTime<Utc>>,
    pub notes: Option<String>,
    pub discrepancy_reason: Option<String>,
    pub is_discrepancy_resolved: bool,
    pub discrepancy_resolution_notes: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct TransferItem {
    pub id: Uuid,
    pub transfer_order_id: Uuid,
    pub product_id: Uuid,
    pub source_bin_id: Uuid,
    pub target_bin_id: Option<Uuid>,
    pub requested_quantity: i32,
    pub dispatched_quantity: i32,
    pub received_quantity: i32,
    pub discrepancy_quantity: i32,
    pub inspection_notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct OrderReservation {
    pub id: Uuid,
    pub order_id: String,
    pub idempotency_key: String,
    pub product_id: Uuid,
    pub warehouse_id: Uuid,
    pub bin_location_id: Option<Uuid>,
    pub reserved_quantity: i32,
    pub status: ReservationStatus,
    pub expires_at: DateTime<Utc>,
    pub payment_intent_id: Option<String>,
    pub created_at: DateTime<Utc>,
}
