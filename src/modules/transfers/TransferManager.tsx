import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'motion/react';
import { useWms } from '../../context/WmsContext';
import { TransferAuditAction, TransferOrder, TransferStatus } from '../../types/wms';
import {
  ArrowRight,
  Truck,
  PackageCheck,
  Plus,
  CheckCircle,
  ShieldAlert,
  Boxes,
  AlertTriangle,
  History,
  Download,
  FileSpreadsheet,
  FileJson,
  Search,
  ArrowUpDown,
  Clock,
  ClipboardList,
  UserCheck,
} from 'lucide-react';

export const TransferManager: React.FC = () => {
  const navigate = useNavigate();
  const search = useSearch({ from: '/transfers' });

  const activeTab: 'orders' | 'audit' = search.view === 'audit' ? 'audit' : 'orders';
  const statusFilter: 'ALL' | TransferStatus = (search.status as 'ALL' | TransferStatus) || 'ALL';

  const {
    transfers,
    transferAuditLogs,
    warehouses,
    products,
    bins,
    inventory,
    createTransfer,
    dispatchTransfer,
    receiveTransfer,
    resolveDiscrepancy,
  } = useWms();

  const [isCreateOpen, setIsCreateOpen] = useState(Boolean(search.create || search.productId));
  const [formError, setFormError] = useState<string | null>(null);

  // Create form state
  const [sourceWarehouseId, setSourceWarehouseId] = useState('wh-ord');
  const [targetWarehouseId, setTargetWarehouseId] = useState(
    search.targetWarehouseId || 'wh-rno',
  );
  const [productId, setProductId] = useState(search.productId || products[0]?.id || '');
  const [quantity, setQuantity] = useState('');
  const [carrier, setCarrier] = useState('FedEx Freight Ground');
  const [notes, setNotes] = useState('');

  // Sync incoming search params when deep-linked from Alerts / Inventory / TopBar
  useEffect(() => {
    if (search.create || search.productId) {
      setIsCreateOpen(true);
    }
    if (search.productId) {
      setProductId(search.productId);
    }
    if (search.targetWarehouseId) {
      setTargetWarehouseId(search.targetWarehouseId);
      if (search.targetWarehouseId === sourceWarehouseId) {
        const alt = warehouses.find((w) => w.id !== search.targetWarehouseId);
        if (alt) setSourceWarehouseId(alt.id);
      }
    }
  }, [search.create, search.productId, search.targetWarehouseId, warehouses, sourceWarehouseId]);

  // Dispatch modal
  const [dispatchOrder, setDispatchOrder] = useState<TransferOrder | null>(null);
  const [trackingNumber, setTrackingNumber] = useState('');

  // Receiving modal
  const [receiveOrder, setReceiveOrder] = useState<TransferOrder | null>(null);
  const [receivedQty, setReceivedQty] = useState<string>('');
  const [hasDiscrepancy, setHasDiscrepancy] = useState(false);
  const [discrepancyReason, setDiscrepancyReason] = useState('Shortage on arrival');
  const [conditionNotes, setConditionNotes] = useState('');
  const [targetBinId, setTargetBinId] = useState('');

  // Resolve discrepancy modal
  const [resolvingOrder, setResolvingOrder] = useState<TransferOrder | null>(null);
  const [resolveAction, setResolveAction] = useState('CLAIM_INSURANCE');
  const [resolutionNotes, setResolutionNotes] = useState('');

  // Audit log filters & export state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditSortOrder, setAuditSortOrder] = useState<'DESC' | 'ASC'>('DESC');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const filteredTransfers = transfers.filter((t) => {
    if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
    return true;
  });

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return [...transferAuditLogs]
      .filter((entry) => {
        if (statusFilter !== 'ALL' && entry.statusAtEvent !== statusFilter) return false;
        if (!q) return true;
        return (
          entry.transferNumber.toLowerCase().includes(q) ||
          entry.sku.toLowerCase().includes(q) ||
          entry.productName.toLowerCase().includes(q) ||
          entry.actor.toLowerCase().includes(q) ||
          entry.sourceWarehouseName.toLowerCase().includes(q) ||
          entry.targetWarehouseName.toLowerCase().includes(q) ||
          (entry.carrier && entry.carrier.toLowerCase().includes(q)) ||
          (entry.trackingNumber && entry.trackingNumber.toLowerCase().includes(q)) ||
          entry.summary.toLowerCase().includes(q) ||
          (entry.details && entry.details.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const diff = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
        return auditSortOrder === 'ASC' ? diff : -diff;
      });
  }, [transferAuditLogs, statusFilter, auditSearch, auditSortOrder]);

  const triggerFileDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const escapeCsv = (val: string | number | undefined) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Timestamp (ISO)',
      'Transfer Number',
      'Action',
      'Status',
      'SKU',
      'Product Name',
      'Quantity',
      'Origin Facility',
      'Destination Facility',
      'Actor',
      'Carrier',
      'Tracking Number',
      'Summary',
      'Details',
    ];

    const rows = filteredAuditLogs.map((log) =>
      [
        log.timestamp,
        log.transferNumber,
        log.action,
        log.statusAtEvent,
        log.sku,
        log.productName,
        log.quantity,
        log.sourceWarehouseName,
        log.targetWarehouseName,
        log.actor,
        log.carrier || '',
        log.trackingNumber || '',
        log.summary,
        log.details || '',
      ]
        .map(escapeCsv)
        .join(','),
    );

    const csv = [headers.join(','), ...rows].join('\n');
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(csv, `nexuswms-transfer-audit-logs-${dateStamp}.csv`, 'text/csv;charset=utf-8;');
    setExportNotice(`Exported ${filteredAuditLogs.length} audit log record(s) to CSV.`);
    setTimeout(() => setExportNotice(null), 4000);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      statusFilter,
      sortOrder: auditSortOrder === 'ASC' ? 'chronological_oldest_first' : 'chronological_newest_first',
      totalRecords: filteredAuditLogs.length,
      records: filteredAuditLogs,
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      `nexuswms-transfer-audit-logs-${dateStamp}.json`,
      'application/json;charset=utf-8;',
    );
    setExportNotice(`Exported ${filteredAuditLogs.length} audit log record(s) to JSON.`);
    setTimeout(() => setExportNotice(null), 4000);
  };

  const getAuditActionMeta = (action: TransferAuditAction) => {
    switch (action) {
      case 'ORDER_CREATED':
        return {
          label: 'Order Created',
          badgeClass: 'bg-indigo-50 border-indigo-200 text-indigo-700',
        };
      case 'SHIPMENT_DISPATCHED':
        return {
          label: 'Shipment Dispatched',
          badgeClass: 'bg-sky-50 border-sky-200 text-sky-700',
        };
      case 'DOCK_RECEIVED':
        return {
          label: 'Dock Received',
          badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-700',
        };
      case 'DISCREPANCY_FLAGGED':
        return {
          label: 'Discrepancy Flagged',
          badgeClass: 'bg-rose-50 border-rose-200 text-rose-700',
        };
      case 'DISCREPANCY_RESOLVED':
        return {
          label: 'Discrepancy Settled',
          badgeClass: 'bg-violet-50 border-violet-200 text-violet-700',
        };
    }
  };

  const availableSourceBins = bins.filter((b) => b.warehouseId === sourceWarehouseId);
  const availableTargetBins = bins.filter((b) => b.warehouseId === targetWarehouseId);

  const selectedProduct = products.find((p) => p.id === productId);
  const sourceStock = inventory.find(
    (i) => i.productId === productId && i.warehouseId === sourceWarehouseId,
  );

  const closeCreateModal = () => {
    setIsCreateOpen(false);
    setFormError(null);
    navigate({
      to: '/transfers',
      search: {
        view: activeTab === 'audit' ? 'audit' : undefined,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      },
      replace: true,
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (sourceWarehouseId === targetWarehouseId) {
      setFormError('Source and target warehouses cannot be identical.');
      return;
    }

    const defaultSourceBin =
      availableSourceBins.find((b) => b.skuOccupied === selectedProduct?.sku) ||
      availableSourceBins[0];
    const defaultTargetBin = availableTargetBins[0];

    const parsedQty = Math.max(1, parseInt(quantity, 10) || 1);
    await createTransfer({
      sourceWarehouseId,
      targetWarehouseId,
      productId,
      sourceBinId: defaultSourceBin ? defaultSourceBin.id : 'bin-default',
      targetBinId: defaultTargetBin ? defaultTargetBin.id : undefined,
      quantity: parsedQty,
      carrier,
      notes,
    });

    setQuantity('');
    setNotes('');
    closeCreateModal();
  };

  const handleDispatchSubmit = async () => {
    if (!dispatchOrder) return;
    const generatedTracking =
      trackingNumber.trim() || `TRK-${Math.floor(1000000 + Math.random() * 9000000)}`;
    await dispatchTransfer(dispatchOrder.id, dispatchOrder.carrier, generatedTracking);
    setDispatchOrder(null);
    setTrackingNumber('');
  };

  const handleReceiveSubmit = async () => {
    if (!receiveOrder) return;
    const firstItem = receiveOrder.items[0];
    const chosenBin = targetBinId || availableTargetBins[0]?.id || 'bin-target';
    const expected = firstItem?.dispatchedQuantity || firstItem?.requestedQuantity || 0;
    const parsedReceived =
      receivedQty.trim() === '' ? expected : Math.max(0, parseInt(receivedQty, 10) || 0);

    await receiveTransfer({
      orderId: receiveOrder.id,
      receivedQuantity: parsedReceived,
      conditionNotes,
      targetBinId: chosenBin,
      hasDiscrepancy: hasDiscrepancy || parsedReceived !== expected,
      discrepancyReason,
    });

    setReceiveOrder(null);
    setReceivedQty('');
    setConditionNotes('');
    setHasDiscrepancy(false);
  };

  const handleResolveSubmit = async () => {
    if (!resolvingOrder) return;
    await resolveDiscrepancy(resolvingOrder.id, resolveAction, resolutionNotes);
    setResolvingOrder(null);
    setResolutionNotes('');
  };

  const statusFilterTabs = [
    { key: 'ALL', label: 'All', activeColor: 'bg-indigo-600' },
    { key: 'PENDING', label: 'Pending', activeColor: 'bg-amber-600' },
    { key: 'IN_TRANSIT', label: 'In-Transit', activeColor: 'bg-sky-600' },
    { key: 'RECEIVED', label: 'Received', activeColor: 'bg-emerald-600' },
    { key: 'DISCREPANCY', label: 'Discrepancy', activeColor: 'bg-rose-600' },
  ] as const;

  return (
    <div className="space-y-4">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 flex items-center gap-2">
            <span className="w-2 h-5 rounded-full bg-gradient-to-b from-emerald-500 to-teal-500" />
            <span>Inter-Warehouse Transfers & Transit Logistics</span>
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Full state lifecycle tracking: Pending approval → In-Transit logistics → Receiving & Discrepancy dispute resolution
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-[#F7F6F3] p-1 rounded-xl border border-[#E6E5E1]">
            {statusFilterTabs.map((st) => {
              const isSelected = statusFilter === st.key;
              return (
                <button
                  key={st.key}
                  onClick={() =>
                    navigate({
                      to: '/transfers',
                      search: {
                        view: activeTab === 'audit' ? 'audit' : undefined,
                        status: st.key === 'ALL' ? undefined : st.key,
                      },
                    })
                  }
                  className={`relative px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    isSelected ? 'text-white' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {isSelected && (
                    <motion.div
                      layoutId="transfer-status-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className={`absolute inset-0 rounded-lg shadow-xs ${st.activeColor}`}
                    />
                  )}
                  <span className="relative z-10">{st.label}</span>
                </button>
              );
            })}
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setIsCreateOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 rounded-lg transition-all whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>New Transfer</span>
          </motion.button>
        </div>
      </div>

      {/* Module Tab Switcher: Active Transfer Orders vs Chronological Audit Logs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFECE6] pb-3">
        <div className="inline-flex items-center gap-1 bg-[#F7F6F3] p-1 rounded-xl border border-[#E6E5E1] self-start">
          <button
            onClick={() =>
              navigate({
                to: '/transfers',
                search: statusFilter === 'ALL' ? {} : { status: statusFilter },
              })
            }
            className={`relative flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'orders' ? 'text-zinc-900' : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            {activeTab === 'orders' && (
              <motion.div
                layoutId="transfer-view-pill"
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className="absolute inset-0 bg-white rounded-lg border border-indigo-200 shadow-xs"
              />
            )}
            <ClipboardList className="w-3.5 h-3.5 text-indigo-600 relative z-10" />
            <span className="relative z-10">Transfer Orders</span>
            <span className="relative z-10 font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700">
              {filteredTransfers.length}
            </span>
          </button>

          <button
            onClick={() =>
              navigate({
                to: '/transfers',
                search: {
                  view: 'audit',
                  status: statusFilter === 'ALL' ? undefined : statusFilter,
                },
              })
            }
            className={`relative flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'audit' ? 'text-zinc-900' : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            {activeTab === 'audit' && (
              <motion.div
                layoutId="transfer-view-pill"
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className="absolute inset-0 bg-white rounded-lg border border-violet-200 shadow-xs"
              />
            )}
            <History className="w-3.5 h-3.5 text-violet-600 relative z-10" />
            <span className="relative z-10">Audit Logs</span>
            <span className="relative z-10 font-mono text-[10px] px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200 text-violet-700">
              {filteredAuditLogs.length}
            </span>
          </button>
        </div>

        {activeTab === 'audit' && (
          <div className="flex items-center gap-2 flex-wrap">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleExportCsv}
              disabled={filteredAuditLogs.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 disabled:opacity-40 rounded-lg transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export CSV</span>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleExportJson}
              disabled={filteredAuditLogs.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white disabled:opacity-40 rounded-lg transition-all shadow-xs"
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </motion.button>
          </div>
        )}
      </div>

      {/* Colorful Summary Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-indigo-50/90 to-white border border-indigo-200/80 rounded-xl px-4 py-3 shadow-xs"
        >
          <span className="font-mono text-lg font-bold text-indigo-700 tabular-nums block">
            {activeTab === 'audit' ? transferAuditLogs.length : transfers.length}
          </span>
          <span className="text-[11px] font-medium text-indigo-900/70">
            {activeTab === 'audit' ? 'Total audit events' : 'Total transfer orders'}
          </span>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-amber-50/90 to-white border border-amber-200/80 rounded-xl px-4 py-3 shadow-xs"
        >
          <span className="font-mono text-lg font-bold text-amber-700 tabular-nums block">
            {activeTab === 'audit'
              ? transferAuditLogs.filter((l) => l.statusAtEvent === 'PENDING').length
              : transfers.filter((t) => t.status === 'PENDING').length}
          </span>
          <span className="text-[11px] font-medium text-amber-900/70">
            {activeTab === 'audit' ? 'Pending order events' : 'Pending dispatch'}
          </span>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-sky-50/90 to-white border border-sky-200/80 rounded-xl px-4 py-3 shadow-xs"
        >
          <span className="font-mono text-lg font-bold text-sky-700 tabular-nums block">
            {activeTab === 'audit'
              ? transferAuditLogs.filter((l) => l.statusAtEvent === 'IN_TRANSIT').length
              : transfers.filter((t) => t.status === 'IN_TRANSIT').length}
          </span>
          <span className="text-[11px] font-medium text-sky-900/70">
            {activeTab === 'audit' ? 'Dispatch & transit events' : 'Active in-transit'}
          </span>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-rose-50/90 to-white border border-rose-200/80 rounded-xl px-4 py-3 shadow-xs"
        >
          <span className="font-mono text-lg font-bold text-rose-600 tabular-nums block">
            {activeTab === 'audit'
              ? transferAuditLogs.filter((l) => l.statusAtEvent === 'DISCREPANCY').length
              : transfers.filter((t) => t.status === 'DISCREPANCY' && !t.isDiscrepancyResolved)
                  .length}
          </span>
          <span className="text-[11px] font-medium text-rose-900/70">
            {activeTab === 'audit' ? 'Discrepancy audit events' : 'Open discrepancies'}
          </span>
        </motion.div>
      </div>

      {/* TAB CONTENT: AUDIT LOGS VS TRANSFER ORDERS */}
      <AnimatePresence mode="wait">
        {activeTab === 'audit' ? (
          <motion.div
            key="audit-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="space-y-3"
          >
            {/* Search, Chronological Order & Export Notice */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white border border-[#E6E5E1] rounded-xl p-3 shadow-xs">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-violet-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter audit logs by TRF #, SKU, warehouse, actor, or tracking..."
                  className="w-full bg-[#FAFAF9] border border-violet-200/80 rounded-lg pl-8 pr-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-violet-400"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setAuditSortOrder((prev) => (prev === 'DESC' ? 'ASC' : 'DESC'))}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 rounded-lg transition-colors"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-violet-600" />
                  <span>
                    {auditSortOrder === 'DESC' ? 'Newest First' : 'Chronological (Oldest First)'}
                  </span>
                </motion.button>
              </div>
            </div>

            <AnimatePresence>
              {exportNotice && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium shadow-xs"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{exportNotice}</span>
                  </span>
                  <button
                    onClick={() => setExportNotice(null)}
                    className="text-emerald-700 hover:text-emerald-900 text-[11px] font-semibold"
                  >
                    Dismiss
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {filteredAuditLogs.length === 0 ? (
              <div className="p-8 text-center bg-[#FAFAF9] border border-[#E6E5E1] rounded-xl text-xs text-zinc-500">
                No chronological transfer audit events match the active status or search filters.
              </div>
            ) : (
              <div className="bg-white border border-[#E6E5E1] rounded-xl divide-y divide-[#EFECE6] shadow-xs overflow-hidden">
                {filteredAuditLogs.map((log, idx) => {
                  const isPending = log.statusAtEvent === 'PENDING';
                  const isInTransit = log.statusAtEvent === 'IN_TRANSIT';
                  const isReceived = log.statusAtEvent === 'RECEIVED';
                  const isDiscrepancy = log.statusAtEvent === 'DISCREPANCY';
                  const actionMeta = getAuditActionMeta(log.action);

                  const eventDate = new Date(log.timestamp);
                  const formattedDate = eventDate.toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });
                  const formattedTime = eventDate.toLocaleTimeString(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  });

                  return (
                    <motion.div
                      key={log.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: Math.min(idx * 0.03, 0.25) }}
                      className="p-4 hover:bg-indigo-50/25 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="pt-1 shrink-0">
                          <span
                            className={`w-2.5 h-2.5 rounded-full block ${
                              isPending
                                ? 'bg-amber-500'
                                : isInTransit
                                ? 'bg-sky-500'
                                : isReceived
                                ? 'bg-emerald-500'
                                : 'bg-rose-500 animate-pulse'
                            }`}
                          />
                        </div>

                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-zinc-900">
                              {log.transferNumber}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${actionMeta.badgeClass}`}
                            >
                              {actionMeta.label}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                isPending
                                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                                  : isInTransit
                                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                                  : isReceived
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                  : 'bg-rose-50 border-rose-200 text-rose-700'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isPending
                                    ? 'bg-amber-500'
                                    : isInTransit
                                    ? 'bg-sky-500'
                                    : isReceived
                                    ? 'bg-emerald-500'
                                    : 'bg-rose-500'
                                }`}
                              />
                              <span>
                                {isDiscrepancy
                                  ? 'Discrepancy'
                                  : isInTransit
                                  ? 'In-Transit'
                                  : isReceived
                                  ? 'Received'
                                  : 'Pending'}
                              </span>
                            </span>
                            <span className="font-mono text-[11px] text-indigo-700 font-medium">
                              {log.sku} · {log.quantity} units
                            </span>
                          </div>

                          <p className="text-xs font-medium text-zinc-800">{log.summary}</p>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
                            <span className="flex items-center gap-1">
                              <span className="truncate max-w-[160px]">{log.sourceWarehouseName}</span>
                              <ArrowRight className="w-3 h-3 text-indigo-500 shrink-0" />
                              <span className="truncate max-w-[160px]">{log.targetWarehouseName}</span>
                            </span>
                            <span>·</span>
                            <span className="flex items-center gap-1">
                              <UserCheck className="w-3 h-3 text-emerald-600" />
                              <span>{log.actor}</span>
                            </span>
                            {log.trackingNumber && (
                              <>
                                <span>·</span>
                                <span className="font-mono text-sky-700 font-medium">
                                  Tracking: {log.trackingNumber}
                                </span>
                              </>
                            )}
                          </div>

                          {log.details && (
                            <p className="text-[11px] text-zinc-600 bg-[#FAFAF9] border border-[#EFECE6] rounded-lg px-2.5 py-1.5 mt-1">
                              {log.details}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex lg:flex-col items-center lg:items-end justify-between gap-2 shrink-0 pl-5 lg:pl-0">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-600">
                          <Clock className="w-3 h-3 text-violet-500" />
                          <span>{formattedDate}</span>
                          <span className="text-zinc-400">·</span>
                          <span>{formattedTime}</span>
                        </div>

                        <motion.button
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scale: 0.97 }}
                          onClick={() =>
                            navigate({
                              to: '/transfers',
                              search: { view: 'orders', status: log.statusAtEvent },
                            })
                          }
                          className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 px-2.5 py-1 rounded-md transition-colors"
                        >
                          View Order
                        </motion.button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>
        ) : (
          /* Transfer Orders List */
          <motion.div
            key="orders-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="grid grid-cols-1 gap-3"
          >
            {filteredTransfers.length === 0 ? (
              <div className="p-8 text-center bg-[#FAFAF9] border border-[#E6E5E1] rounded-xl text-xs text-zinc-500">
                No transfer orders found matching the selected filter.
              </div>
            ) : (
              filteredTransfers.map((order, idx) => {
                const firstItem = order.items[0];
                const isPending = order.status === 'PENDING';
                const isInTransit = order.status === 'IN_TRANSIT';
                const isReceived = order.status === 'RECEIVED';
                const isDiscrepancy = order.status === 'DISCREPANCY';

                const leftBorderClass = isPending
                  ? 'border-l-4 border-l-amber-500 border-amber-200/70'
                  : isInTransit
                  ? 'border-l-4 border-l-sky-500 border-sky-200/70'
                  : isReceived
                  ? 'border-l-4 border-l-emerald-500 border-emerald-200/70'
                  : 'border-l-4 border-l-rose-500 border-rose-200';

                return (
                  <motion.div
                    key={order.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: idx * 0.04 }}
                    whileHover={{ y: -1 }}
                    className={`bg-white border rounded-xl p-4 space-y-3 transition-all shadow-xs hover:shadow-md ${leftBorderClass}`}
                  >
                    {/* Header row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EFECE6] pb-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-mono text-sm font-bold text-zinc-900">
                          {order.transferNumber}
                        </span>
                        <span className="text-zinc-300 text-xs">·</span>
                        <span className="text-xs text-zinc-500">
                          Carrier:{' '}
                          <strong className="text-zinc-800 font-semibold">{order.carrier}</strong>
                        </span>
                        {order.trackingNumber && (
                          <>
                            <span className="text-zinc-300 text-xs">·</span>
                            <span className="text-xs text-sky-700 font-mono font-medium bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md">
                              Tracking: {order.trackingNumber}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Status Indicator */}
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                            isPending
                              ? 'bg-amber-50 border-amber-200 text-amber-700'
                              : isInTransit
                              ? 'bg-sky-50 border-sky-200 text-sky-700'
                              : isReceived
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-rose-50 border-rose-200 text-rose-700'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isPending
                                ? 'bg-amber-500'
                                : isInTransit
                                ? 'bg-sky-500 animate-pulse'
                                : isReceived
                                ? 'bg-emerald-500'
                                : 'bg-rose-500 animate-pulse'
                            }`}
                          />
                          <span>
                            {isPending
                              ? 'Pending Dispatch'
                              : isInTransit
                              ? 'In-Transit'
                              : isReceived
                              ? 'Received'
                              : order.isDiscrepancyResolved
                              ? 'Discrepancy (Resolved)'
                              : 'Discrepancy'}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Warehouse Route Strip */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs bg-gradient-to-r from-slate-50 to-indigo-50/30 p-3 rounded-lg border border-[#EFECE6]">
                      <div className="flex items-center gap-3 flex-1">
                        <div className="w-11 h-11 rounded-lg bg-white border border-[#E6E5E1] overflow-hidden shrink-0 flex items-center justify-center">
                          {firstItem?.product?.image ? (
                            <img
                              src={firstItem.product.image}
                              alt={firstItem.product.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Boxes className="w-4 h-4 text-indigo-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="font-semibold text-zinc-900 block truncate">
                            {firstItem?.product?.name}
                          </span>
                          <span className="font-mono text-[11px] text-indigo-700 font-medium">
                            {firstItem?.product?.sku}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 flex-1">
                        <div className="flex-1 min-w-0">
                          <span className="text-[11px] text-zinc-400 block">Origin Facility</span>
                          <span className="font-semibold text-zinc-900 block truncate">
                            {order.sourceWarehouse?.name}
                          </span>
                          <span className="text-violet-700 font-mono text-[11px] block">
                            Bin: {firstItem?.sourceBin?.code || 'Assigned Bin'}
                          </span>
                        </div>

                        <ArrowRight className="w-4 h-4 text-indigo-500 shrink-0" />

                        <div className="flex-1 min-w-0">
                          <span className="text-[11px] text-zinc-400 block">
                            Destination Facility
                          </span>
                          <span className="font-semibold text-zinc-900 block truncate">
                            {order.targetWarehouse?.name}
                          </span>
                          <span className="text-emerald-700 font-mono text-[11px] block">
                            Bin: {firstItem?.targetBin?.code || 'Receiving Dock'}
                          </span>
                        </div>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <span className="text-[11px] text-zinc-400 block">Quantity</span>
                        <span className="font-mono text-sm font-bold text-indigo-700 tabular-nums">
                          {firstItem?.requestedQuantity} units
                        </span>
                      </div>
                    </div>

                    {order.notes && <p className="text-zinc-500 italic text-xs">"{order.notes}"</p>}

                    {/* Discrepancy details if present */}
                    {isDiscrepancy && (
                      <div className="bg-rose-50/70 border border-rose-200 rounded-lg p-3 text-xs space-y-1.5">
                        <div className="flex items-center gap-2 font-semibold text-rose-800">
                          <ShieldAlert className="w-4 h-4 text-rose-600" />
                          <span>Audit Notice: {order.discrepancyReason}</span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-zinc-700 font-mono">
                          <span>Requested: {firstItem?.requestedQuantity}</span>
                          <span>·</span>
                          <span>Dispatched: {firstItem?.dispatchedQuantity}</span>
                          <span>·</span>
                          <span className="text-rose-700 font-bold">
                            Received: {firstItem?.receivedQuantity} (Shortage:{' '}
                            {firstItem?.discrepancyQuantity})
                          </span>
                        </div>
                        {firstItem?.inspectionNotes && (
                          <p className="text-zinc-600 text-[11px]">
                            Inspection Log: {firstItem.inspectionNotes}
                          </p>
                        )}
                        {order.isDiscrepancyResolved ? (
                          <div className="text-emerald-700 text-[11px] flex items-center gap-1.5 mt-1 pt-1 border-t border-rose-200/60">
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Resolution: {order.discrepancyResolutionNotes}</span>
                          </div>
                        ) : (
                          <div className="pt-1">
                            <motion.button
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={() => {
                                setResolvingOrder(order);
                                setResolutionNotes('');
                              }}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 rounded-lg transition-all shadow-xs"
                            >
                              Settle Discrepancy Audit
                            </motion.button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Actions row */}
                    <div className="flex items-center justify-between pt-1 border-t border-[#EFECE6] text-xs">
                      <span className="text-zinc-400 text-[11px]">
                        Created: {new Date(order.createdAt).toLocaleDateString()}
                      </span>

                      <div className="flex items-center gap-2">
                        {isPending && (
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => {
                              setDispatchOrder(order);
                              setTrackingNumber('');
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-lg transition-all shadow-xs"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Dispatch Shipment</span>
                          </motion.button>
                        )}

                        {isInTransit && (
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => {
                              setReceiveOrder(order);
                              setReceivedQty('');
                              setHasDiscrepancy(false);
                              setDiscrepancyReason('Shortage during transit');
                              setConditionNotes('');
                              setTargetBinId(availableTargetBins[0]?.id || '');
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 rounded-lg transition-all shadow-xs"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>Inspect & Receive Dock</span>
                          </motion.button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* CREATE TRANSFER MODAL */}
      <AnimatePresence>
        {isCreateOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeCreateModal}
            className="fixed inset-0 bg-zinc-900/35 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreateSubmit}
              className="bg-white border border-emerald-100 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-[#EFECE6] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Create Inter-Warehouse Transfer
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Route stock between distribution centers, regional hubs, and retail stores
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeCreateModal}
                  className="text-zinc-400 hover:text-zinc-800"
                >
                  ✕
                </button>
              </div>

              {formError && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Source Warehouse (Origin)
                  </label>
                  <select
                    value={sourceWarehouseId}
                    onChange={(e) => setSourceWarehouseId(e.target.value)}
                    className="w-full bg-white border border-[#E6E5E1] rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-emerald-400"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.city})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Destination Warehouse (Target)
                  </label>
                  <select
                    value={targetWarehouseId}
                    onChange={(e) => setTargetWarehouseId(e.target.value)}
                    className="w-full bg-white border border-[#E6E5E1] rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-emerald-400"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.city})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Product / SKU
                  </label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full bg-white border border-[#E6E5E1] rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-emerald-400"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Transfer Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={
                      sourceStock ? sourceStock.quantityOnHand - sourceStock.quantityReserved : 500
                    }
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="Enter transfer quantity (e.g. 10)"
                    className="w-full bg-white border border-emerald-200 rounded-lg px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-emerald-400 font-mono"
                  />
                  <span className="text-[11px] text-zinc-500 mt-1 block">
                    Available in Origin:{' '}
                    <strong className="text-emerald-700 font-mono">
                      {sourceStock
                        ? sourceStock.quantityOnHand - sourceStock.quantityReserved
                        : 0}{' '}
                      units
                    </strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Logistics Carrier
                  </label>
                  <select
                    value={carrier}
                    onChange={(e) => setCarrier(e.target.value)}
                    className="w-full bg-white border border-[#E6E5E1] rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-emerald-400"
                  >
                    <option value="FedEx Freight Ground">FedEx Freight Ground</option>
                    <option value="DHL Industrial Haul">DHL Industrial Haul</option>
                    <option value="Internal Shuttle Fleet">Internal Shuttle Fleet</option>
                    <option value="XPO Logistics Transit">XPO Logistics Transit</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Internal Notes
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Expedited store replenishment"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full bg-white border border-[#E6E5E1] rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFECE6]">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
                >
                  Cancel
                </button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 rounded-lg transition-all shadow-xs"
                >
                  Submit Transfer Order
                </motion.button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DISPATCH SHIPMENT MODAL */}
      <AnimatePresence>
        {dispatchOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setDispatchOrder(null)}
            className="fixed inset-0 bg-zinc-900/35 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-indigo-100 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-[#EFECE6] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Dispatch Transfer Shipment
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Order {dispatchOrder.transferNumber} — Moves status to In-Transit
                  </p>
                </div>
                <button
                  onClick={() => setDispatchOrder(null)}
                  className="text-zinc-400 hover:text-zinc-800"
                >
                  ✕
                </button>
              </div>

              <p className="text-xs text-zinc-600">
                Dispatching decrements physical stock from origin warehouse{' '}
                <strong className="text-zinc-900">{dispatchOrder.sourceWarehouse?.name}</strong> and
                moves{' '}
                <strong className="text-indigo-700 font-mono">
                  {dispatchOrder.items[0]?.requestedQuantity} units
                </strong>{' '}
                into active transit tracking.
              </p>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Carrier Tracking Number
                </label>
                <input
                  type="text"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="e.g. FX-9912-3841-US"
                  className="w-full bg-white border border-indigo-200 rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-indigo-400 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFECE6]">
                <button
                  onClick={() => setDispatchOrder(null)}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
                >
                  Cancel
                </button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleDispatchSubmit}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-lg transition-all shadow-xs"
                >
                  Confirm Dispatch
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* RECEIVE SHIPMENT & DISCREPANCY INSPECTOR MODAL */}
      <AnimatePresence>
        {receiveOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setReceiveOrder(null)}
            className="fixed inset-0 bg-zinc-900/35 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-emerald-100 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-[#EFECE6] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Receiving Dock Inspection
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Shipment {receiveOrder.transferNumber} — Arriving at{' '}
                    {receiveOrder.targetWarehouse?.name}
                  </p>
                </div>
                <button
                  onClick={() => setReceiveOrder(null)}
                  className="text-zinc-400 hover:text-zinc-800"
                >
                  ✕
                </button>
              </div>

              <div className="bg-[#FAFAF9] p-3 rounded-xl border border-[#E6E5E1] text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Item SKU:</span>
                  <span className="text-indigo-700 font-mono font-semibold">
                    {receiveOrder.items[0]?.product?.sku}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Dispatched Quantity:</span>
                  <span className="text-zinc-900 font-mono font-bold">
                    {receiveOrder.items[0]?.dispatchedQuantity ||
                      receiveOrder.items[0]?.requestedQuantity}{' '}
                    units
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Physical Received Count
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={receivedQty}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setReceivedQty(raw);
                      if (raw.trim() !== '') {
                        const val = parseInt(raw, 10) || 0;
                        const expected =
                          receiveOrder.items[0]?.dispatchedQuantity ||
                          receiveOrder.items[0]?.requestedQuantity ||
                          0;
                        if (val !== expected) {
                          setHasDiscrepancy(true);
                        }
                      }
                    }}
                    placeholder={`Expected: ${
                      receiveOrder.items[0]?.dispatchedQuantity ||
                      receiveOrder.items[0]?.requestedQuantity ||
                      0
                    } units`}
                    className="w-full bg-white border border-emerald-200 rounded-lg px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-emerald-400 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Target Bin Slot (Putaway)
                  </label>
                  <select
                    value={targetBinId}
                    onChange={(e) => setTargetBinId(e.target.value)}
                    className="w-full bg-white border border-[#E6E5E1] rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-emerald-400 font-mono"
                  >
                    {availableTargetBins.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} ({b.zone})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-3 bg-[#FAFAF9] rounded-xl border border-[#E6E5E1] space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-zinc-800 font-medium">
                  <input
                    type="checkbox"
                    checked={hasDiscrepancy}
                    onChange={(e) => setHasDiscrepancy(e.target.checked)}
                    className="rounded border-zinc-300 text-rose-600 focus:ring-0"
                  />
                  <span>Flag shipment discrepancy (shortage, transit damage, carton breach)</span>
                </label>

                {hasDiscrepancy && (
                  <div className="space-y-2 pt-2 border-t border-[#EFECE6]">
                    <div>
                      <label className="block text-[11px] text-zinc-500 mb-1">
                        Discrepancy Reason
                      </label>
                      <select
                        value={discrepancyReason}
                        onChange={(e) => setDiscrepancyReason(e.target.value)}
                        className="w-full bg-white border border-[#E6E5E1] rounded-lg px-2.5 py-1 text-xs text-zinc-900"
                      >
                        <option value="Shortage on arrival (Missing units from manifest)">
                          Shortage on arrival (Missing units from manifest)
                        </option>
                        <option value="Package crushed/impact damage during transport">
                          Package crushed/impact damage during transport
                        </option>
                        <option value="Water/moisture ingress in carrier container">
                          Water/moisture ingress in carrier container
                        </option>
                        <option value="Wrong SKU received vs transfer slip">
                          Wrong SKU received vs transfer slip
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-zinc-500 mb-1">
                        Inspection Notes
                      </label>
                      <textarea
                        rows={2}
                        value={conditionNotes}
                        onChange={(e) => setConditionNotes(e.target.value)}
                        placeholder="e.g. 2 units had crushed master cartons. Moved to quarantine rack."
                        className="w-full bg-white border border-[#E6E5E1] rounded-lg px-2.5 py-1 text-xs text-zinc-900"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFECE6]">
                <button
                  onClick={() => setReceiveOrder(null)}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
                >
                  Cancel
                </button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleReceiveSubmit}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all shadow-xs ${
                    hasDiscrepancy
                      ? 'text-white bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500'
                      : 'text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500'
                  }`}
                >
                  {hasDiscrepancy ? 'Log Discrepancy & Receive' : 'Confirm Full Receipt'}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* RESOLVE DISCREPANCY MODAL */}
      <AnimatePresence>
        {resolvingOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setResolvingOrder(null)}
            className="fixed inset-0 bg-zinc-900/35 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-rose-100 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-[#EFECE6] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">Discrepancy Settlement</h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Resolution for {resolvingOrder.transferNumber}
                  </p>
                </div>
                <button
                  onClick={() => setResolvingOrder(null)}
                  className="text-zinc-400 hover:text-zinc-800"
                >
                  ✕
                </button>
              </div>

              <div className="text-xs text-zinc-600">
                Reason:{' '}
                <span className="text-rose-600 font-semibold">
                  {resolvingOrder.discrepancyReason}
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Settlement Action
                </label>
                <select
                  value={resolveAction}
                  onChange={(e) => setResolveAction(e.target.value)}
                  className="w-full bg-white border border-[#E6E5E1] rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-emerald-400"
                >
                  <option value="CLAIM_INSURANCE">
                    Carrier Freight Claim (FedEx/DHL Reimbursement)
                  </option>
                  <option value="WRITE_OFF">
                    Write-off as Transit Inventory Loss (Damaged Goods)
                  </option>
                  <option value="SUPPLIER_REPLACEMENT">
                    Supplier Manufacturer Warranty Replacement
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Audit Settlement Notes
                </label>
                <textarea
                  rows={3}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="e.g. Carrier claim #CL-98124 approved by FedEx Freight. Check credit applied."
                  className="w-full bg-white border border-[#E6E5E1] rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFECE6]">
                <button
                  onClick={() => setResolvingOrder(null)}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
                >
                  Cancel
                </button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleResolveSubmit}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 rounded-lg transition-all shadow-xs"
                >
                  Close & Resolve Audit
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

