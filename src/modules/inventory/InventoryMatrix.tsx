import React, { useState, useMemo, useCallback } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  ColumnDef,
  SortingState,
} from '@tanstack/react-table';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'motion/react';
import { useWms } from '../../context/WmsContext';
import { InventoryItem } from '../../types/wms';
import {
  Search,
  ArrowUpDown,
  Edit2,
  Send,
  Truck,
  SlidersHorizontal,
  Plus,
  Minus,
  Boxes,
  BookmarkCheck,
  ShieldAlert,
} from 'lucide-react';

export const InventoryMatrix: React.FC = () => {
  const navigate = useNavigate();
  const search = useSearch({ from: '/inventory' });
  const globalFilter = search.q || '';
  const healthFilter = search.health || 'ALL';

  const { inventory, selectedWarehouseId, updateSafetyStock, adjustInventoryStock } = useWms();
  const [sorting, setSorting] = useState<SortingState>([{ id: 'availableQuantity', desc: false }]);

  // Editing safety stock modal
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [newSafetyStock, setNewSafetyStock] = useState<string>('');
  const [newReorderPoint, setNewReorderPoint] = useState<string>('');

  // Quick Stock Adjustment modal
  const [adjustingItem, setAdjustingItem] = useState<InventoryItem | null>(null);
  const [adjustQty, setAdjustQty] = useState<string>('');
  const [adjustReason, setAdjustReason] = useState<string>('Cycle count reconciliation');

  const triggerTransferForProduct = useCallback(
    (productId: string, targetWarehouseId: string) => {
      navigate({
        to: '/transfers',
        search: { productId, targetWarehouseId, create: true },
      });
    },
    [navigate],
  );

  // Filter items by active warehouse selection
  const filteredData = useMemo(() => {
    return inventory.filter((item) => {
      if (selectedWarehouseId !== 'ALL' && item.warehouseId !== selectedWarehouseId) {
        return false;
      }

      const available = item.quantityOnHand - item.quantityReserved;
      const isCritical = available <= 3;
      const isBelowSafety = available <= item.safetyStockLevel;

      if (healthFilter === 'CRITICAL') return isCritical;
      if (healthFilter === 'BELOW_SAFETY') return isBelowSafety;
      if (healthFilter === 'NORMAL') return !isBelowSafety;

      return true;
    });
  }, [inventory, selectedWarehouseId, healthFilter]);

  const columns = useMemo<ColumnDef<InventoryItem>[]>(
    () => [
      {
        id: 'productInfo',
        header: 'Product / SKU',
        accessorFn: (row) => `${row.product?.name} ${row.product?.sku}`,
        cell: ({ row }) => (
          <div className="flex flex-col py-1">
            <span className="font-semibold text-zinc-900 text-xs truncate max-w-xs">
              {row.original.product?.name || 'Unknown Item'}
            </span>
            <div className="flex items-center gap-2 text-[11px] text-zinc-500 mt-0.5">
              <span className="font-mono text-indigo-700 font-semibold">
                {row.original.product?.sku}
              </span>
              <span aria-hidden="true">·</span>
              <span>{row.original.product?.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-emerald-700 font-medium">
                ${row.original.product?.unitPrice.toFixed(2)}
              </span>
            </div>
          </div>
        ),
      },
      {
        id: 'warehouseLocation',
        header: 'Facility & Bin Slot',
        accessorFn: (row) => `${row.warehouse?.name} ${row.binLocation?.code}`,
        cell: ({ row }) => (
          <div className="flex flex-col text-xs py-1">
            <span className="text-zinc-800 font-medium truncate">
              {row.original.warehouse?.name}
            </span>
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 font-mono mt-0.5">
              <span className="text-violet-700 bg-violet-50 px-1.5 py-0.5 rounded border border-violet-200 font-semibold">
                {row.original.binLocation?.code || 'UNASSIGNED'}
              </span>
              <span>({row.original.binLocation?.zone.replace('_', ' ')})</span>
            </div>
          </div>
        ),
      },
      {
        id: 'quantityOnHand',
        header: 'On-Hand',
        accessorKey: 'quantityOnHand',
        cell: ({ getValue }) => (
          <span className="font-mono tabular-nums text-xs font-medium text-zinc-800">
            {getValue<number>()}
          </span>
        ),
      },
      {
        id: 'quantityReserved',
        header: 'Reserved (Holds)',
        accessorKey: 'quantityReserved',
        cell: ({ getValue }) => {
          const val = getValue<number>();
          return (
            <span
              className={`font-mono tabular-nums text-xs ${
                val > 0 ? 'text-amber-600 font-semibold' : 'text-zinc-400'
              }`}
            >
              {val}
            </span>
          );
        },
      },
      {
        id: 'quantityInTransit',
        header: 'In-Transit',
        accessorKey: 'quantityInTransit',
        cell: ({ getValue }) => {
          const val = getValue<number>();
          return (
            <div className="flex items-center gap-1.5 font-mono tabular-nums text-xs">
              <Truck className={`w-3.5 h-3.5 ${val > 0 ? 'text-teal-600' : 'text-zinc-300'}`} />
              <span className={val > 0 ? 'text-teal-700 font-semibold' : 'text-zinc-400'}>
                {val}
              </span>
            </div>
          );
        },
      },
      {
        id: 'availableQuantity',
        header: 'Available',
        accessorFn: (row) => row.quantityOnHand - row.quantityReserved,
        cell: ({ row }) => {
          const available = row.original.quantityOnHand - row.original.quantityReserved;
          const safety = row.original.safetyStockLevel;
          const isCritical = available <= 3;
          const isBelowSafety = available <= safety;

          return (
            <div className="flex items-center gap-1.5">
              <span
                className={`font-mono tabular-nums text-xs font-bold ${
                  isCritical
                    ? 'text-rose-600'
                    : isBelowSafety
                    ? 'text-amber-600'
                    : 'text-emerald-700'
                }`}
              >
                {available}
              </span>
              <span className="text-[11px] text-zinc-400 font-mono">
                / {row.original.maxCapacity}
              </span>
            </div>
          );
        },
      },
      {
        id: 'safetyStockLevel',
        header: 'Safety & Reorder',
        accessorFn: (row) => row.safetyStockLevel,
        cell: ({ row }) => {
          const available = row.original.quantityOnHand - row.original.quantityReserved;
          const safety = row.original.safetyStockLevel;
          const reorder = row.original.reorderPoint;
          const pct = Math.min(100, Math.round((available / Math.max(safety, 1)) * 100));

          return (
            <div className="flex flex-col gap-1 w-32 py-1">
              <div className="flex items-center justify-between text-[11px] text-zinc-500 font-mono">
                <span>Min: {safety}</span>
                <span>Trig: {reorder}</span>
              </div>
              <div className="w-full bg-[#EFECE6] rounded-full h-1.5 overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{ width: `${Math.min(pct, 100)}%` }}
                  transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                  className={`h-full rounded-full ${
                    pct <= 40
                      ? 'bg-gradient-to-r from-rose-500 to-pink-500'
                      : pct <= 100
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                  }`}
                />
              </div>
            </div>
          );
        },
      },
      {
        id: 'stockHealth',
        header: 'Status',
        accessorFn: (row) => {
          const avail = row.quantityOnHand - row.quantityReserved;
          if (avail <= 3) return 0;
          if (avail <= row.safetyStockLevel) return 1;
          return 2;
        },
        cell: ({ row }) => {
          const available = row.original.quantityOnHand - row.original.quantityReserved;
          const safety = row.original.safetyStockLevel;

          if (available <= 3) {
            return (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span>Critical</span>
              </span>
            );
          }
          if (available <= safety) {
            return (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-700 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Below Safety</span>
              </span>
            );
          }
          return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Nominal</span>
            </span>
          );
        },
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => {
          const available = row.original.quantityOnHand - row.original.quantityReserved;
          const isBelowSafety = available <= row.original.safetyStockLevel;

          return (
            <div className="flex items-center gap-1.5">
              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setAdjustingItem(row.original);
                  setAdjustQty('');
                  setAdjustReason('Physical inventory recount');
                }}
                title="Adjust physical stock quantity"
                className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-md border border-transparent hover:border-indigo-200 transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setEditingItem(row.original);
                  setNewSafetyStock('');
                  setNewReorderPoint('');
                }}
                title="Edit safety stock threshold"
                className="p-1.5 text-violet-600 hover:text-violet-800 hover:bg-violet-50 rounded-md border border-transparent hover:border-violet-200 transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </motion.button>

              {isBelowSafety && (
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() =>
                    triggerTransferForProduct(row.original.productId, row.original.warehouseId)
                  }
                  title="Create replenishment stock transfer"
                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-lg transition-all shadow-xs"
                >
                  <Send className="w-3 h-3" />
                  <span>Restock</span>
                </motion.button>
              )}
            </div>
          );
        },
      },
    ],
    [triggerTransferForProduct],
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: {
      sorting,
      globalFilter,
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: (updater) => {
      const next = typeof updater === 'function' ? updater(globalFilter) : updater;
      navigate({
        to: '/inventory',
        search: {
          q: next || undefined,
          health: healthFilter === 'ALL' ? undefined : healthFilter,
        },
        replace: true,
      });
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const totalPhysicalUnits = useMemo(
    () => filteredData.reduce((acc, curr) => acc + curr.quantityOnHand, 0),
    [filteredData],
  );
  const totalReservedHolds = useMemo(
    () => filteredData.reduce((acc, curr) => acc + curr.quantityReserved, 0),
    [filteredData],
  );
  const totalInTransitUnits = useMemo(
    () => filteredData.reduce((acc, curr) => acc + curr.quantityInTransit, 0),
    [filteredData],
  );
  const alertCount = useMemo(
    () =>
      filteredData.filter((i) => i.quantityOnHand - i.quantityReserved <= i.safetyStockLevel)
        .length,
    [filteredData],
  );

  const healthFilterOptions = [
    { key: 'ALL', label: 'All Stock', activeBg: 'bg-indigo-600' },
    { key: 'NORMAL', label: 'Nominal', activeBg: 'bg-emerald-600' },
    { key: 'BELOW_SAFETY', label: 'Below Safety', activeBg: 'bg-amber-600' },
    { key: 'CRITICAL', label: 'Critical Shortage', activeBg: 'bg-rose-600' },
  ] as const;

  return (
    <div className="space-y-4">
      {/* Colorful Summary Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-indigo-50/90 to-white border border-indigo-200/80 rounded-xl px-4 py-3.5 flex items-center justify-between shadow-xs"
        >
          <div>
            <span className="font-mono text-xl font-bold text-indigo-700 tabular-nums block">
              {totalPhysicalUnits.toLocaleString()}
            </span>
            <span className="text-[11px] font-medium text-indigo-900/70">
              Total physical on-hand
            </span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <Boxes className="w-4 h-4" />
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-amber-50/90 to-white border border-amber-200/80 rounded-xl px-4 py-3.5 flex items-center justify-between shadow-xs"
        >
          <div>
            <span className="font-mono text-xl font-bold text-amber-700 tabular-nums block">
              {totalReservedHolds.toLocaleString()}
            </span>
            <span className="text-[11px] font-medium text-amber-900/70">
              Reserved holds
            </span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-600">
            <BookmarkCheck className="w-4 h-4" />
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-teal-50/90 to-white border border-teal-200/80 rounded-xl px-4 py-3.5 flex items-center justify-between shadow-xs"
        >
          <div>
            <span className="font-mono text-xl font-bold text-teal-700 tabular-nums block">
              {totalInTransitUnits.toLocaleString()}
            </span>
            <span className="text-[11px] font-medium text-teal-900/70">
              Truck in-transit stock
            </span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-teal-100 border border-teal-200 flex items-center justify-center text-teal-600">
            <Truck className="w-4 h-4" />
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className={`bg-gradient-to-br rounded-xl px-4 py-3.5 flex items-center justify-between shadow-xs border ${
            alertCount > 0
              ? 'from-rose-50/90 to-white border-rose-200/80'
              : 'from-emerald-50/90 to-white border-emerald-200/80'
          }`}
        >
          <div>
            <span
              className={`font-mono text-xl font-bold tabular-nums block ${
                alertCount > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {alertCount}
            </span>
            <span
              className={`text-[11px] font-medium ${
                alertCount > 0 ? 'text-rose-900/70' : 'text-emerald-900/70'
              }`}
            >
              Safety stock shortages
            </span>
          </div>
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center ${
              alertCount > 0
                ? 'bg-rose-100 border-rose-200 text-rose-600'
                : 'bg-emerald-100 border-emerald-200 text-emerald-600'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
          </div>
        </motion.div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-indigo-500" />
          <input
            type="text"
            value={globalFilter}
            onChange={(e) => {
              const val = e.target.value;
              navigate({
                to: '/inventory',
                search: {
                  q: val || undefined,
                  health: healthFilter === 'ALL' ? undefined : healthFilter,
                },
                replace: true,
              });
            }}
            placeholder="Search SKU, product title, warehouse, or bin slot..."
            className="w-full bg-white border border-indigo-200/80 rounded-lg pl-9 pr-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-indigo-400 transition-colors shadow-xs"
          />
        </div>

        <div className="flex items-center gap-1 bg-[#F7F6F3] p-1 rounded-xl border border-[#E6E5E1] overflow-x-auto">
          {healthFilterOptions.map((option) => {
            const isSelected = healthFilter === option.key;
            return (
              <button
                key={option.key}
                onClick={() =>
                  navigate({
                    to: '/inventory',
                    search: {
                      q: globalFilter || undefined,
                      health: option.key === 'ALL' ? undefined : option.key,
                    },
                  })
                }
                className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isSelected ? 'text-white' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {isSelected && (
                  <motion.div
                    layoutId="inventory-health-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className={`absolute inset-0 rounded-lg shadow-xs ${option.activeBg}`}
                  />
                )}
                <span className="relative z-10">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TanStack Data Table */}
      <div className="border border-[#E6E5E1] rounded-xl overflow-hidden bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className="border-b border-[#EFECE6] bg-gradient-to-r from-slate-50 to-indigo-50/40 text-zinc-600 text-xs font-semibold"
                >
                  {headerGroup.headers.map((header) => (
                    <th key={header.id} className="px-4 py-3 whitespace-nowrap select-none">
                      {header.isPlaceholder ? null : (
                        <div
                          className={`flex items-center gap-1.5 ${
                            header.column.getCanSort() ? 'cursor-pointer hover:text-indigo-700' : ''
                          }`}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {header.column.getCanSort() && (
                            <ArrowUpDown className="w-3 h-3 text-indigo-400" />
                          )}
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-8 text-center text-xs text-zinc-500">
                    No matching inventory records found for current filters.
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-indigo-50/30 transition-colors"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-2.5">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Stock Adjustment Modal */}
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
              className="bg-white border border-indigo-100 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-[#EFECE6] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Quick Stock Adjustment
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {adjustingItem.product?.name} ({adjustingItem.product?.sku})
                  </p>
                  <p className="text-xs text-indigo-700 mt-0.5 font-mono font-medium">
                    {adjustingItem.warehouse?.name} — {adjustingItem.binLocation?.code}
                  </p>
                </div>
                <button
                  onClick={() => setAdjustingItem(null)}
                  className="text-zinc-400 hover:text-zinc-800 text-sm"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Physical On-Hand Quantity
                  </label>
                  <div className="flex items-center gap-2">
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      type="button"
                      onClick={() =>
                        setAdjustQty((prev) =>
                          String(
                            Math.max(0, (parseInt(prev, 10) || adjustingItem.quantityOnHand) - 5),
                          ),
                        )
                      }
                      className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg border border-rose-200 text-xs font-mono font-semibold"
                    >
                      -5
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      type="button"
                      onClick={() =>
                        setAdjustQty((prev) =>
                          String(
                            Math.max(0, (parseInt(prev, 10) || adjustingItem.quantityOnHand) - 1),
                          ),
                        )
                      }
                      className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg border border-rose-200"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </motion.button>

                    <input
                      type="number"
                      min="0"
                      value={adjustQty}
                      onChange={(e) => setAdjustQty(e.target.value)}
                      placeholder={`Current: ${adjustingItem.quantityOnHand}`}
                      className="flex-1 bg-white border border-indigo-200 rounded-lg px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 text-center focus:outline-none focus:border-indigo-400 font-mono font-bold"
                    />

                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      type="button"
                      onClick={() =>
                        setAdjustQty((prev) =>
                          String((parseInt(prev, 10) || adjustingItem.quantityOnHand) + 1),
                        )
                      }
                      className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-200"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      type="button"
                      onClick={() =>
                        setAdjustQty((prev) =>
                          String((parseInt(prev, 10) || adjustingItem.quantityOnHand) + 10),
                        )
                      }
                      className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-200 text-xs font-mono font-semibold"
                    >
                      +10
                    </motion.button>
                  </div>
                  <div className="flex justify-between text-[11px] text-zinc-500 font-mono mt-1.5">
                    <span>Current: {adjustingItem.quantityOnHand} units</span>
                    <span className="text-indigo-700 font-semibold">
                      New Available:{' '}
                      {Math.max(
                        0,
                        (adjustQty.trim() === ''
                          ? adjustingItem.quantityOnHand
                          : parseInt(adjustQty, 10) || 0) - adjustingItem.quantityReserved,
                      )}{' '}
                      units
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Adjustment Reason
                  </label>
                  <select
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    className="w-full bg-white border border-[#E6E5E1] rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-indigo-400"
                  >
                    <option value="Physical inventory recount">Physical inventory recount</option>
                    <option value="Damaged stock scrap">Damaged stock scrap</option>
                    <option value="Customer return restock">Customer return restock</option>
                    <option value="Internal test allocation">Internal test allocation</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFECE6]">
                <button
                  onClick={() => setAdjustingItem(null)}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors"
                >
                  Cancel
                </button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    const parsed = Math.max(0, parseInt(adjustQty, 10) || 0);
                    adjustInventoryStock(adjustingItem.id, parsed);
                    setAdjustingItem(null);
                  }}
                  disabled={adjustQty.trim() === ''}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40 rounded-lg transition-all"
                >
                  Apply Adjustment
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Safety Stock Edit Modal */}
      <AnimatePresence>
        {editingItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setEditingItem(null)}
            className="fixed inset-0 bg-zinc-900/35 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-violet-100 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-[#EFECE6] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Adjust Safety Stock Thresholds
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {editingItem.product?.name} ({editingItem.product?.sku})
                  </p>
                  <p className="text-xs text-violet-700 mt-0.5 font-mono font-medium">
                    Location: {editingItem.warehouse?.name} — {editingItem.binLocation?.code}
                  </p>
                </div>
                <button
                  onClick={() => setEditingItem(null)}
                  className="text-zinc-400 hover:text-zinc-800 text-sm"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Safety Stock Level (Buffer minimum)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newSafetyStock}
                    onChange={(e) => setNewSafetyStock(e.target.value)}
                    placeholder={`Enter safety buffer (current: ${editingItem.safetyStockLevel})`}
                    className="w-full bg-white border border-violet-200 rounded-lg px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-violet-400 font-mono"
                  />
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Stock below this count triggers low-inventory alerts and auto-restock recommendations.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Reorder Point (Procurement / Transfer Trigger)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newReorderPoint}
                    onChange={(e) => setNewReorderPoint(e.target.value)}
                    placeholder={`Enter reorder point (current: ${editingItem.reorderPoint})`}
                    className="w-full bg-white border border-violet-200 rounded-lg px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-violet-400 font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFECE6]">
                <button
                  onClick={() => setEditingItem(null)}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors"
                >
                  Cancel
                </button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    const safety =
                      newSafetyStock.trim() === ''
                        ? editingItem.safetyStockLevel
                        : Math.max(0, parseInt(newSafetyStock, 10) || 0);
                    const reorder =
                      newReorderPoint.trim() === ''
                        ? editingItem.reorderPoint
                        : Math.max(0, parseInt(newReorderPoint, 10) || 0);
                    updateSafetyStock(editingItem.id, safety, reorder);
                    setEditingItem(null);
                  }}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 rounded-lg transition-all"
                >
                  Save Thresholds
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

