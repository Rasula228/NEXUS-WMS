-- ============================================================================
-- NEXUS WMS: IDEMPOTENT SEED DATA FOR DATABASE `NexusWMS`
-- ============================================================================

INSERT INTO warehouses (id, code, name, warehouse_type, address, city, state, capacity_sqft)
VALUES
  ('11111111-1111-1111-1111-111111111001', 'ORD-DC-01', 'Chicago Mega Distribution Center', 'DC', '4800 Logistics Pkwy', 'Chicago', 'IL', 450000),
  ('11111111-1111-1111-1111-111111111002', 'RNO-REG-02', 'Reno West Regional Depot', 'REGIONAL_DEPOT', '1290 Sierra Blvd', 'Reno', 'NV', 210000),
  ('11111111-1111-1111-1111-111111111003', 'EWR-HUB-03', 'Newark Northeast Transit Hub', 'TRANSIT_HUB', '700 Portway Ave', 'Newark', 'NJ', 140000),
  ('11111111-1111-1111-1111-111111111004', 'NYC-STR-04', 'Manhattan Flagship Store', 'RETAIL_STORE', '520 Broadway', 'New York', 'NY', 24000)
ON CONFLICT (code) DO NOTHING;

INSERT INTO products (id, sku, name, category, unit_price, weight_kg)
VALUES
  ('22222222-2222-2222-2222-222222222001', 'SKU-AERO-99', 'AeroPro Wireless ANC Headphones', 'Audio', 349.00, 0.45),
  ('22222222-2222-2222-2222-222222222002', 'SKU-ULT-G4', 'UltraView 34" Curved OLED Monitor', 'Displays', 899.00, 8.20),
  ('22222222-2222-2222-2222-222222222003', 'SKU-VOLT-1K', 'VoltCore 1000W Portable Power Station', 'Energy', 649.00, 11.40),
  ('22222222-2222-2222-2222-222222222004', 'SKU-NEO-X1', 'KeyChron Neo X1 Mechanical Keyboard', 'Peripherals', 179.00, 1.35),
  ('22222222-2222-2222-2222-222222222005', 'SKU-LUM-R5', 'Lumina R5 Mirrorless Creator Camera', 'Optics', 1499.00, 0.85)
ON CONFLICT (sku) DO NOTHING;
