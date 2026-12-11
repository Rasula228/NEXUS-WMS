import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  Warehouse,
  Product,
  BinLocation,
  InventoryItem,
  TransferOrder,
  TransferStatus,
  TransferAuditLogEntry,
  OrderReservation,
  ConcurrencySimulationStep,
  LoadBalancingStrategy,
  FacilityLoadMetric,
} from '../types/wms';
import {
  INITIAL_WAREHOUSES,
  INITIAL_PRODUCTS,
  INITIAL_BINS,
  INITIAL_INVENTORY,
  INITIAL_TRANSFERS,
} from '../data/initialData';

function buildInitialTransferAuditLogs(): TransferAuditLogEntry[] {
  const entries: TransferAuditLogEntry[] = [];
  for (const order of INITIAL_TRANSFERS) {
    const srcName =
      INITIAL_WAREHOUSES.find((w) => w.id === order.sourceWarehouseId)?.name ||
      order.sourceWarehouseId;
    const dstName =
      INITIAL_WAREHOUSES.find((w) => w.id === order.targetWarehouseId)?.name ||
      order.targetWarehouseId;
    const firstItem = order.items[0];
    const prod = INITIAL_PRODUCTS.find((p) => p.id === firstItem?.productId);
    const sku = prod?.sku || 'SKU-UNKNOWN';
    const productName = prod?.name || 'Inventory Item';
    const qty = firstItem?.requestedQuantity || 0;

    entries.push({
      id: `audit-${order.id}-created`,
      transferOrderId: order.id,
      transferNumber: order.transferNumber,
      action: 'ORDER_CREATED',
      statusAtEvent: 'PENDING',
      timestamp: order.createdAt,
      actor: 'Inventory Planner',
      sourceWarehouseName: srcName,
      targetWarehouseName: dstName,
      sku,
      productName,
      quantity: qty,
      carrier: order.carrier,
      summary: `Transfer order ${order.transferNumber} created for ${qty} units (${sku})`,
      details: order.notes,
    });

    if (order.dispatchedAt) {
      entries.push({
        id: `audit-${order.id}-dispatched`,
        transferOrderId: order.id,
        transferNumber: order.transferNumber,
        action: 'SHIPMENT_DISPATCHED',
        statusAtEvent: 'IN_TRANSIT',
        timestamp: order.dispatchedAt,
        actor: 'Outbound Dispatch Desk',
        sourceWarehouseName: srcName,
        targetWarehouseName: dstName,
        sku,
        productName,
        quantity: firstItem?.dispatchedQuantity || qty,
        carrier: order.carrier,
        trackingNumber: order.trackingNumber,
        summary: `Dispatched ${firstItem?.dispatchedQuantity || qty} units via ${order.carrier}`,
        details: order.trackingNumber ? `Tracking #${order.trackingNumber}` : undefined,
      });
    }

    if (order.receivedAt) {
      const hasDiscrepancy = order.status === 'DISCREPANCY';
      entries.push({
        id: `audit-${order.id}-received`,
        transferOrderId: order.id,
        transferNumber: order.transferNumber,
        action: hasDiscrepancy ? 'DISCREPANCY_FLAGGED' : 'DOCK_RECEIVED',
        statusAtEvent: hasDiscrepancy ? 'DISCREPANCY' : 'RECEIVED',
        timestamp: order.receivedAt,
        actor: 'Receiving Dock Inspector',
        sourceWarehouseName: srcName,
        targetWarehouseName: dstName,
        sku,
        productName,
        quantity: firstItem?.receivedQuantity ?? qty,
        carrier: order.carrier,
        trackingNumber: order.trackingNumber,
        summary: hasDiscrepancy
          ? `Received ${firstItem?.receivedQuantity ?? 0}/${firstItem?.dispatchedQuantity ?? qty} units — Discrepancy flagged (${firstItem?.discrepancyQuantity ?? 0})`
          : `Confirmed full dock receipt of ${firstItem?.receivedQuantity ?? qty} units`,
        details: order.discrepancyReason || firstItem?.inspectionNotes,
      });
    }
  }

  return entries.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );
}

interface CreateTransferInput {
  sourceWarehouseId: string;
  targetWarehouseId: string;
  productId: string;
  sourceBinId: string;
  targetBinId?: string;
  quantity: number;
  carrier: string;
  notes?: string;
}

interface ReceiveTransferInput {
  orderId: string;
  receivedQuantity: number;
  conditionNotes?: string;
  targetBinId: string;
  hasDiscrepancy: boolean;
  discrepancyReason?: string;
}

interface WmsContextType {
  warehouses: Warehouse[];
  products: Product[];
  bins: BinLocation[];
  inventory: InventoryItem[];
  transfers: TransferOrder[];
  transferAuditLogs: TransferAuditLogEntry[];
  reservations: OrderReservation[];
  concurrencyLogs: ConcurrencySimulationStep[];
  selectedWarehouseId: string;
  setSelectedWarehouseId: (id: string) => void;

