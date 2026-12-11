import React, { useState, useMemo, useEffect } from 'react';
import { Outlet, useRouterState } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'motion/react';
import { useWms } from '../../context/WmsContext';
import { Sidebar } from '../components/Sidebar';
import { TopBreadcrumbBar } from '../components/TopBreadcrumbBar';
import { WarehouseSelector } from '../components/WarehouseSelector';
import { QuickFindModal } from '../components/QuickFindModal';

export const AppShell: React.FC = () => {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const pathname = useRouterState({
    select: (s) => s.location.pathname,
  });

  const { inventory, transfers, warehouses, resetToInitialData } = useWms();

  // Keyboard shortcut Cmd/Ctrl + K for Quick Find
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const totalAlertCount = useMemo(() => {
    const lowStockCount = inventory.filter(
      (item) => item.quantityOnHand - item.quantityReserved <= item.safetyStockLevel,
    ).length;
    const pendingTransfers = transfers.filter(
      (t) => t.status === 'PENDING' || (t.status === 'DISCREPANCY' && !t.isDiscrepancyResolved),
    ).length;
    return lowStockCount + pendingTransfers;
  }, [inventory, transfers]);

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-zinc-900 flex p-2 sm:p-3 gap-2 selection:bg-indigo-100 selection:text-indigo-900">
      <Sidebar
        onOpenSearch={() => setIsSearchOpen(true)}
        onResetDemo={resetToInitialData}
        alertCount={totalAlertCount}
        warehouseCount={warehouses.length}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 bg-white rounded-2xl border border-[#E6E5E1] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-col overflow-hidden">
        <TopBreadcrumbBar
          onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
          onOpenSearch={() => setIsSearchOpen(true)}
        />

        <div className="px-5 sm:px-6 py-2.5 border-b border-[#EFECE6] bg-gradient-to-r from-[#FAFAF9] via-white to-[#FAFAF9]">
          <WarehouseSelector />
        </div>

        <main className="flex-1 p-5 sm:p-6 overflow-x-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="border-t border-[#EFECE6] bg-[#FAFAF9] py-3 px-6 text-xs text-zinc-500 mt-auto">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap justify-center">
              <span className="font-semibold text-indigo-700">NexusWMS</span>
              <span aria-hidden="true">·</span>
              <span>Multi-Location & Warehouse Management System</span>
              <span aria-hidden="true">·</span>
              <span>Rust (Axum + SQLx) + PostgreSQL + Redis + TanStack</span>
            </div>

            <span className="font-mono text-[11px] text-zinc-400">
              Press ⌘K to Quick Find
            </span>
          </div>
        </footer>
      </div>

      <QuickFindModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </div>
  );
};
