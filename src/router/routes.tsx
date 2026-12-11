import React from 'react';
import {
  createRootRoute,
  createRoute,
  redirect,
  Link,
} from '@tanstack/react-router';
import { AppShell } from '../shared/layout/AppShell';
import { AlertDashboard } from '../modules/alerts/AlertDashboard';
import { InventoryMatrix } from '../modules/inventory/InventoryMatrix';
import { TransferManager } from '../modules/transfers/TransferManager';
import { WarehouseFloorPlan } from '../modules/slotting/WarehouseFloorPlan';
import { AlertTriangle, ArrowLeft } from 'lucide-react';

const NotFoundView: React.FC = () => (
  <div className="py-16 text-center space-y-4 max-w-md mx-auto">
    <div className="w-10 h-10 rounded-xl bg-[#F7F6F3] border border-[#E6E5E1] flex items-center justify-center mx-auto">
      <AlertTriangle className="w-5 h-5 text-zinc-600" />
    </div>
    <div className="space-y-1">
      <h2 className="text-sm font-semibold text-zinc-900">Route Not Found</h2>
      <p className="text-xs text-zinc-500">
        The requested NexusWMS module route does not exist or has moved.
      </p>
    </div>
    <Link
      to="/alerts"
      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#18181B] hover:bg-zinc-800 rounded-lg transition-colors"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      <span>Back to Alerts Dashboard</span>
    </Link>
  </div>
);

export const rootRoute = createRootRoute({
  component: AppShell,
  notFoundComponent: NotFoundView,
});

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/alerts' });
  },
});

export interface AlertsSearch {
  facility?: string;
}

export const alertsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/alerts',
  validateSearch: (search: Record<string, unknown>): AlertsSearch => ({
    facility: typeof search.facility === 'string' ? search.facility : undefined,
  }),
  component: AlertDashboard,
});

export interface InventorySearch {
  q?: string;
  health?: 'ALL' | 'BELOW_SAFETY' | 'CRITICAL' | 'NORMAL';
}

export const inventoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/inventory',
  validateSearch: (search: Record<string, unknown>): InventorySearch => {
    const validHealth = ['ALL', 'BELOW_SAFETY', 'CRITICAL', 'NORMAL'] as const;
    const rawHealth = search.health;
    return {
      q: typeof search.q === 'string' ? search.q : undefined,
      health:
        typeof rawHealth === 'string' &&
        (validHealth as readonly string[]).includes(rawHealth)
          ? (rawHealth as InventorySearch['health'])
          : undefined,
    };
  },
  component: InventoryMatrix,
});

export interface TransfersSearch {
  view?: 'orders' | 'audit';
  status?: string;
  productId?: string;
  targetWarehouseId?: string;
  create?: boolean;
}

export const transfersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/transfers',
  validateSearch: (search: Record<string, unknown>): TransfersSearch => ({
    view: search.view === 'audit' ? 'audit' : search.view === 'orders' ? 'orders' : undefined,
    status: typeof search.status === 'string' ? search.status : undefined,
    productId: typeof search.productId === 'string' ? search.productId : undefined,
    targetWarehouseId:
      typeof search.targetWarehouseId === 'string' ? search.targetWarehouseId : undefined,
    create: search.create === true || search.create === 'true' ? true : undefined,
  }),
  component: TransferManager,
});

export interface SlottingSearch {
  warehouseId?: string;
  aisle?: string;
}

export const slottingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/slotting',
  validateSearch: (search: Record<string, unknown>): SlottingSearch => ({
    warehouseId: typeof search.warehouseId === 'string' ? search.warehouseId : undefined,
    aisle: typeof search.aisle === 'string' ? search.aisle : undefined,
  }),
  component: WarehouseFloorPlan,
});

export const routeTree = rootRoute.addChildren([
  indexRoute,
  alertsRoute,
  inventoryRoute,
  transfersRoute,
  slottingRoute,
]);
