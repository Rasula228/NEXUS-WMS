export type WarehouseType = 'DISTRIBUTION_CENTER' | 'REGIONAL_DEPOT' | 'TRANSIT_HUB' | 'RETAIL_STORE';

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  type: WarehouseType;
  address: string;
  city: string;
  state: string;
  capacitySqFt: number;
  totalBins: number;
  utilizedBins: number;
  image?: string;
}

export type ZoneType = 'FAST_PICK' | 'BULK_STORAGE' | 'STAGING' | 'COLD_STORAGE' | 'QUARANTINE';

export interface BinLocation {
  id: string;
  warehouseId: string;
  aisle: string;
  rack: string;
  shelf: string;
  bin: string;
  code: string; // e.g. A01-R02-S1-B03
  zone: ZoneType;
  maxWeightKg: number;
  currentWeightKg: number;
  skuOccupied?: string;
  quantityOccupied?: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  barcode: string;
  category: string;
  unitPrice: number;
  weightKg: number;
  unitOfMeasure: string;
  image?: string;
}

export interface InventoryItem {
  id: string;
  warehouseId: string;
  binLocationId: string;
  productId: string;
  quantityOnHand: number;
  quantityReserved: number;
  quantityInTransit: number;
  safetyStockLevel: number;
  reorderPoint: number;
  maxCapacity: number;
  updatedAt: string;
  version: number;
  // joined fields for UI
  product?: Product;
  warehouse?: Warehouse;
  binLocation?: BinLocation;
}

export type TransferStatus = 'PENDING' | 'IN_TRANSIT' | 'RECEIVED' | 'DISCREPANCY' | 'CANCELLED';

export interface TransferItem {
  id: string;
  transferOrderId: string;
  productId: string;
  sourceBinId: string;
  targetBinId?: string;
  requestedQuantity: number;
  dispatchedQuantity: number;
  receivedQuantity: number;
  discrepancyQuantity: number;
  inspectionNotes?: string;
  product?: Product;
  sourceBin?: BinLocation;
  targetBin?: BinLocation;
}

export interface TransferOrder {
  id: string;
  transferNumber: string;
  sourceWarehouseId: string;
  targetWarehouseId: string;
  status: TransferStatus;
  carrier: string;
  trackingNumber?: string;
  dispatchedAt?: string;
  receivedAt?: string;
  notes?: string;
  discrepancyReason?: string;
  isDiscrepancyResolved: boolean;
  discrepancyResolutionNotes?: string;
  createdAt: string;
  items: TransferItem[];
  sourceWarehouse?: Warehouse;
  targetWarehouse?: Warehouse;
}

export type TransferAuditAction =
  | 'ORDER_CREATED'
  | 'SHIPMENT_DISPATCHED'
  | 'DOCK_RECEIVED'
  | 'DISCREPANCY_FLAGGED'
  | 'DISCREPANCY_RESOLVED';

export interface TransferAuditLogEntry {
  id: string;
  transferOrderId: string;
  transferNumber: string;
  action: TransferAuditAction;
  statusAtEvent: TransferStatus;
  timestamp: string;
  actor: string;
  sourceWarehouseName: string;
  targetWarehouseName: string;
  sku: string;
  productName: string;
  quantity: number;
  carrier?: string;
  trackingNumber?: string;
  summary: string;
  details?: string;
}

export type ReservationStatus = 'RESERVED' | 'COMMITTED' | 'RELEASED' | 'EXPIRED';

export interface OrderReservation {
  id: string;
  orderId: string;
  idempotencyKey: string;
  productId: string;
  warehouseId: string;
  binLocationId?: string;
  reservedQuantity: number;
  status: ReservationStatus;
  expiresAt: string;
  paymentIntentId?: string;
  createdAt: string;
}

export type LoadBalancingStrategy = 'SINGLE_HUB' | 'LEAST_LOADED' | 'SPLIT_FULFILLMENT';

export interface FacilityLoadMetric {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  state: string;
  totalOnHand: number;
  totalReserved: number;
  totalAvailable: number;
  loadUtilizationPct: number;
}

export interface ConcurrencySimulationStep {
  id: string;
  timestamp: number;
  workerId: string;
  action: string;
  status: 'PENDING' | 'LOCKED' | 'SUCCESS' | 'CONFLICT' | 'ROLLBACK';
  detail: string;
  warehouseCode?: string;
  stockSnapshot: {
    onHand: number;
    reserved: number;
    available: number;
  };
}
