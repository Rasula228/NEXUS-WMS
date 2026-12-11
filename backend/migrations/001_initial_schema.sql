-- ============================================================================
-- NEXUS WMS: POSTGRESQL RELATIONAL SCHEMA (SQLX MIGRATION)
-- ============================================================================

CREATE TYPE transfer_status_enum AS ENUM (
  'PENDING',
  'IN_TRANSIT',
  'RECEIVED',
  'DISCREPANCY',
  'CANCELLED'
);

CREATE TYPE zone_type_enum AS ENUM (
  'FAST_PICK',
  'BULK_STORAGE',
  'STAGING',
  'QUARANTINE'
);

CREATE TYPE reservation_status_enum AS ENUM (
  'RESERVED',
  'COMMITTED',
  'RELEASED',
  'EXPIRED'
);

CREATE TABLE IF NOT EXISTS warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(128) NOT NULL,
  warehouse_type VARCHAR(32) NOT NULL,
  address VARCHAR(256) NOT NULL,
  city VARCHAR(64) NOT NULL,
  state VARCHAR(32) NOT NULL,
  capacity_sqft INT NOT NULL DEFAULT 100000,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bin_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  aisle VARCHAR(8) NOT NULL,
  rack VARCHAR(8) NOT NULL,
  shelf VARCHAR(8) NOT NULL,
  bin VARCHAR(8) NOT NULL,
  code VARCHAR(64) NOT NULL UNIQUE,
  zone zone_type_enum NOT NULL DEFAULT 'FAST_PICK',
  max_weight_kg NUMERIC(10,2) NOT NULL DEFAULT 500.0,
  current_weight_kg NUMERIC(10,2) NOT NULL DEFAULT 0.0,
  CONSTRAINT uq_bin_coordinate UNIQUE (warehouse_id, aisle, rack, shelf, bin)
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(256) NOT NULL,
  barcode VARCHAR(64),
  category VARCHAR(64) NOT NULL,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0.0,
  weight_kg NUMERIC(8,2) NOT NULL DEFAULT 1.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  bin_location_id UUID NOT NULL REFERENCES bin_locations(id) ON DELETE RESTRICT,
  quantity_on_hand INT NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  quantity_reserved INT NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
  quantity_in_transit INT NOT NULL DEFAULT 0 CHECK (quantity_in_transit >= 0),
  safety_stock_level INT NOT NULL DEFAULT 10,
  reorder_point INT NOT NULL DEFAULT 25,
  max_capacity INT NOT NULL DEFAULT 500,
  version INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_inventory_slot UNIQUE (warehouse_id, product_id, bin_location_id)
);

CREATE INDEX IF NOT EXISTS idx_inv_lookup ON inventory_items(product_id, warehouse_id);
CREATE INDEX IF NOT EXISTS idx_inv_safety ON inventory_items((quantity_on_hand - quantity_reserved), safety_stock_level);

CREATE TABLE IF NOT EXISTS transfer_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_number VARCHAR(32) NOT NULL UNIQUE,
  source_warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  target_warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  status transfer_status_enum NOT NULL DEFAULT 'PENDING',
  carrier VARCHAR(64),
  tracking_number VARCHAR(64),
  dispatched_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  notes TEXT,
  discrepancy_reason TEXT,
  is_discrepancy_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  discrepancy_resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trf_source_status ON transfer_orders(source_warehouse_id, status);
CREATE INDEX IF NOT EXISTS idx_trf_target_status ON transfer_orders(target_warehouse_id, status);

CREATE TABLE IF NOT EXISTS transfer_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_order_id UUID NOT NULL REFERENCES transfer_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  source_bin_id UUID NOT NULL REFERENCES bin_locations(id),
  target_bin_id UUID REFERENCES bin_locations(id),
  requested_quantity INT NOT NULL CHECK (requested_quantity > 0),
  dispatched_quantity INT NOT NULL DEFAULT 0,
  received_quantity INT NOT NULL DEFAULT 0,
  discrepancy_quantity INT NOT NULL DEFAULT 0,
  inspection_notes TEXT
);

CREATE TABLE IF NOT EXISTS order_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id VARCHAR(64) NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  product_id UUID NOT NULL REFERENCES products(id),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  bin_location_id UUID REFERENCES bin_locations(id),
  reserved_quantity INT NOT NULL CHECK (reserved_quantity > 0),
  status reservation_status_enum NOT NULL DEFAULT 'RESERVED',
  expires_at TIMESTAMPTZ NOT NULL,
  payment_intent_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_res_status_exp ON order_reservations(status, expires_at);
