import React from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'motion/react';
import {
  Layers,
  ArrowLeftRight,
  Grid3X3,
  Plus,
  Bell,
  Search,
  RotateCcw,
  Warehouse,
  Sparkles,
} from 'lucide-react';

export type AppRoutePath =
  | '/alerts'
  | '/inventory'
  | '/transfers'
  | '/slotting';

interface SidebarProps {
  onOpenSearch: () => void;
  onResetDemo: () => void;
  alertCount: number;
  warehouseCount: number;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  onOpenSearch,
  onResetDemo,
  alertCount,
  warehouseCount,
  isOpenMobile,
  onCloseMobile,
}) => {
  const pathname = useRouterState({
    select: (s) => s.location.pathname,
  });

  const navItems: Array<{
    to: AppRoutePath;
    label: string;
    icon: React.ReactNode;
    accentColor: string;
    activeBg: string;
    badge?: number;
  }> = [
    {
      to: '/alerts',
      label: 'Alerts Dashboard',
      icon: <Bell className="w-4 h-4" />,
      accentColor: 'text-amber-600',
      activeBg: 'bg-amber-50/90 border-amber-200/80',
      badge: alertCount,
    },
    {
      to: '/inventory',
      label: 'Stock Matrix',
      icon: <Layers className="w-4 h-4" />,
      accentColor: 'text-indigo-600',
      activeBg: 'bg-indigo-50/90 border-indigo-200/80',
    },
    {
      to: '/transfers',
      label: 'Inter-Warehouse Transfers',
      icon: <ArrowLeftRight className="w-4 h-4" />,
      accentColor: 'text-emerald-600',
      activeBg: 'bg-emerald-50/90 border-emerald-200/80',
    },
    {
      to: '/slotting',
      label: 'Bin & Rack Layout',
      icon: <Grid3X3 className="w-4 h-4" />,
      accentColor: 'text-violet-600',
      activeBg: 'bg-violet-50/90 border-violet-200/80',
    },
  ];

  return (
    <>
      {/* Mobile backdrop */}
      <AnimatePresence>
        {isOpenMobile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onCloseMobile}
            className="fixed inset-0 bg-zinc-900/30 backdrop-blur-[2px] z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-[252px] shrink-0 bg-[#F7F6F3] flex flex-col justify-between p-3.5 transition-transform duration-200 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="space-y-4">
          {/* Brand Header */}
          <Link
            to="/alerts"
            onClick={onCloseMobile}
            className="flex items-center justify-between px-2 py-1.5 rounded-xl hover:bg-white/70 transition-all group"
          >
            <div className="flex items-center gap-2.5">
              <motion.div
                whileHover={{ rotate: 6, scale: 1.06 }}
                whileTap={{ scale: 0.95 }}
                className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/25"
              >
                <Warehouse className="w-3.5 h-3.5" />
              </motion.div>
              <span className="font-bold tracking-tight text-sm text-zinc-900 whitespace-nowrap">
                NexusWMS
              </span>
            </div>
            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70">
              v1.0
            </span>
          </Link>

          {/* Search & Quick Action */}
          <div className="space-y-1">
            <motion.button
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                onOpenSearch();
                onCloseMobile();
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 text-xs text-zinc-700 hover:text-zinc-900 hover:bg-white/80 rounded-xl transition-colors border border-transparent hover:border-[#E6E5E1]"
            >
              <span className="flex items-center gap-2.5">
                <Search className="w-3.5 h-3.5 text-indigo-500" />
                <span className="font-medium">Search</span>
              </span>
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#E6E5E1] text-zinc-500 shadow-[0_1px_1px_rgba(0,0,0,0.02)]">
                ⌘K
              </kbd>
            </motion.button>

            <motion.div whileHover={{ x: 2 }} whileTap={{ scale: 0.98 }}>
              <Link
                to="/transfers"
                search={{ create: true }}
                onClick={onCloseMobile}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-zinc-700 hover:text-zinc-900 hover:bg-white/80 rounded-xl transition-colors border border-transparent hover:border-[#E6E5E1]"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-600" />
                <span className="font-medium">Quick Transfer</span>
              </Link>
            </motion.div>
          </div>

          <div className="border-t border-[#E6E5E1]/80" />

          {/* Main Navigation via TanStack Router Links */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive =
                pathname === item.to ||
                (item.to === '/alerts' && pathname === '/');

              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onCloseMobile}
                  className="relative block rounded-xl"
                >
                  {isActive && (
                    <motion.div
                      layoutId="sidebar-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 bg-white border border-[#E6E5E1] rounded-xl shadow-[0_2px_6px_rgba(0,0,0,0.04)]"
                    />
                  )}
                  <motion.div
                    whileHover={{ x: isActive ? 0 : 3 }}
                    whileTap={{ scale: 0.985 }}
                    className={`relative z-10 w-full flex items-center justify-between px-2.5 py-2.5 text-[13px] rounded-xl transition-colors whitespace-nowrap ${
                      isActive
                        ? 'text-zinc-900 font-semibold'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span
                        className={`p-1 rounded-lg transition-colors ${
                          isActive
                            ? `${item.activeBg} ${item.accentColor} border`
                            : 'text-zinc-500'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>

                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <motion.span
                        key={item.badge}
                        initial={{ scale: 0.85 }}
                        animate={{ scale: 1 }}
                        className="font-mono text-[11px] tabular-nums text-rose-700 font-semibold px-1.5 py-0.5 rounded-md bg-rose-50 border border-rose-200/80"
                      >
                        {item.badge}
                      </motion.span>
                    )}
                  </motion.div>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Workspace Status & Reset */}
        <div className="space-y-2.5 pt-4">
          <div className="bg-white border border-[#E6E5E1] rounded-xl px-3 py-2.5 flex items-center justify-between text-xs shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
            <span className="text-zinc-700 font-medium truncate">
              {warehouseCount} Active Facilities
            </span>
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
          </div>

          <div className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-indigo-950 text-white rounded-xl p-3.5 space-y-2.5 shadow-md">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-100 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>NexusWMS</span>
              </span>
              <span className="text-[10px] font-mono text-indigo-300 bg-white/10 px-1.5 py-0.5 rounded">
                Live Sync
              </span>
            </div>
            <p className="text-[11px] text-zinc-300 leading-relaxed">
              Interactive state persists locally. Reset anytime to restore baseline stock & transfers.
            </p>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={onResetDemo}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 bg-white text-zinc-900 hover:bg-indigo-50 rounded-lg text-xs font-semibold transition-colors shadow-xs"
            >
              <RotateCcw className="w-3.5 h-3.5 text-indigo-600" />
              <span>Reset Demo State</span>
            </motion.button>
          </div>
        </div>
      </aside>
    </>
  );
};
