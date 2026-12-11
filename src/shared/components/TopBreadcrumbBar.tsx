import React from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { motion } from 'motion/react';
import {
  Plus,
  Search,
  PanelLeft,
  ChevronRight,
  Bell,
  Layers,
  ArrowLeftRight,
  Grid3X3,
} from 'lucide-react';

interface TopBreadcrumbBarProps {
  onToggleMobileSidebar: () => void;
  onOpenSearch: () => void;
}

const ROUTE_META: Record<
  string,
  { title: string; icon: React.ReactNode; badgeClass: string }
> = {
  '/': {
    title: 'Alerts Dashboard',
    icon: <Bell className="w-3.5 h-3.5" />,
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  '/alerts': {
    title: 'Alerts Dashboard',
    icon: <Bell className="w-3.5 h-3.5" />,
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  '/inventory': {
    title: 'Stock Matrix',
    icon: <Layers className="w-3.5 h-3.5" />,
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  '/transfers': {
    title: 'Inter-Warehouse Transfers',
    icon: <ArrowLeftRight className="w-3.5 h-3.5" />,
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  '/slotting': {
    title: 'Bin & Rack Layout',
    icon: <Grid3X3 className="w-3.5 h-3.5" />,
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
};

export const TopBreadcrumbBar: React.FC<TopBreadcrumbBarProps> = ({
  onToggleMobileSidebar,
  onOpenSearch,
}) => {
  const pathname = useRouterState({
    select: (s) => s.location.pathname,
  });

  const meta = ROUTE_META[pathname] || {
    title: 'Route Not Found',
    icon: <PanelLeft className="w-3.5 h-3.5" />,
    badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  };

  return (
    <header className="flex items-center justify-between gap-4 px-5 sm:px-6 py-3 border-b border-[#EFECE6] bg-white/95 backdrop-blur-xs shrink-0">
      {/* Left: Sidebar Toggle + Breadcrumb Trail */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={onToggleMobileSidebar}
          aria-label="Toggle navigation menu"
          className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-md transition-colors lg:hidden"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="hidden lg:flex items-center text-zinc-400">
          <PanelLeft className="w-4 h-4" />
        </div>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs truncate">
          <Link
            to="/alerts"
            className="text-zinc-500 hover:text-indigo-600 whitespace-nowrap transition-colors font-medium"
          >
            NexusWMS
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <motion.span
            key={pathname}
            initial={{ opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2 }}
            className={`inline-flex items-center gap-1.5 font-semibold px-2 py-0.5 rounded-md border ${meta.badgeClass}`}
          >
            {meta.icon}
            <span className="truncate">{meta.title}</span>
          </motion.span>
        </nav>
      </div>

      {/* Right: Quick Find & New Transfer Link */}
      <div className="flex items-center gap-2 shrink-0">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          onClick={onOpenSearch}
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-[#E6E5E1] rounded-lg hover:bg-indigo-50/60 hover:border-indigo-200 hover:text-indigo-700 transition-colors whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5 text-indigo-500" />
          <span>Quick Find</span>
        </motion.button>

        <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}>
          <Link
            to="/transfers"
            search={{ create: true }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-lg transition-all whitespace-nowrap shadow-sm shadow-indigo-500/20"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Transfer</span>
          </Link>
        </motion.div>
      </div>
    </header>
  );
};
