import React, { useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'motion/react';
import { useWms } from '../../context/WmsContext';
import { BinLocation, ZoneType } from '../../types/wms';
import {
  Grid,
  Box,
  Scale,
  Info,
  Plus,
  Minus,
  Building2,
  Maximize2,
  Layers,
  MapPin,
} from 'lucide-react';

export const WarehouseFloorPlan: React.FC = () => {
  const navigate = useNavigate();
  const search = useSearch({ from: '/slotting' });

  const { warehouses, bins, inventory, updateBinCapacity } = useWms();
  const selectedWarehouseId = search.warehouseId || 'wh-ord';
  const selectedAisleParam = search.aisle || 'A01';
  const [selectedBin, setSelectedBin] = useState<BinLocation | null>(null);

  const currentWarehouse = warehouses.find((w) => w.id === selectedWarehouseId) || warehouses[0];
  const warehouseBins = bins.filter((b) => b.warehouseId === currentWarehouse?.id);

  const availableAisles = Array.from(new Set(warehouseBins.map((b) => b.aisle))).sort();

  const activeAisle = availableAisles.includes(selectedAisleParam)
    ? selectedAisleParam
    : availableAisles[0] || 'A01';

  const aisleBins = warehouseBins.filter((b) => b.aisle === activeAisle);
  const availableRacks = Array.from(new Set(aisleBins.map((b) => b.rack))).sort();
  const availableShelves = ['S3', 'S2', 'S1'];

  const getZoneBadge = (zone: ZoneType) => {
    switch (zone) {
      case 'FAST_PICK':
        return {
          label: 'Fast Pick',
          bg: 'bg-emerald-50/70',
          border: 'border-emerald-200',
          text: 'text-emerald-700',
          dot: 'bg-emerald-500',
          ring: 'ring-emerald-500/20 border-emerald-600',
        };
      case 'BULK_STORAGE':
        return {
          label: 'Bulk Storage',
          bg: 'bg-indigo-50/60',
          border: 'border-indigo-200',
          text: 'text-indigo-700',
          dot: 'bg-indigo-500',
          ring: 'ring-indigo-500/20 border-indigo-600',
        };
      case 'STAGING':
        return {
          label: 'Dock Staging',
          bg: 'bg-amber-50/70',
          border: 'border-amber-200',
          text: 'text-amber-700',
          dot: 'bg-amber-500',
          ring: 'ring-amber-500/20 border-amber-600',
        };
      case 'QUARANTINE':
        return {
          label: 'Quarantine Damaged',
          bg: 'bg-rose-50/70',
          border: 'border-rose-200',
          text: 'text-rose-700',
          dot: 'bg-rose-500',
          ring: 'ring-rose-500/20 border-rose-600',
        };
      default:
        return {
          label: zone,
          bg: 'bg-white',
          border: 'border-[#E6E5E1]',
          text: 'text-zinc-700',
          dot: 'bg-zinc-400',
          ring: 'ring-indigo-500/20 border-indigo-600',
        };
    }
  };

  // Re-sync selectedBin from updated bins array so capacity updates reflect live
  const activeSelectedBin = selectedBin
    ? bins.find((b) => b.id === selectedBin.id) || selectedBin
    : null;

  const selectedBinInventory = activeSelectedBin
    ? inventory.find((i) => i.binLocationId === activeSelectedBin.id)
    : null;

  const selectedWeightPct = activeSelectedBin
    ? Math.min(
        100,
        Math.round((activeSelectedBin.currentWeightKg / activeSelectedBin.maxWeightKg) * 100),
      )
    : 0;

  return (
    <div className="space-y-4">
      {/* Header and Facility Selection */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 flex items-center gap-2">
            <span className="w-2 h-5 rounded-full bg-gradient-to-b from-violet-500 to-fuchsia-500" />
            <Grid className="w-4 h-4 text-violet-600" />
            <span>Spatial Slotting: Bin / Rack / Shelf Locator</span>
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Hierarchical coordinate addressing: [Aisle]-[Rack]-[Shelf]-[Bin] with dynamic weight capacity tracking
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={currentWarehouse?.id || 'wh-ord'}
            onChange={(e) => {
              setSelectedBin(null);
              navigate({
                to: '/slotting',
                search: { warehouseId: e.target.value },
              });
            }}
            className="bg-white border border-violet-200 rounded-lg px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-violet-400 font-medium shadow-xs"
          >
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.city}, {w.state})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Colorful Facility Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 text-xs">
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-indigo-50/90 to-white border border-indigo-200/80 rounded-xl px-4 py-3 flex items-center justify-between shadow-xs"
        >
          <div>
            <span className="font-mono font-bold text-indigo-700 text-sm block">
              {currentWarehouse?.code}
            </span>
            <span className="text-[11px] font-medium text-indigo-900/70">
              {currentWarehouse?.type.replace('_', ' ')}
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <Building2 className="w-4 h-4" />
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-teal-50/90 to-white border border-teal-200/80 rounded-xl px-4 py-3 flex items-center justify-between shadow-xs"
        >
          <div>
            <span className="font-mono font-bold text-teal-700 text-sm tabular-nums block">
              {currentWarehouse?.capacitySqFt.toLocaleString()} sq ft
            </span>
            <span className="text-[11px] font-medium text-teal-900/70">
              Clear height: 36 ft high bay
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-teal-100 border border-teal-200 flex items-center justify-center text-teal-600">
            <Maximize2 className="w-4 h-4" />
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-violet-50/90 to-white border border-violet-200/80 rounded-xl px-4 py-3 flex items-center justify-between shadow-xs"
        >
          <div>
            <span className="font-mono font-bold text-violet-700 text-sm tabular-nums block">
              {currentWarehouse?.totalBins} slots
            </span>
            <span className="text-[11px] font-medium text-violet-900/70">
              {currentWarehouse?.utilizedBins} occupied (
              {Math.round(
                ((currentWarehouse?.utilizedBins || 1) / (currentWarehouse?.totalBins || 1)) * 100,
              )}
              %)
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-violet-100 border border-violet-200 flex items-center justify-center text-violet-600">
            <Layers className="w-4 h-4" />
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="bg-gradient-to-br from-amber-50/90 to-white border border-amber-200/80 rounded-xl px-4 py-3 flex items-center justify-between shadow-xs"
        >
          <div className="min-w-0 pr-2">
            <span className="font-semibold text-amber-900 truncate text-sm block">
              {currentWarehouse?.address}
            </span>
            <span className="text-[11px] font-medium text-amber-900/70">
              {currentWarehouse?.city}, {currentWarehouse?.state}
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
        </motion.div>
      </div>

      {/* Main Floor Plan Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Rack & Bin Elevation Grid */}
        <div className="lg:col-span-2 space-y-3 bg-white p-4 rounded-xl border border-[#E6E5E1] shadow-xs">
          {/* Aisle Selection Tabs */}
          <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3 flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-500 font-medium">Aisle:</span>
              <div className="flex items-center gap-1 bg-[#F7F6F3] p-1 rounded-xl border border-[#E6E5E1]">
                {availableAisles.map((aisle) => {
                  const isActive = activeAisle === aisle;
                  return (
                    <button
                      key={aisle}
                      onClick={() => {
                        setSelectedBin(null);
                        navigate({
                          to: '/slotting',
                          search: {
                            warehouseId: currentWarehouse?.id,
                            aisle,
                          },
                        });
                      }}
                      className={`relative px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                        isActive ? 'text-white' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="slotting-aisle-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                          className="absolute inset-0 bg-gradient-to-r from-violet-600 to-indigo-600 rounded-lg shadow-xs"
                        />
                      )}
                      <span className="relative z-10">Aisle {aisle}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-3 text-[11px] font-medium text-zinc-600">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>Fast Pick</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                <span>Bulk</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <span>Staging</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <span>Quarantine</span>
              </div>
            </div>
          </div>

          {/* Elevation View across Racks and Shelves */}
          <AnimatePresence mode="wait">
            <motion.div
              key={`${currentWarehouse?.id}-${activeAisle}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-3 pt-1"
            >
              {availableRacks.map((rack) => (
                <div key={rack} className="bg-[#FAFAF9] p-3.5 rounded-xl border border-[#E6E5E1]">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-mono font-bold text-violet-800 bg-violet-50 border border-violet-200 px-2 py-0.5 rounded-md">
                      Rack {rack} (Aisle {activeAisle})
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      Structural Steel Pallet Racking
                    </span>
                  </div>

                  <div className="space-y-2">
                    {availableShelves.map((shelf) => {
                      const shelfBins = aisleBins.filter(
                        (b) => b.rack === rack && b.shelf === shelf,
                      );

                      return (
                        <div
                          key={shelf}
                          className="flex items-center gap-2.5 bg-white p-2 rounded-lg border border-[#EFECE6]"
                        >
                          <div className="w-14 text-center shrink-0">
                            <span className="font-mono text-xs font-bold text-indigo-700 block">
                              {shelf}
                            </span>
                            <span className="text-[9px] text-zinc-400 uppercase tracking-tight">
                              {shelf === 'S3'
                                ? 'High Bay'
                                : shelf === 'S2'
                                ? 'Mid Tier'
                                : 'Pick Face'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
                            {shelfBins.length === 0 ? (
                              <div className="col-span-full text-center py-2 text-[11px] text-zinc-400">
                                No slots configured on this shelf tier.
                              </div>
                            ) : (
                              shelfBins.map((bin) => {
                                const zoneStyle = getZoneBadge(bin.zone);
                                const isSelected = activeSelectedBin?.id === bin.id;
                                const weightPct = Math.round(
                                  (bin.currentWeightKg / bin.maxWeightKg) * 100,
                                );

                                return (
                                  <motion.button
                                    key={bin.id}
                                    whileHover={{ scale: 1.03, y: -2 }}
                                    whileTap={{ scale: 0.97 }}
                                    onClick={() => setSelectedBin(bin)}
                                    className={`p-2.5 rounded-lg text-left transition-colors border ${
                                      isSelected
                                        ? `bg-white shadow-md ring-2 ${zoneStyle.ring}`
                                        : `${zoneStyle.bg} ${zoneStyle.border} hover:shadow-xs`
                                    }`}
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="font-mono text-xs font-bold text-zinc-900 flex items-center gap-1.5">
                                        <span className={`w-2 h-2 rounded-full ${zoneStyle.dot}`} />
                                        {bin.bin}
                                      </span>
                                      <span className={`text-[10px] font-mono font-semibold ${zoneStyle.text}`}>
                                        {weightPct}% wt
                                      </span>
                                    </div>

                                    <div className="text-[11px] font-mono font-medium text-zinc-700 truncate mt-1">
                                      {bin.skuOccupied || 'Empty Slot'}
                                    </div>

                                    <div className="flex items-center justify-between text-[10px] text-zinc-500 mt-1">
                                      <span>{bin.quantityOccupied || 0} units</span>
                                      <span className="font-mono text-[9px]">{bin.code}</span>
                                    </div>
                                  </motion.button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Selected Bin Inspection Panel */}
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-[#E6E5E1] space-y-4 shadow-xs">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-violet-700 flex items-center gap-1.5">
              <Box className="w-4 h-4 text-violet-600" />
              <span>Bin Slot Inspector</span>
            </h3>

            <AnimatePresence mode="wait">
              {activeSelectedBin ? (
                <motion.div
                  key={activeSelectedBin.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div className="bg-gradient-to-br from-violet-50 to-indigo-50/70 p-3 rounded-xl border border-violet-200 text-center">
                    <span className="text-[10px] text-violet-700 font-semibold uppercase tracking-widest block">
                      Slotting Coordinate
                    </span>
                    <span className="font-mono text-lg font-bold text-indigo-900 block mt-0.5">
                      {activeSelectedBin.code}
                    </span>
                    <div className="flex items-center justify-center gap-2 text-xs text-indigo-700/80 mt-1 font-medium">
                      <span>Aisle {activeSelectedBin.aisle}</span>
                      <span>·</span>
                      <span>Rack {activeSelectedBin.rack}</span>
                      <span>·</span>
                      <span>Shelf {activeSelectedBin.shelf}</span>
                      <span>·</span>
                      <span>Bin {activeSelectedBin.bin}</span>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between border-b border-[#EFECE6] pb-1.5">
                      <span className="text-zinc-500">Assigned SKU:</span>
                      <span className="font-mono text-indigo-700 font-semibold">
                        {activeSelectedBin.skuOccupied || 'None (Open for Slotting)'}
                      </span>
                    </div>

                    {selectedBinInventory?.product && (
                      <div className="flex justify-between border-b border-[#EFECE6] pb-1.5">
                        <span className="text-zinc-500">Product Name:</span>
                        <span className="text-zinc-900 font-medium text-right max-w-xs truncate">
                          {selectedBinInventory.product.name}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between border-b border-[#EFECE6] pb-1.5">
                      <span className="text-zinc-500">Physical Count:</span>
                      <span className="font-mono text-emerald-700 font-bold">
                        {activeSelectedBin.quantityOccupied || 0} units
                      </span>
                    </div>

                    <div className="flex justify-between border-b border-[#EFECE6] pb-1.5">
                      <span className="text-zinc-500">Zone Type:</span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                          getZoneBadge(activeSelectedBin.zone).bg
                        } ${getZoneBadge(activeSelectedBin.zone).border} ${
                          getZoneBadge(activeSelectedBin.zone).text
                        }`}
                      >
                        {activeSelectedBin.zone.replace('_', ' ')}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 bg-[#FAFAF9] p-3 rounded-xl border border-[#E6E5E1]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 font-medium flex items-center gap-1">
                        <Scale className="w-3.5 h-3.5 text-violet-600" />
                        <span>Weight Capacity</span>
                      </span>
                      <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                        {activeSelectedBin.currentWeightKg} kg / {activeSelectedBin.maxWeightKg} kg
                      </span>
                    </div>

                    <div className="w-full bg-[#EFECE6] rounded-full h-2.5 overflow-hidden">
                      <motion.div
                        initial={false}
                        animate={{ width: `${selectedWeightPct}%` }}
                        transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                        className={`h-full rounded-full ${
                          selectedWeightPct > 85
                            ? 'bg-gradient-to-r from-rose-500 to-pink-500'
                            : selectedWeightPct > 65
                            ? 'bg-gradient-to-r from-amber-500 to-orange-500'
                            : 'bg-gradient-to-r from-violet-600 to-indigo-600'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#EFECE6] space-y-2">
                    <span className="text-xs text-zinc-500 block font-medium">
                      Interactive Slotting Controls
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          const newWt = Math.max(0, activeSelectedBin.currentWeightKg - 25);
                          updateBinCapacity(activeSelectedBin.id, newWt);
                        }}
                        className="flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                        <span>Unload (-25kg)</span>
                      </motion.button>

                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          const newWt = Math.min(
                            activeSelectedBin.maxWeightKg,
                            activeSelectedBin.currentWeightKg + 25,
                          );
                          updateBinCapacity(activeSelectedBin.id, newWt);
                        }}
                        className="flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 rounded-lg transition-all shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Load (+25kg)</span>
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="empty-inspector"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="py-12 text-center text-xs text-zinc-400 space-y-2"
                >
                  <Info className="w-6 h-6 mx-auto text-violet-300" />
                  <p>
                    Click any bin slot from the elevation rack to inspect its stored SKU, weight
                    capacity, and coordinates.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
};