  // Actions
  createTransfer: (input: CreateTransferInput) => Promise<TransferOrder>;
  dispatchTransfer: (orderId: string, carrier: string, trackingNumber: string) => Promise<void>;
  receiveTransfer: (input: ReceiveTransferInput) => Promise<void>;
  resolveDiscrepancy: (orderId: string, action: string, notes: string) => Promise<void>;
  updateSafetyStock: (inventoryId: string, safetyStock: number, reorderPoint: number) => void;
  adjustInventoryStock: (inventoryId: string, newOnHand: number) => void;
  updateBinCapacity: (binId: string, weightKg: number) => void;
  reserveStockHold: (productId: string, warehouseId: string, quantity: number) => Promise<OrderReservation>;
  releaseReservationHold: (reservationId: string) => void;
  sweepExpiredReservations: () => number;
  computeFacilityLoadMetrics: (productId?: string) => FacilityLoadMetric[];
  checkoutWithDummyPayment: (input: {
    reservationId: string;
    cardNumber: string;
    cardExpiry: string;
    cardCvc: string;
    amount: number;
  }) => Promise<{ success: boolean; message: string }>;
  simulateConcurrentCheckout: (options: {
    productId: string;
    warehouseId: string;
    workerCount: number;
    unitsPerWorker: number;
    mode: 'PESSIMISTIC_LOCK' | 'DIRTY_READ';
    distributionStrategy?: LoadBalancingStrategy;
  }) => Promise<void>;
  resetToInitialData: () => void;
}

const WmsContext = createContext<WmsContextType | null>(null);

