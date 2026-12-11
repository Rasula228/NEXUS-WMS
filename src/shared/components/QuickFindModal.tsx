import React, { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'motion/react';
import { useWms } from '../../context/WmsContext';
import {
  Search,
  X,
  Package,
  Warehouse,
  ArrowLeftRight,
  ChevronRight,
} from 'lucide-react';

interface QuickFindModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QuickFindModal: React.FC<QuickFindModalProps> = ({ isOpen, onClose }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const { products, warehouses, transfers, setSelectedWarehouseId } = useWms();

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchedProducts = products
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q),
      )
      .slice(0, 5);

    const matchedWarehouses = warehouses
      .filter(
        (w) =>
          !q ||
          w.name.toLowerCase().includes(q) ||
          w.code.toLowerCase().includes(q) ||
          w.city.toLowerCase().includes(q),
      )
      .slice(0, 4);

    const matchedTransfers = transfers
      .filter(
        (t) =>
          !q ||
          t.transferNumber.toLowerCase().includes(q) ||
          t.status.toLowerCase().includes(q) ||
          (t.carrier && t.carrier.toLowerCase().includes(q)),
      )
      .slice(0, 4);

    return { matchedProducts, matchedWarehouses, matchedTransfers };
  }, [searchQuery, products, warehouses, transfers]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 bg-zinc-900/35 backdrop-blur-[3px] z-50 flex items-start justify-center p-4 pt-16 sm:pt-24"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#E6E5E1] rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden"
          >
            {/* Search Input Header */}
            <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-[#EFECE6] bg-gradient-to-r from-indigo-50/40 via-white to-violet-50/40">
              <Search className="w-4 h-4 text-indigo-500 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKUs, products, facilities, or transfer numbers..."
                className="flex-1 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none bg-transparent"
              />
              <button
                onClick={onClose}
                aria-label="Close Quick Find"
                className="p-1 text-zinc-400 hover:text-zinc-700 rounded-md transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Results */}
            <div className="max-h-80 overflow-y-auto p-3 space-y-4">
              {/* Products */}
              {searchResults.matchedProducts.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 px-2 block">
                    Products & SKUs
                  </span>
                  {searchResults.matchedProducts.map((p) => (
                    <motion.button
                      key={p.id}
                      whileHover={{ x: 2 }}
                      onClick={() => {
                        navigate({ to: '/inventory', search: { q: p.sku } });
                        onClose();
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-indigo-50/60 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 shrink-0">
                          <Package className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-medium text-zinc-900 block truncate">
                            {p.name}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-500">
                            {p.sku} · ${p.unitPrice.toFixed(2)}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] text-indigo-600 font-medium flex items-center gap-1 shrink-0">
                        Matrix <ChevronRight className="w-3 h-3" />
                      </span>
                    </motion.button>
                  ))}
                </div>
              )}

              {/* Warehouses */}
              {searchResults.matchedWarehouses.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-600 px-2 block">
                    Facilities & Hubs
                  </span>
                  {searchResults.matchedWarehouses.map((w) => (
                    <motion.button
                      key={w.id}
                      whileHover={{ x: 2 }}
                      onClick={() => {
                        setSelectedWarehouseId(w.id);
                        navigate({ to: '/slotting', search: { warehouseId: w.id } });
                        onClose();
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-violet-50/60 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-1.5 rounded-lg bg-violet-50 text-violet-600 border border-violet-100 shrink-0">
                          <Warehouse className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-medium text-zinc-900 block truncate">
                            {w.name}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-500">
                            {w.code} · {w.city}, {w.state}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] text-violet-600 font-medium flex items-center gap-1 shrink-0">
                        Slotting <ChevronRight className="w-3 h-3" />
                      </span>
                    </motion.button>
                  ))}
                </div>
              )}

              {/* Transfers */}
              {searchResults.matchedTransfers.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 px-2 block">
                    Transfer Orders
                  </span>
                  {searchResults.matchedTransfers.map((t) => (
                    <motion.button
                      key={t.id}
                      whileHover={{ x: 2 }}
                      onClick={() => {
                        navigate({ to: '/transfers', search: { status: t.status } });
                        onClose();
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-emerald-50/60 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 shrink-0">
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-medium font-mono text-zinc-900 block truncate">
                            {t.transferNumber}
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            {t.status} · {t.carrier || 'Internal Fleet'}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1 shrink-0">
                        Transfers <ChevronRight className="w-3 h-3" />
                      </span>
                    </motion.button>
                  ))}
                </div>
              )}

              {searchResults.matchedProducts.length === 0 &&
                searchResults.matchedWarehouses.length === 0 &&
                searchResults.matchedTransfers.length === 0 && (
                  <div className="py-8 text-center text-xs text-zinc-500">
                    No matching SKUs, facilities, or transfer orders found.
                  </div>
                )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
