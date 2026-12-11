import React from 'react';
import { motion } from 'motion/react';
import { useWms } from '../../context/WmsContext';
import { Building2, MapPin } from 'lucide-react';

const FACILITY_DOTS = [
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-violet-500',
];

export const WarehouseSelector: React.FC = () => {
  const { warehouses, selectedWarehouseId, setSelectedWarehouseId } = useWms();

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
      <div className="text-xs text-zinc-500 font-medium shrink-0 mr-1.5 flex items-center gap-1.5">
        <Building2 className="w-3.5 h-3.5 text-indigo-500" />
        <span>Facility:</span>
      </div>

      <button
        onClick={() => setSelectedWarehouseId('ALL')}
        className={`relative px-3 py-1.5 text-xs rounded-full transition-colors whitespace-nowrap shrink-0 ${
          selectedWarehouseId === 'ALL'
            ? 'text-indigo-900 font-semibold'
            : 'text-zinc-500 hover:text-zinc-900 hover:bg-[#F7F6F3]'
        }`}
      >
        {selectedWarehouseId === 'ALL' && (
          <motion.span
            layoutId="warehouse-selector-pill"
            transition={{ type: 'spring', stiffness: 450, damping: 34 }}
            className="absolute inset-0 bg-indigo-50 border border-indigo-200 rounded-full shadow-xs"
          />
        )}
        <span className="relative z-10">All Locations</span>
      </button>

      {warehouses.map((wh, idx) => {
        const isSelected = selectedWarehouseId === wh.id;
        const utilizationPct = Math.round((wh.utilizedBins / wh.totalBins) * 100);
        const dotColor = FACILITY_DOTS[idx % FACILITY_DOTS.length];

        return (
          <button
            key={wh.id}
            onClick={() => setSelectedWarehouseId(wh.id)}
            className={`relative flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-full transition-colors whitespace-nowrap shrink-0 ${
              isSelected
                ? 'text-zinc-900 font-semibold'
                : 'text-zinc-500 hover:text-zinc-900 hover:bg-[#F7F6F3]'
            }`}
          >
            {isSelected && (
              <motion.span
                layoutId="warehouse-selector-pill"
                transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                className="absolute inset-0 bg-white border border-indigo-200 rounded-full shadow-[0_1px_4px_rgba(79,70,229,0.1)]"
              />
            )}
            <span className={`relative z-10 w-2 h-2 rounded-full ${dotColor}`} />
            <span className="relative z-10">{wh.name}</span>
            <span className="relative z-10 text-zinc-400 flex items-center gap-0.5 text-[11px]">
              <MapPin className="w-3 h-3 inline" />
              {wh.city}
            </span>
            <span
              className={`relative z-10 font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded-md ${
                utilizationPct >= 85
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {utilizationPct}%
            </span>
          </button>
        );
      })}
    </div>
  );
};