export const WmsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [warehouses, setWarehouses] = useState<Warehouse[]>(() => {
    const saved = localStorage.getItem('nexus_wms_warehouses');
    return saved ? JSON.parse(saved) : INITIAL_WAREHOUSES;
  });

  const [products] = useState<Product[]>(INITIAL_PRODUCTS);

  const [bins, setBins] = useState<BinLocation[]>(() => {
    const saved = localStorage.getItem('nexus_wms_bins');
    return saved ? JSON.parse(saved) : INITIAL_BINS;
  });

  const [inventory, setInventory] = useState<InventoryItem[]>(() => {
    const saved = localStorage.getItem('nexus_wms_inventory');
    return saved ? JSON.parse(saved) : INITIAL_INVENTORY;
  });

  const [transfers, setTransfers] = useState<TransferOrder[]>(() => {
    const saved = localStorage.getItem('nexus_wms_transfers');
    return saved ? JSON.parse(saved) : INITIAL_TRANSFERS;
  });

  const [transferAuditLogs, setTransferAuditLogs] = useState<TransferAuditLogEntry[]>(() => {
    const saved = localStorage.getItem('nexus_wms_transfer_audit_logs');
    return saved ? JSON.parse(saved) : buildInitialTransferAuditLogs();
  });

  const [reservations, setReservations] = useState<OrderReservation[]>([]);
  const [concurrencyLogs, setConcurrencyLogs] = useState<ConcurrencySimulationStep[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('wh-ord');

  // Sync to local storage
  useEffect(() => {
    localStorage.setItem('nexus_wms_inventory', JSON.stringify(inventory));
  }, [inventory]);

  useEffect(() => {
    localStorage.setItem('nexus_wms_transfers', JSON.stringify(transfers));
  }, [transfers]);

  useEffect(() => {
    localStorage.setItem('nexus_wms_transfer_audit_logs', JSON.stringify(transferAuditLogs));
  }, [transferAuditLogs]);

  useEffect(() => {
    localStorage.setItem('nexus_wms_bins', JSON.stringify(bins));
  }, [bins]);

  const sweepExpiredReservations = useCallback((): number => {
    const now = Date.now();
    const expired = reservations.filter(
      (r) => r.status === 'RESERVED' && new Date(r.expiresAt).getTime() <= now,
    );
    if (expired.length === 0) return 0;

    setInventory((prev) =>
      prev.map((inv) => {
        const reclaimQty = expired
          .filter((r) => r.productId === inv.productId && r.warehouseId === inv.warehouseId)
          .reduce((acc, r) => acc + r.reservedQuantity, 0);
        if (reclaimQty === 0) return inv;
        return {
          ...inv,
          quantityReserved: Math.max(0, inv.quantityReserved - reclaimQty),
          version: inv.version + 1,
          updatedAt: new Date().toISOString(),
        };
      }),
    );

    const expiredIds = new Set(expired.map((e) => e.id));
    setReservations((prev) =>
      prev.map((r) => (expiredIds.has(r.id) ? { ...r, status: 'EXPIRED' } : r)),
    );

    return expired.length;
  }, [reservations]);

  // Background TTL sweeper every 15s (mirrors Rust Tokio background interval)
  useEffect(() => {
    const timer = setInterval(() => {
      sweepExpiredReservations();
    }, 15000);
    return () => clearInterval(timer);
  }, [sweepExpiredReservations]);

  const computeFacilityLoadMetrics = useCallback(
    (productId?: string): FacilityLoadMetric[] => {
      return warehouses
        .map((w) => {
          const items = inventory.filter(
            (i) => i.warehouseId === w.id && (!productId || i.productId === productId),
          );
          const totalOnHand = items.reduce((acc, i) => acc + i.quantityOnHand, 0);
          const totalReserved = items.reduce((acc, i) => acc + i.quantityReserved, 0);
          const totalAvailable = totalOnHand - totalReserved;
          const loadUtilizationPct =
            totalOnHand > 0
              ? Math.round((totalReserved / totalOnHand) * 1000) / 10
              : 0;

          return {
            warehouseId: w.id,
            warehouseCode: w.code,
            warehouseName: w.name,
            state: w.state,
            totalOnHand,
            totalReserved,
            totalAvailable,
            loadUtilizationPct,
          };
        })
        .sort((a, b) => a.loadUtilizationPct - b.loadUtilizationPct || b.totalAvailable - a.totalAvailable);
    },
    [warehouses, inventory],
  );

  // Enrich inventory items with joined relational data
  const enrichedInventory = inventory.map((inv) => ({
    ...inv,
    product: products.find((p) => p.id === inv.productId),
    warehouse: warehouses.find((w) => w.id === inv.warehouseId),
    binLocation: bins.find((b) => b.id === inv.binLocationId),
  }));

  // Enrich transfers with joined relational data
  const enrichedTransfers = transfers.map((trf) => ({
    ...trf,
    sourceWarehouse: warehouses.find((w) => w.id === trf.sourceWarehouseId),
    targetWarehouse: warehouses.find((w) => w.id === trf.targetWarehouseId),
    items: trf.items.map((item) => ({
      ...item,
      product: products.find((p) => p.id === item.productId),
      sourceBin: bins.find((b) => b.id === item.sourceBinId),
      targetBin: bins.find((b) => b.id === item.targetBinId),
    })),
  }));

  const createTransfer = async (input: CreateTransferInput): Promise<TransferOrder> => {
    const count = transfers.length;
    const transferNumber = `TRF-2026-${String(count + 43).padStart(4, '0')}`;
    const nowIso = new Date().toISOString();
    const orderId = `trf-${Date.now()}`;

    const newOrder: TransferOrder = {
      id: orderId,
      transferNumber,
      sourceWarehouseId: input.sourceWarehouseId,
      targetWarehouseId: input.targetWarehouseId,
      status: 'PENDING',
      carrier: input.carrier,
      notes: input.notes,
      isDiscrepancyResolved: false,
      createdAt: nowIso,
      items: [
        {
          id: `ti-${Date.now()}`,
          transferOrderId: orderId,
          productId: input.productId,
          sourceBinId: input.sourceBinId,
          targetBinId: input.targetBinId,
          requestedQuantity: input.quantity,
          dispatchedQuantity: 0,
          receivedQuantity: 0,
          discrepancyQuantity: 0,
        },
      ],
    };

    const srcName = warehouses.find((w) => w.id === input.sourceWarehouseId)?.name || input.sourceWarehouseId;
    const dstName = warehouses.find((w) => w.id === input.targetWarehouseId)?.name || input.targetWarehouseId;
    const prod = products.find((p) => p.id === input.productId);

    setTransfers((prev) => [newOrder, ...prev]);
    setTransferAuditLogs((prev) => [
      {
        id: `audit-${Date.now()}-create`,
        transferOrderId: orderId,
        transferNumber,
        action: 'ORDER_CREATED',
        statusAtEvent: 'PENDING',
        timestamp: nowIso,
        actor: 'Inventory Planner',
        sourceWarehouseName: srcName,
        targetWarehouseName: dstName,
        sku: prod?.sku || 'SKU',
        productName: prod?.name || 'Product',
        quantity: input.quantity,
        carrier: input.carrier,
        summary: `Transfer order ${transferNumber} created for ${input.quantity} units (${prod?.sku || 'SKU'})`,
        details: input.notes || undefined,
      },
      ...prev,
    ]);
    return newOrder;
  };

  const dispatchTransfer = async (orderId: string, carrier: string, trackingNumber: string) => {
    const order = transfers.find((t) => t.id === orderId);
    if (!order) return;
    const nowIso = new Date().toISOString();

    setInventory((prev) =>
      prev.map((inv) => {
        const matchingItem = order.items.find(
          (item) =>
            item.productId === inv.productId &&
            inv.warehouseId === order.sourceWarehouseId &&
            inv.binLocationId === item.sourceBinId,
        );

        if (matchingItem) {
          return {
            ...inv,
            quantityOnHand: Math.max(0, inv.quantityOnHand - matchingItem.requestedQuantity),
            quantityInTransit: inv.quantityInTransit + matchingItem.requestedQuantity,
            updatedAt: nowIso,
          };
        }
        return inv;
      }),
    );

    setTransfers((prev) =>
      prev.map((t) => {
        if (t.id === orderId) {
          return {
            ...t,
            status: 'IN_TRANSIT' as TransferStatus,
            carrier,
            trackingNumber,
            dispatchedAt: nowIso,
            items: t.items.map((i) => ({
              ...i,
              dispatchedQuantity: i.requestedQuantity,
            })),
          };
        }
        return t;
      }),
    );

    const firstItem = order.items[0];
    const srcName = warehouses.find((w) => w.id === order.sourceWarehouseId)?.name || order.sourceWarehouseId;
    const dstName = warehouses.find((w) => w.id === order.targetWarehouseId)?.name || order.targetWarehouseId;
    const prod = products.find((p) => p.id === firstItem?.productId);
    const qty = firstItem?.requestedQuantity || 0;

    setTransferAuditLogs((prev) => [
      {
        id: `audit-${Date.now()}-dispatch`,
        transferOrderId: order.id,
        transferNumber: order.transferNumber,
        action: 'SHIPMENT_DISPATCHED',
        statusAtEvent: 'IN_TRANSIT',
        timestamp: nowIso,
        actor: 'Outbound Dispatch Desk',
        sourceWarehouseName: srcName,
        targetWarehouseName: dstName,
        sku: prod?.sku || 'SKU',
        productName: prod?.name || 'Product',
        quantity: qty,
        carrier,
        trackingNumber,
        summary: `Dispatched ${qty} units via ${carrier}`,
        details: `Tracking #${trackingNumber} · Stock moved to in-transit`,
      },
      ...prev,
    ]);
  };

  const receiveTransfer = async (input: ReceiveTransferInput) => {
    const order = transfers.find((t) => t.id === input.orderId);
    if (!order) return;
    const nowIso = new Date().toISOString();

    const firstItem = order.items[0];
    const dispatchedQty = firstItem.dispatchedQuantity || firstItem.requestedQuantity;
    const receivedQty = input.receivedQuantity;
    const discrepancyQty = receivedQty - dispatchedQty;
    const hasDiscrepancy = discrepancyQty !== 0 || input.hasDiscrepancy;

    setInventory((prev) => {
      const updated = prev.map((inv) => {
        if (
          inv.productId === firstItem.productId &&
          inv.warehouseId === order.sourceWarehouseId
        ) {
          return {
            ...inv,
            quantityInTransit: Math.max(0, inv.quantityInTransit - dispatchedQty),
            updatedAt: nowIso,
          };
        }
        return inv;
      });

      const targetItemIndex = updated.findIndex(
        (inv) =>
          inv.productId === firstItem.productId &&
          inv.warehouseId === order.targetWarehouseId,
      );

      if (targetItemIndex >= 0) {
        updated[targetItemIndex] = {
          ...updated[targetItemIndex],
          quantityOnHand: updated[targetItemIndex].quantityOnHand + receivedQty,
          binLocationId: input.targetBinId || updated[targetItemIndex].binLocationId,
          updatedAt: nowIso,
        };
      } else {
        updated.push({
          id: `inv-${Date.now()}`,
          warehouseId: order.targetWarehouseId,
          productId: firstItem.productId,
          binLocationId: input.targetBinId,
          quantityOnHand: receivedQty,
          quantityReserved: 0,
          quantityInTransit: 0,
          safetyStockLevel: 10,
          reorderPoint: 20,
          maxCapacity: 200,
          updatedAt: nowIso,
          version: 1,
        });
      }

      return updated;
    });

    const nextStatus: TransferStatus = hasDiscrepancy ? 'DISCREPANCY' : 'RECEIVED';
    const resolvedReason = hasDiscrepancy
      ? input.discrepancyReason || 'Shortage or damaged goods noted during inspection'
      : undefined;

    setTransfers((prev) =>
      prev.map((t) => {
        if (t.id === input.orderId) {
          return {
            ...t,
            status: nextStatus,
            receivedAt: nowIso,
            discrepancyReason: resolvedReason,
            isDiscrepancyResolved: !hasDiscrepancy,
            items: t.items.map((i) => ({
              ...i,
              receivedQuantity: receivedQty,
              discrepancyQuantity: discrepancyQty,
              inspectionNotes: input.conditionNotes,
              targetBinId: input.targetBinId,
            })),
          };
        }
        return t;
      }),
    );

    const srcName = warehouses.find((w) => w.id === order.sourceWarehouseId)?.name || order.sourceWarehouseId;
    const dstName = warehouses.find((w) => w.id === order.targetWarehouseId)?.name || order.targetWarehouseId;
    const prod = products.find((p) => p.id === firstItem.productId);
    const targetBinCode = bins.find((b) => b.id === input.targetBinId)?.code;

    setTransferAuditLogs((prev) => [
      {
        id: `audit-${Date.now()}-receive`,
        transferOrderId: order.id,
        transferNumber: order.transferNumber,
        action: hasDiscrepancy ? 'DISCREPANCY_FLAGGED' : 'DOCK_RECEIVED',
        statusAtEvent: nextStatus,
        timestamp: nowIso,
        actor: 'Receiving Dock Inspector',
        sourceWarehouseName: srcName,
        targetWarehouseName: dstName,
        sku: prod?.sku || 'SKU',
        productName: prod?.name || 'Product',
        quantity: receivedQty,
        carrier: order.carrier,
        trackingNumber: order.trackingNumber,
        summary: hasDiscrepancy
          ? `Received ${receivedQty}/${dispatchedQty} units — Discrepancy flagged (${discrepancyQty})`
          : `Confirmed full dock receipt of ${receivedQty} units${targetBinCode ? ` into ${targetBinCode}` : ''}`,
        details: [resolvedReason, input.conditionNotes].filter(Boolean).join(' · ') || undefined,
      },
      ...prev,
    ]);
  };

  const resolveDiscrepancy = async (orderId: string, action: string, notes: string) => {
    const order = transfers.find((t) => t.id === orderId);
    const nowIso = new Date().toISOString();

    setTransfers((prev) =>
      prev.map((t) => {
        if (t.id === orderId) {
          return {
            ...t,
            isDiscrepancyResolved: true,
            discrepancyResolutionNotes: `Action: ${action}. Details: ${notes}`,
          };
        }
        return t;
      }),
    );

    if (order) {
      const firstItem = order.items[0];
      const srcName = warehouses.find((w) => w.id === order.sourceWarehouseId)?.name || order.sourceWarehouseId;
      const dstName = warehouses.find((w) => w.id === order.targetWarehouseId)?.name || order.targetWarehouseId;
      const prod = products.find((p) => p.id === firstItem?.productId);

      setTransferAuditLogs((prev) => [
        {
          id: `audit-${Date.now()}-resolve`,
          transferOrderId: order.id,
          transferNumber: order.transferNumber,
          action: 'DISCREPANCY_RESOLVED',
          statusAtEvent: 'DISCREPANCY',
          timestamp: nowIso,
          actor: 'Audit & Claims Manager',
          sourceWarehouseName: srcName,
          targetWarehouseName: dstName,
          sku: prod?.sku || 'SKU',
          productName: prod?.name || 'Product',
          quantity: Math.abs(firstItem?.discrepancyQuantity || firstItem?.requestedQuantity || 0),
          carrier: order.carrier,
          trackingNumber: order.trackingNumber,
          summary: `Discrepancy audit settled via ${action.replace(/_/g, ' ')}`,
          details: notes || 'Audit case closed by operations manager.',
        },
        ...prev,
      ]);
    }
  };

  const updateSafetyStock = (inventoryId: string, safetyStock: number, reorderPoint: number) => {
    setInventory((prev) =>
      prev.map((inv) =>
        inv.id === inventoryId
          ? { ...inv, safetyStockLevel: safetyStock, reorderPoint, updatedAt: new Date().toISOString() }
          : inv,
      ),
    );
  };

  const adjustInventoryStock = (inventoryId: string, newOnHand: number) => {
    setInventory((prev) =>
      prev.map((inv) =>
        inv.id === inventoryId
          ? { ...inv, quantityOnHand: Math.max(0, newOnHand), updatedAt: new Date().toISOString() }
          : inv,
      ),
    );
  };

  const updateBinCapacity = (binId: string, weightKg: number) => {
    setBins((prev) =>
      prev.map((b) => (b.id === binId ? { ...b, currentWeightKg: weightKg } : b)),
    );
  };

  const reserveStockHold = async (
    productId: string,
    warehouseId: string,
    quantity: number,
  ): Promise<OrderReservation> => {
    const inv = inventory.find(
      (i) => i.productId === productId && i.warehouseId === warehouseId,
    );

    if (!inv) {
      throw new Error('Inventory record not found in specified location.');
    }

    const available = inv.quantityOnHand - inv.quantityReserved;
    if (available < quantity) {
      throw new Error(`Insufficient stock. Only ${available} available, requested ${quantity}.`);
    }

    setInventory((prev) =>
      prev.map((item) => {
        if (item.id === inv.id) {
          return {
            ...item,
            quantityReserved: item.quantityReserved + quantity,
            version: item.version + 1,
            updatedAt: new Date().toISOString(),
          };
        }
        return item;
      }),
    );

    const orderId = `ORD-${Math.floor(100000 + Math.random() * 900000)}`;
    const newReservation: OrderReservation = {
      id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orderId,
      idempotencyKey: `idem-${orderId}-${productId}`,
      productId,
      warehouseId,
      binLocationId: inv.binLocationId,
      reservedQuantity: quantity,
      status: 'RESERVED',
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      createdAt: new Date().toISOString(),
    };

    setReservations((prev) => [newReservation, ...prev]);
    return newReservation;
  };

  const releaseReservationHold = (reservationId: string) => {
    const res = reservations.find((r) => r.id === reservationId);
    if (!res || res.status !== 'RESERVED') return;

    setInventory((prev) =>
      prev.map((inv) => {
        if (inv.productId === res.productId && inv.warehouseId === res.warehouseId) {
          return {
            ...inv,
            quantityReserved: Math.max(0, inv.quantityReserved - res.reservedQuantity),
            version: inv.version + 1,
            updatedAt: new Date().toISOString(),
          };
        }
        return inv;
      }),
    );

    setReservations((prev) =>
      prev.map((r) => (r.id === reservationId ? { ...r, status: 'RELEASED' } : r)),
    );
  };

  const checkoutWithDummyPayment = async (input: {
    reservationId: string;
    cardNumber: string;
    cardExpiry: string;
    cardCvc: string;
    amount: number;
  }): Promise<{ success: boolean; message: string }> => {
    const res = reservations.find((r) => r.id === input.reservationId);
    if (!res) {
      return { success: false, message: 'Reservation session expired or invalid.' };
    }

    const cleanCard = input.cardNumber.replace(/\s+/g, '');
    if (!cleanCard.startsWith('4242')) {
      return {
        success: false,
        message: 'Payment Gateway Error: Invalid card credentials. Use 4242-4242-4242-4242 for dummy sandbox authorization.',
      };
    }

    setInventory((prev) =>
      prev.map((inv) => {
        if (inv.productId === res.productId && inv.warehouseId === res.warehouseId) {
          return {
            ...inv,
            quantityOnHand: Math.max(0, inv.quantityOnHand - res.reservedQuantity),
            quantityReserved: Math.max(0, inv.quantityReserved - res.reservedQuantity),
            version: inv.version + 1,
            updatedAt: new Date().toISOString(),
          };
        }
        return inv;
      }),
    );

    setReservations((prev) =>
      prev.map((r) =>
        r.id === input.reservationId
          ? {
              ...r,
              status: 'COMMITTED',
              paymentIntentId: `pi_rust_4242_${Date.now()}`,
            }
          : r,
      ),
    );

    return {
      success: true,
      message: `Payment authorized: $${input.amount.toFixed(2)} captured on Test Visa (Ending in 4242). Stock committed in NexusWMS.`,
    };
  };

  /**
   * RACE CONDITION & LOAD DISTRIBUTION SIMULATOR
   * Compares Single-Hub Hot-Row vs Least-Loaded Multi-Hub & Deadlock-Free Split Fulfillment
   */
  const simulateConcurrentCheckout = async (options: {
    productId: string;
    warehouseId: string;
    workerCount: number;
    unitsPerWorker: number;
    mode: 'PESSIMISTIC_LOCK' | 'DIRTY_READ';
    distributionStrategy?: LoadBalancingStrategy;
  }) => {
    const {
      productId,
      warehouseId,
      workerCount,
      unitsPerWorker,
      mode,
      distributionStrategy = 'SINGLE_HUB',
    } = options;

    const matchingRecords = inventory.filter((i) => i.productId === productId);
    if (matchingRecords.length === 0) return;

    setConcurrencyLogs([]);
    const logs: ConcurrencySimulationStep[] = [];
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    // Mutable local working copy across warehouses for this product
    const workingSlots = matchingRecords.map((item) => ({
      ...item,
      warehouseCode: warehouses.find((w) => w.id === item.warehouseId)?.code || item.warehouseId,
    }));

    const targetSlot = workingSlots.find((s) => s.warehouseId === warehouseId) || workingSlots[0];
    const networkOnHand = workingSlots.reduce((acc, s) => acc + s.quantityOnHand, 0);
    const networkReserved = workingSlots.reduce((acc, s) => acc + s.quantityReserved, 0);

    logs.push({
      id: `step-init`,
      timestamp: Date.now(),
      workerId: 'System',
      warehouseCode: distributionStrategy === 'SINGLE_HUB' ? targetSlot.warehouseCode : 'MULTI-HUB',
      action: `Initialization (${mode === 'PESSIMISTIC_LOCK' ? 'SQLx SELECT FOR UPDATE + Redis' : 'Unsafe Dirty Read'} · ${distributionStrategy.replace('_', ' ')})`,
      status: 'PENDING',
      detail:
        distributionStrategy === 'SINGLE_HUB'
          ? `DB NexusWMS Write Pool active. Hot-row target ${targetSlot.warehouseCode}: onHand=${targetSlot.quantityOnHand}, reserved=${targetSlot.quantityReserved}, avail=${targetSlot.quantityOnHand - targetSlot.quantityReserved}. ${workerCount} Tokio workers x ${unitsPerWorker} unit(s).`
          : `Load Balancer active across ${workingSlots.length} hubs. Network avail=${networkOnHand - networkReserved} units. Distributing ${workerCount} concurrent shoppers without hot-row contention.`,
      stockSnapshot: {
        onHand: distributionStrategy === 'SINGLE_HUB' ? targetSlot.quantityOnHand : networkOnHand,
        reserved: distributionStrategy === 'SINGLE_HUB' ? targetSlot.quantityReserved : networkReserved,
        available:
          distributionStrategy === 'SINGLE_HUB'
            ? targetSlot.quantityOnHand - targetSlot.quantityReserved
            : networkOnHand - networkReserved,
      },
    });
    setConcurrencyLogs([...logs]);
    await delay(260);

    if (mode === 'PESSIMISTIC_LOCK') {
      for (let i = 1; i <= workerCount; i++) {
        const workerId = `Tokio #${i}`;

        if (distributionStrategy === 'SINGLE_HUB') {
          const avail = targetSlot.quantityOnHand - targetSlot.quantityReserved;
          logs.push({
            id: `step-${i}-lock`,
            timestamp: Date.now(),
            workerId,
            warehouseCode: targetSlot.warehouseCode,
            action: 'Acquire Redis NX Lock + SQLx FOR UPDATE',
            status: 'LOCKED',
            detail: `Locked ${targetSlot.warehouseCode} row in NexusWMS. Permit held.`,
            stockSnapshot: {
              onHand: targetSlot.quantityOnHand,
              reserved: targetSlot.quantityReserved,
              available: avail,
            },
          });
          setConcurrencyLogs([...logs]);
          await delay(180);

          if (avail >= unitsPerWorker) {
            targetSlot.quantityReserved += unitsPerWorker;
            logs.push({
              id: `step-${i}-success`,
              timestamp: Date.now(),
              workerId,
              warehouseCode: targetSlot.warehouseCode,
              action: 'Reservation Committed',
              status: 'SUCCESS',
              detail: `Held ${unitsPerWorker} unit(s) at ${targetSlot.warehouseCode}. Remaining: ${targetSlot.quantityOnHand - targetSlot.quantityReserved}.`,
              stockSnapshot: {
                onHand: targetSlot.quantityOnHand,
                reserved: targetSlot.quantityReserved,
                available: targetSlot.quantityOnHand - targetSlot.quantityReserved,
              },
            });
          } else {
            logs.push({
              id: `step-${i}-conflict`,
              timestamp: Date.now(),
              workerId,
              warehouseCode: targetSlot.warehouseCode,
              action: '409 Conflict: Hot-Row Exhausted',
              status: 'CONFLICT',
              detail: `${targetSlot.warehouseCode} has only ${avail} left (needs ${unitsPerWorker}). Try Least-Loaded or Split Fulfillment to use other hubs!`,
              stockSnapshot: {
                onHand: targetSlot.quantityOnHand,
                reserved: targetSlot.quantityReserved,
                available: avail,
              },
            });
          }
        } else if (distributionStrategy === 'LEAST_LOADED') {
          // Pick hub with lowest load ratio that has enough available units
          const ranked = [...workingSlots]
            .filter((s) => s.quantityOnHand - s.quantityReserved >= unitsPerWorker)
            .sort((a, b) => {
              const ratioA = a.quantityReserved / Math.max(1, a.quantityOnHand);
              const ratioB = b.quantityReserved / Math.max(1, b.quantityOnHand);
              return ratioA - ratioB || (b.quantityOnHand - b.quantityReserved) - (a.quantityOnHand - a.quantityReserved);
            });

          const chosen = ranked[0];
          const netAvail = workingSlots.reduce((a, s) => a + (s.quantityOnHand - s.quantityReserved), 0);
          const netRes = workingSlots.reduce((a, s) => a + s.quantityReserved, 0);

          if (chosen) {
            const chosenAvail = chosen.quantityOnHand - chosen.quantityReserved;
            logs.push({
              id: `step-${i}-lock`,
              timestamp: Date.now(),
              workerId,
              warehouseCode: chosen.warehouseCode,
              action: `Routed to Least-Loaded Hub (${chosen.warehouseCode})`,
              status: 'LOCKED',
              detail: `Read-replica telemetry picked ${chosen.warehouseCode} (${chosenAvail} avail, ${Math.round((chosen.quantityReserved / Math.max(1, chosen.quantityOnHand)) * 100)}% load).`,
              stockSnapshot: { onHand: networkOnHand, reserved: netRes, available: netAvail },
            });
            setConcurrencyLogs([...logs]);
            await delay(170);

            chosen.quantityReserved += unitsPerWorker;
            const nextNetAvail = workingSlots.reduce((a, s) => a + (s.quantityOnHand - s.quantityReserved), 0);
            const nextNetRes = workingSlots.reduce((a, s) => a + s.quantityReserved, 0);
            logs.push({
              id: `step-${i}-success`,
              timestamp: Date.now(),
              workerId,
              warehouseCode: chosen.warehouseCode,
              action: `Allocated at ${chosen.warehouseCode}`,
              status: 'SUCCESS',
              detail: `Reserved ${unitsPerWorker} unit(s) without blocking other hubs. ${chosen.warehouseCode} avail now ${chosen.quantityOnHand - chosen.quantityReserved}.`,
              stockSnapshot: { onHand: networkOnHand, reserved: nextNetRes, available: nextNetAvail },
            });
          } else {
            logs.push({
              id: `step-${i}-conflict`,
              timestamp: Date.now(),
              workerId,
              warehouseCode: 'ALL-HUBS',
              action: '409 Conflict: No Single Hub Has Full Qty',
              status: 'CONFLICT',
              detail: `Network has ${netAvail} units scattered, but none has ${unitsPerWorker} in one facility. Split Fulfillment can combine them.`,
              stockSnapshot: { onHand: networkOnHand, reserved: netRes, available: netAvail },
            });
          }
        } else {
          // SPLIT_FULFILLMENT: Deadlock-free sorted UUID lock ordering across hubs
          const netAvail = workingSlots.reduce((a, s) => a + (s.quantityOnHand - s.quantityReserved), 0);
          const netRes = workingSlots.reduce((a, s) => a + s.quantityReserved, 0);

          if (netAvail >= unitsPerWorker) {
            let remaining = unitsPerWorker;
            const legs: Array<{ slot: typeof workingSlots[number]; take: number }> = [];
            const sortedByAvail = [...workingSlots].sort(
              (a, b) => (b.quantityOnHand - b.quantityReserved) - (a.quantityOnHand - a.quantityReserved),
            );
            for (const slot of sortedByAvail) {
              if (remaining <= 0) break;
              const avail = slot.quantityOnHand - slot.quantityReserved;
              if (avail > 0) {
                const take = Math.min(remaining, avail);
                legs.push({ slot, take });
                remaining -= take;
              }
            }
            // Sort deterministically by warehouseId ascending for deadlock prevention
            legs.sort((a, b) => a.slot.warehouseId.localeCompare(b.slot.warehouseId));

            const legCodes = legs.map((l) => `${l.slot.warehouseCode}x${l.take}`).join(' + ');
            logs.push({
              id: `step-${i}-lock`,
              timestamp: Date.now(),
              workerId,
              warehouseCode: legs.map((l) => l.slot.warehouseCode).join('+'),
              action: 'Sorted UUID Lock Acquisition (Deadlock-Free)',
              status: 'LOCKED',
              detail: `Locking [${legCodes}] in ascending UUID order inside single NexusWMS ACID transaction.`,
              stockSnapshot: { onHand: networkOnHand, reserved: netRes, available: netAvail },
            });
            setConcurrencyLogs([...logs]);
            await delay(170);

            for (const leg of legs) {
              leg.slot.quantityReserved += leg.take;
            }
            const nextNetAvail = workingSlots.reduce((a, s) => a + (s.quantityOnHand - s.quantityReserved), 0);
            const nextNetRes = workingSlots.reduce((a, s) => a + s.quantityReserved, 0);
            logs.push({
              id: `step-${i}-success`,
              timestamp: Date.now(),
              workerId,
              warehouseCode: legs.map((l) => l.slot.warehouseCode).join('+'),
              action: 'Atomic Split Allocation Committed',
              status: 'SUCCESS',
              detail: `Fulfilled ${unitsPerWorker} unit(s) via [${legCodes}]. Network available: ${nextNetAvail}.`,
              stockSnapshot: { onHand: networkOnHand, reserved: nextNetRes, available: nextNetAvail },
            });
          } else {
            logs.push({
              id: `step-${i}-conflict`,
              timestamp: Date.now(),
              workerId,
              warehouseCode: 'NETWORK',
              action: '409 Conflict: Global Stock Exhausted',
              status: 'CONFLICT',
              detail: `All warehouses combined only have ${netAvail} units left. Zero overselling enforced.`,
              stockSnapshot: { onHand: networkOnHand, reserved: netRes, available: netAvail },
            });
          }
        }

        setConcurrencyLogs([...logs]);
        await delay(140);
      }
    } else {
      // DIRTY CONCURRENT READS ON TARGET HOT-ROW
      const initialAvailable = targetSlot.quantityOnHand - targetSlot.quantityReserved;
      for (let i = 1; i <= workerCount; i++) {
        logs.push({
          id: `step-dirty-read-${i}`,
          timestamp: Date.now(),
          workerId: `Worker #${i}`,
          warehouseCode: targetSlot.warehouseCode,
          action: 'Dirty Read (No Lock)',
          status: 'PENDING',
          detail: `Worker reads ${targetSlot.warehouseCode} available=${initialAvailable} before any transaction commits.`,
          stockSnapshot: {
            onHand: targetSlot.quantityOnHand,
            reserved: targetSlot.quantityReserved,
            available: initialAvailable,
          },
        });
      }
      setConcurrencyLogs([...logs]);
      await delay(420);

      for (let i = 1; i <= workerCount; i++) {
        targetSlot.quantityReserved += unitsPerWorker;
        const nextAvail = targetSlot.quantityOnHand - targetSlot.quantityReserved;
        logs.push({
          id: `step-dirty-write-${i}`,
          timestamp: Date.now(),
          workerId: `Worker #${i}`,
          warehouseCode: targetSlot.warehouseCode,
          action: 'Blind Write Without Lock (Oversold!)',
          status: i * unitsPerWorker > initialAvailable ? 'CONFLICT' : 'SUCCESS',
          detail: `Blind increment on ${targetSlot.warehouseCode}! Total reserved=${targetSlot.quantityReserved}, available=${nextAvail}.`,
          stockSnapshot: {
            onHand: targetSlot.quantityOnHand,
            reserved: targetSlot.quantityReserved,
            available: nextAvail,
          },
        });
      }
      setConcurrencyLogs([...logs]);
    }

    // Persist updated reservations across all affected warehouses
    setInventory((prev) =>
      prev.map((item) => {
        const updatedSlot = workingSlots.find((s) => s.id === item.id);
        if (!updatedSlot) return item;
        return {
          ...item,
          quantityReserved: updatedSlot.quantityReserved,
          version: item.version + 1,
          updatedAt: new Date().toISOString(),
        };
      }),
    );
  };

  const resetToInitialData = () => {
    localStorage.removeItem('nexus_wms_inventory');
    localStorage.removeItem('nexus_wms_transfers');
    localStorage.removeItem('nexus_wms_transfer_audit_logs');
    localStorage.removeItem('nexus_wms_bins');
    localStorage.removeItem('nexus_wms_warehouses');
    setWarehouses(INITIAL_WAREHOUSES);
    setBins(INITIAL_BINS);
    setInventory(INITIAL_INVENTORY);
    setTransfers(INITIAL_TRANSFERS);
    setTransferAuditLogs(buildInitialTransferAuditLogs());
    setReservations([]);
    setConcurrencyLogs([]);
  };

  return (
    <WmsContext.Provider
      value={{
        warehouses,
        products,
        bins,
        inventory: enrichedInventory,
        transfers: enrichedTransfers,
        transferAuditLogs,
        reservations,
        concurrencyLogs,
        selectedWarehouseId,
        setSelectedWarehouseId,
        createTransfer,
        dispatchTransfer,
        receiveTransfer,
        resolveDiscrepancy,
        updateSafetyStock,
        adjustInventoryStock,
        updateBinCapacity,
        reserveStockHold,
        releaseReservationHold,
        sweepExpiredReservations,
        computeFacilityLoadMetrics,
        checkoutWithDummyPayment,
        simulateConcurrentCheckout,
        resetToInitialData,
      }}
    >
      {children}
    </WmsContext.Provider>
  );
};

export const useWms = () => {
  const context = useContext(WmsContext);
  if (!context) {
    throw new Error('useWms must be used within a WmsProvider');
  }
  return context;
};
