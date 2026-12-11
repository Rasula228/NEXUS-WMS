import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'motion/react';
import { useWms } from '../../context/WmsContext';
import { InventoryItem, TransferOrder, Product } from '../../types/wms';
import {
  AlertTriangle,
  ShieldAlert,
  Clock,
  ArrowRight,
  Truck,
  Send,
  Boxes,
  SlidersHorizontal,
  ChevronRight,
  PackageX,
  Sparkles,
  ShoppingBag,
  Layers,
  CheckCircle2,
  BellRing,
} from 'lucide-react';

export const AlertDashboard: React.FC = () => {
  const navigate = useNavigate();
  const search = useSearch({ from: '/alerts' });
  const filterFacility = search.facility || 'ALL';

  const {
    inventory,
    transfers,
    products,
    warehouses,
    adjustInventoryStock,
    dispatchTransfer,
    reserveStockHold,
  } = useWms();

  const [selectedProductDetails, setSelectedProductDetails] = useState<Product | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'error' | 'success' | 'warning';
    message: string;
  } | null>(null);

  // Quick inline reconciliation modal
  const [adjustingItem, setAdjustingItem] = useState<InventoryItem | null>(null);
  const [adjustQty, setAdjustQty] = useState<string>('');

  // TanStack Query wrapping safety-threshold & transit alert evaluation
  const { data: alertSnapshot } = useQuery({
    queryKey: ['wms-alerts', filterFacility, inventory, transfers],
    queryFn: () => {
      const lowStockAlerts = inventory.filter((item) => {
        if (filterFacility !== 'ALL' && item.warehouseId !== filterFacility) return false;
        const available = item.quantityOnHand - item.quantityReserved;
        return available <= item.safetyStockLevel;
      });

      const pendingTransferAlerts = transfers.filter((t) => {
        if (t.status === 'PENDING') return true;
        if (t.status === 'DISCREPANCY' && !t.isDiscrepancyResolved) return true;
        return false;
      });

      const criticalCount = lowStockAlerts.filter(
        (i) => i.quantityOnHand - i.quantityReserved <= 3,
      ).length;

      return { lowStockAlerts, pendingTransferAlerts, criticalCount };
    },
    initialData: () => ({
      lowStockAlerts: inventory.filter((item) => {
        if (filterFacility !== 'ALL' && item.warehouseId !== filterFacility) return false;
        return item.quantityOnHand - item.quantityReserved <= item.safetyStockLevel;
      }),
      pendingTransferAlerts: transfers.filter(
        (t) => t.status === 'PENDING' || (t.status === 'DISCREPANCY' && !t.isDiscrepancyResolved),
      ),
      criticalCount: inventory.filter((item) => {
        if (filterFacility !== 'ALL' && item.warehouseId !== filterFacility) return false;
        const available = item.quantityOnHand - item.quantityReserved;
        return available <= item.safetyStockLevel && available <= 3;
      }).length,
    }),
  });

  const { lowStockAlerts, pendingTransferAlerts, criticalCount } = alertSnapshot;

  const showFeedback = (type: 'error' | 'success' | 'warning', message: string) => {
    setActionFeedback({ type, message });
    setTimeout(() => {
      setActionFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const handleQuickDispatch = async (order: TransferOrder) => {
    const tracking = `TRK-${Math.floor(1000000 + Math.random() * 9000000)}`;
    await dispatchTransfer(order.id, order.carrier || 'Internal Fleet', tracking);
    showFeedback('success', `Dispatched ${order.transferNumber} with tracking ${tracking}.`);
  };

  const handleSimulatePurchase = async (product: Product, warehouseId: string) => {
    try {
      await reserveStockHold(product.id, warehouseId, 1);
      showFeedback(
        'success',
        `Reserved 1-unit customer hold for ${product.name} (${product.sku}).`,
      );
    } catch (err: any) {
      showFeedback('error', err.message || 'Stock allocation failed');
    }
  };

  const handleSimulateDepletion = (inventoryId: string, productName?: string) => {
    adjustInventoryStock(inventoryId, 2);
    showFeedback(
      'warning',
      `Safety threshold alert triggered for ${productName || 'selected SKU'} (stock dropped to 2 units).`,
    );
  };

  const goToRestockTransfer = (productId?: string, targetWarehouseId?: string) => {
    navigate({
      to: '/transfers',
      search: {
        productId,
        targetWarehouseId,
        create: Boolean(productId),
      },
    });
  };

  const categoryBadgeColors: Record<string, string> = {
    Electronics: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    Lighting: 'bg-amber-50 text-amber-700 border-amber-200',
    Furniture: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Apparel: 'bg-violet-50 text-violet-700 border-violet-200',
  };

  const pendingDispatchCount = pendingTransferAlerts.filter((t) => t.status === 'PENDING').length;
  const unresolvedDiscrepancyCount = pendingTransferAlerts.filter(
    (t) => t.status === 'DISCREPANCY',
  ).length;

  return (
    <div className="space-y-6">
      {/* Header Row & Colorful KPI Cards */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-zinc-900 tracking-tight flex items-center gap-2">
              <span className="w-2 h-5 rounded-full bg-gradient-to-b from-amber-500 to-rose-500" />
              <span>Operations & Safety Stock Alert Dashboard</span>
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Real-time monitoring for items crossing safety thresholds, automated replenishment triggers, and pending transit approvals.
            </p>
          </div>

          {/* Facility Filter Selector synced to /alerts?facility=... */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-zinc-500 font-medium">Facility:</span>
            <select
              value={filterFacility}
              onChange={(e) => {
                const val = e.target.value;
                navigate({
                  to: '/alerts',
                  search: val === 'ALL' ? {} : { facility: val },
                });
              }}
              className="bg-white border border-indigo-200 rounded-lg px-3 py-1.5 text-xs text-zinc-800 focus:outline-none focus:border-indigo-400 font-medium shadow-xs"
            >
              <option value="ALL">All Hubs & Facilities</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.city})
                </option>
              ))}
            </select>
          </div>
        </div>

        <AnimatePresence>
          {actionFeedback && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.99 }}
              transition={{ duration: 0.2 }}
              className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl border text-xs font-medium shadow-xs ${
                actionFeedback.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : actionFeedback.type === 'warning'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <span className="flex items-center gap-2">
                {actionFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : actionFeedback.type === 'warning' ? (
                  <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{actionFeedback.message}</span>
              </span>
              <button
                onClick={() => setActionFeedback(null)}
                className="font-semibold hover:underline shrink-0"
              >
                Dismiss
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Colorful Summary Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          <motion.div
            whileHover={{ y: -2 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="bg-gradient-to-br from-amber-50/90 to-white border border-amber-200/80 rounded-xl px-4 py-3.5 flex items-center justify-between shadow-xs"
          >
            <div>
              <span className="font-mono text-xl font-bold text-amber-700 tabular-nums block">
                {lowStockAlerts.length}
              </span>
              <span className="text-[11px] font-medium text-amber-900/70">Low-stock alerts</span>
            </div>
            <div className="w-9 h-9 rounded-lg bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-600">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </motion.div>

          <motion.div
            whileHover={{ y: -2 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="bg-gradient-to-br from-rose-50/90 to-white border border-rose-200/80 rounded-xl px-4 py-3.5 flex items-center justify-between shadow-xs"
          >
            <div>
              <span className="font-mono text-xl font-bold text-rose-600 tabular-nums block">
                {criticalCount}
              </span>
              <span className="text-[11px] font-medium text-rose-900/70">
                Critical shortages (&le; 3 units)
              </span>
            </div>
            <div className="w-9 h-9 rounded-lg bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </motion.div>

          <motion.div
            whileHover={{ y: -2 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="bg-gradient-to-br from-indigo-50/90 to-white border border-indigo-200/80 rounded-xl px-4 py-3.5 flex items-center justify-between shadow-xs"
          >
            <div>
              <span className="font-mono text-xl font-bold text-indigo-700 tabular-nums block">
                {pendingDispatchCount}
              </span>
              <span className="text-[11px] font-medium text-indigo-900/70">Pending dispatches</span>
            </div>
            <div className="w-9 h-9 rounded-lg bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-600">
              <Clock className="w-4 h-4" />
            </div>
          </motion.div>

          <motion.div
            whileHover={{ y: -2 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="bg-gradient-to-br from-orange-50/90 to-white border border-orange-200/80 rounded-xl px-4 py-3.5 flex items-center justify-between shadow-xs"
          >
            <div>
              <span className="font-mono text-xl font-bold text-orange-600 tabular-nums block">
                {unresolvedDiscrepancyCount}
              </span>
              <span className="text-[11px] font-medium text-orange-900/70">
                Unresolved discrepancies
              </span>
            </div>
            <div className="w-9 h-9 rounded-lg bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-600">
              <PackageX className="w-4 h-4" />
            </div>
          </motion.div>
        </div>
      </div>

      {/* SECTION 1: Low-Stock Notifications */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between pb-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-zinc-900">
              Low-Stock Threshold Notifications
            </span>
            <span className="text-xs font-mono font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
              {lowStockAlerts.length}
            </span>
          </div>
          <button
            onClick={() => navigate({ to: '/inventory' })}
            className="text-xs text-indigo-600 hover:text-indigo-800 transition-colors flex items-center gap-1 font-semibold"
          >
            <span>View Full Matrix</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {lowStockAlerts.length === 0 ? (
          <div className="p-8 text-center bg-emerald-50/50 border border-emerald-200 rounded-xl text-xs text-emerald-700 font-medium">
            All inventory levels in selected facilities are operating safely above buffer thresholds.
          </div>
        ) : (
          <div className="space-y-2.5">
            {lowStockAlerts.map((inv, idx) => {
              const available = inv.quantityOnHand - inv.quantityReserved;
              const isCritical = available <= 3;
              const deficit = Math.max(0, inv.safetyStockLevel - available);

              return (
                <motion.div
                  key={inv.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: idx * 0.04 }}
                  whileHover={{ y: -1 }}
                  className={`bg-white border rounded-xl p-3.5 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs ${
                    isCritical
                      ? 'border-rose-200 hover:border-rose-300 border-l-4 border-l-rose-500'
                      : 'border-amber-200 hover:border-amber-300 border-l-4 border-l-amber-500'
                  }`}
                >
                  {/* Left: Thumbnail + Primary Item & Code */}
                  <div className="flex items-center gap-3.5 min-w-0 lg:w-[32%]">
                    <div className="w-14 h-14 rounded-lg bg-[#F7F6F3] border border-[#E6E5E1] overflow-hidden shrink-0 flex items-center justify-center">
                      {inv.product?.image ? (
                        <img
                          src={inv.product.image}
                          alt={inv.product.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Boxes className="w-5 h-5 text-indigo-400" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="font-semibold text-xs text-zinc-900 truncate">
                        {inv.product?.name}
                      </div>
                      <div className="text-[11px] text-zinc-500">Product Details</div>
                      <div className="text-[11px] font-mono text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded inline-block">
                        {inv.product?.sku} · {inv.binLocation?.code}
                      </div>
                    </div>
                  </div>

                  {/* Middle: Structured 2-Row Spec Columns */}
                  <div className="grid grid-cols-3 gap-4 flex-1 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="font-medium text-zinc-800 truncate">
                        {inv.warehouse?.name}
                      </div>
                      <div className="text-[11px] text-zinc-400">Facility</div>
                      <div className="text-[11px] font-mono text-zinc-600 pt-0.5">
                        Reorder Pt: {inv.reorderPoint}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div
                        className={`font-mono font-semibold tabular-nums ${
                          isCritical ? 'text-rose-600' : 'text-amber-600'
                        }`}
                      >
                        {available} available
                      </div>
                      <div className="text-[11px] text-zinc-400">Current Stock</div>
                      <div className="text-[11px] font-mono text-zinc-500 pt-0.5">
                        Buffer: {inv.safetyStockLevel}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="font-mono font-semibold text-rose-600 tabular-nums">
                        -{deficit} units
                      </div>
                      <div className="text-[11px] text-zinc-400">Safety Deficit</div>
                      <div className="text-[11px] font-mono text-zinc-500 pt-0.5">
                        On-hand: {inv.quantityOnHand}
                      </div>
                    </div>
                  </div>

                  {/* Right: Status Indicator + Interactive Actions */}
                  <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-[#EFECE6]">
                    <div
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                        isCritical
                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                          : 'bg-amber-50 border-amber-200 text-amber-700'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isCritical ? 'bg-rose-500 animate-pulse' : 'bg-amber-500'
                        }`}
                      />
                      <span>{isCritical ? 'Critical Shortage' : 'Below Safety'}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => {
                          setAdjustingItem(inv);
                          setAdjustQty('');
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 text-xs font-medium transition-colors"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>Reconcile</span>
                      </motion.button>

                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => goToRestockTransfer(inv.productId, inv.warehouseId)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-semibold transition-all shadow-xs"
                      >
                        <Send className="w-3 h-3" />
                        <span>Restock</span>
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 2: Pending Transfers & Carrier Audits */}
      <div className="space-y-2.5 pt-2">
        <div className="flex items-center justify-between pb-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-zinc-900">
              Pending Transfers & Carrier Audits
            </span>
            <span className="text-xs font-mono font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
              {pendingTransferAlerts.length}
            </span>
          </div>
          <button
            onClick={() => navigate({ to: '/transfers' })}
            className="text-xs text-emerald-600 hover:text-emerald-800 transition-colors flex items-center gap-1 font-semibold"
          >
            <span>Manage All Transfers</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {pendingTransferAlerts.length === 0 ? (
          <div className="p-8 text-center bg-emerald-50/50 border border-emerald-200 rounded-xl text-xs text-emerald-700 font-medium">
            No pending transfer approvals or open transit discrepancy disputes.
          </div>
        ) : (
          <div className="space-y-2.5">
            {pendingTransferAlerts.map((order, idx) => {
              const firstItem = order.items[0];
              const isPending = order.status === 'PENDING';

              return (
                <motion.div
                  key={order.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: idx * 0.04 }}
                  whileHover={{ y: -1 }}
                  className={`bg-white border rounded-xl p-3.5 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs ${
                    isPending
                      ? 'border-indigo-200/80 hover:border-indigo-300 border-l-4 border-l-indigo-500'
                      : 'border-rose-200 hover:border-rose-300 border-l-4 border-l-rose-500'
                  }`}
                >
                  <div className="flex items-center gap-3.5 lg:w-[30%]">
                    <div
                      className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                        isPending
                          ? 'bg-amber-50 border-amber-200 text-amber-600'
                          : 'bg-rose-50 border-rose-200 text-rose-600'
                      }`}
                    >
                      {isPending ? (
                        <Clock className="w-4 h-4" />
                      ) : (
                        <PackageX className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold text-zinc-900">
                        {order.transferNumber}
                      </div>
                      <div className="text-[11px] text-zinc-600 font-medium truncate">
                        {firstItem?.product?.name}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Carrier: {order.carrier}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 flex-1 text-xs">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 font-medium text-zinc-800">
                        <span className="truncate">{order.sourceWarehouse?.name}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">{order.targetWarehouse?.name}</span>
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                        {order.discrepancyReason || order.notes || 'Inter-warehouse replenishment'}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-mono font-semibold text-indigo-700 tabular-nums block">
                        {firstItem?.requestedQuantity} units
                      </span>
                      <span className="text-[11px] text-zinc-400">Quantity</span>
                    </div>
                  </div>

                  <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-[#EFECE6]">
                    <div
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                        isPending
                          ? 'bg-amber-50 border-amber-200 text-amber-700'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isPending ? 'bg-amber-500' : 'bg-rose-500 animate-pulse'
                        }`}
                      />
                      <span>{isPending ? 'Pending Approval' : 'Transit Discrepancy'}</span>
                    </div>

                    {isPending ? (
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => handleQuickDispatch(order)}
                        className="flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold rounded-lg transition-all shadow-xs"
                      >
                        <Truck className="w-3 h-3" />
                        <span>Approve & Dispatch</span>
                      </motion.button>
                    ) : (
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() =>
                          navigate({ to: '/transfers', search: { status: 'DISCREPANCY' } })
                        }
                        className="flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white text-xs font-semibold rounded-lg transition-all shadow-xs"
                      >
                        <ShieldAlert className="w-3 h-3" />
                        <span>Review Audit</span>
                      </motion.button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 3: Interactive Catalog & Product Showcase */}
      <div className="pt-2 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-600" />
              <span>Interactive Catalog & Multi-Location Stock Allocation</span>
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Inspect stock across facilities, test customer holds, or force low-stock triggers.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {products.slice(0, 4).map((product, idx) => {
            const productInventory = inventory.filter((i) => i.productId === product.id);
            const totalOnHand = productInventory.reduce((acc, curr) => acc + curr.quantityOnHand, 0);
            const totalReserved = productInventory.reduce(
              (acc, curr) => acc + curr.quantityReserved,
              0,
            );
            const totalAvailable = totalOnHand - totalReserved;
            const catClass =
              categoryBadgeColors[product.category] ||
              'bg-indigo-50 text-indigo-700 border-indigo-200';

            return (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: idx * 0.05 }}
                whileHover={{ y: -3 }}
                className="bg-white border border-[#E6E5E1] rounded-xl overflow-hidden flex flex-col hover:border-indigo-300 transition-colors group shadow-xs hover:shadow-md"
              >
                <div className="h-40 w-full bg-[#F7F6F3] relative overflow-hidden flex items-center justify-center border-b border-[#EFECE6]">
                  {product.image ? (
                    <img
                      src={product.image}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <Boxes className="w-10 h-10 text-indigo-300" />
                  )}

                  <span
                    className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold shadow-xs ${catClass}`}
                  >
                    {product.category}
                  </span>

                  <div className="absolute top-2.5 right-2.5 bg-white/95 backdrop-blur-xs border border-indigo-100 px-2 py-0.5 rounded-md text-[11px] font-mono text-indigo-700 font-bold shadow-xs">
                    ${product.unitPrice.toFixed(2)}
                  </div>
                </div>

                <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-[11px] text-zinc-500 font-mono">{product.sku}</div>
                    <h3 className="font-semibold text-xs text-zinc-900 line-clamp-1 mt-0.5">
                      {product.name}
                    </h3>
                  </div>

                  <div className="p-2.5 bg-gradient-to-br from-slate-50 to-indigo-50/40 rounded-lg border border-indigo-100/80 text-xs space-y-1">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-zinc-500">Total Network Stock</span>
                      <span className="font-mono font-bold text-indigo-700 tabular-nums">
                        {totalAvailable} available
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-[11px] text-zinc-500 font-mono tabular-nums">
                      <span>Physical: {totalOnHand}</span>
                      <span className="text-amber-600 font-medium">Holds: {totalReserved}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <motion.button
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedProductDetails(product)}
                      className="w-full py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100/80 rounded-lg border border-indigo-200 transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Layers className="w-3.5 h-3.5 text-indigo-600" />
                      <span>View Warehouse Stock</span>
                    </motion.button>

                    <div className="grid grid-cols-2 gap-1.5">
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => {
                          const targetItem =
                            productInventory.find((i) => i.warehouseId === 'wh-ord') ||
                            productInventory[0];
                          if (targetItem) {
                            handleSimulatePurchase(product, targetItem.warehouseId);
                          }
                        }}
                        disabled={totalAvailable <= 0}
                        title="Simulate 1-unit customer hold reservation"
                        className="py-1.5 text-[11px] font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40 rounded-lg transition-all flex items-center justify-center gap-1 shadow-xs"
                      >
                        <ShoppingBag className="w-3 h-3" />
                        <span>Test Buy</span>
                      </motion.button>

                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => {
                          const targetItem = productInventory[0];
                          if (targetItem) {
                            handleSimulateDepletion(targetItem.id, product.name);
                          }
                        }}
                        title="Force physical stock down to 2 units to trigger live safety alert"
                        className="py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition-colors flex items-center justify-center gap-1"
                      >
                        <AlertTriangle className="w-3 h-3 text-rose-600" />
                        <span>Force Alert</span>
                      </motion.button>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* PRODUCT WAREHOUSE BREAKDOWN MODAL */}
      <AnimatePresence>
        {selectedProductDetails && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setSelectedProductDetails(null)}
            className="fixed inset-0 bg-zinc-900/35 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-indigo-100 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-[#EFECE6] pb-3">
                <div className="flex items-center gap-3">
                  {selectedProductDetails.image && (
                    <div className="w-12 h-12 rounded-lg bg-[#F7F6F3] border border-[#E6E5E1] overflow-hidden shrink-0">
                      <img
                        src={selectedProductDetails.image}
                        alt={selectedProductDetails.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900">
                      {selectedProductDetails.name}
                    </h3>
                    <p className="text-xs text-indigo-600 font-mono font-medium mt-0.5">
                      SKU: {selectedProductDetails.sku} · ${selectedProductDetails.unitPrice.toFixed(2)}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedProductDetails(null)}
                  className="text-zinc-400 hover:text-zinc-800 text-sm p-1"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-zinc-600 uppercase tracking-wider block">
                  Stock Breakdown By Warehouse Location
                </span>

                <div className="divide-y divide-[#EFECE6] bg-[#FAFAF9] rounded-xl border border-[#E6E5E1]">
                  {inventory
                    .filter((i) => i.productId === selectedProductDetails.id)
                    .map((inv) => {
                      const avail = inv.quantityOnHand - inv.quantityReserved;
                      const isBelow = avail <= inv.safetyStockLevel;

                      return (
                        <div key={inv.id} className="p-3 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-medium text-zinc-900 block">
                              {inv.warehouse?.name} ({inv.warehouse?.city})
                            </span>
                            <span className="text-[11px] text-zinc-500 font-mono block">
                              Slot: {inv.binLocation?.code} · Safety Min: {inv.safetyStockLevel}
                            </span>
                          </div>

                          <div className="text-right flex items-center gap-3">
                            <div>
                              <span
                                className={`font-mono font-semibold block tabular-nums ${
                                  isBelow ? 'text-amber-600' : 'text-emerald-600'
                                }`}
                              >
                                {avail} available
                              </span>
                              <span className="text-[10px] text-zinc-500 font-mono tabular-nums">
                                OnHand: {inv.quantityOnHand} | Res: {inv.quantityReserved}
                              </span>
                            </div>

                            <motion.button
                              whileHover={{ scale: 1.04 }}
                              whileTap={{ scale: 0.96 }}
                              onClick={() => {
                                setSelectedProductDetails(null);
                                goToRestockTransfer(inv.productId, inv.warehouseId);
                              }}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-lg transition-all"
                            >
                              Restock
                            </motion.button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-[#EFECE6]">
                <button
                  onClick={() => setSelectedProductDetails(null)}
                  className="px-4 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* QUICK RECONCILE MODAL */}
      <AnimatePresence>
        {adjustingItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setAdjustingItem(null)}
            className="fixed inset-0 bg-zinc-900/35 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-indigo-100 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-[#EFECE6] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Reconcile Inventory Count
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">{adjustingItem.product?.name}</p>
                </div>
                <button
                  onClick={() => setAdjustingItem(null)}
                  className="text-zinc-400 hover:text-zinc-800"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Adjust Physical On-Hand
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    placeholder={`Enter physical count (current: ${adjustingItem.quantityOnHand})`}
                    className="w-full bg-white border border-indigo-200 rounded-lg px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 text-center font-mono font-bold focus:outline-none focus:border-indigo-400"
                  />
                  <span className="text-[11px] text-zinc-500 font-mono mt-1.5 block">
                    Safety buffer threshold is {adjustingItem.safetyStockLevel} units. Setting count to{' '}
                    {adjustingItem.safetyStockLevel + 10} will clear this alert.
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFECE6]">
                <button
                  onClick={() => setAdjustingItem(null)}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
                >
                  Cancel
                </button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    const parsed = Math.max(0, parseInt(adjustQty, 10) || 0);
                    adjustInventoryStock(adjustingItem.id, parsed);
                    showFeedback(
                      'success',
                      `Updated physical stock count for ${adjustingItem.product?.sku} to ${parsed} units.`,
                    );
                    setAdjustingItem(null);
                  }}
                  disabled={adjustQty.trim() === ''}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40 rounded-lg transition-all"
                >
                  Save Adjustment
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

