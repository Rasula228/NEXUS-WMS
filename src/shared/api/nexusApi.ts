export interface NexusDbDiagnostics {
  connected: boolean;
  databaseName: string;
  engine: string;
  postgresVersion?: string;
  primaryBackendPid?: number;
  writePool: { size: number; idle: number };
  readPool: { size: number; idle: number };
  availableCheckoutPermits: number;
  latencyMs: number;
  note?: string;
}

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:4000';

export const nexusApi = {
  baseUrl: API_BASE,

  async probeDatabaseDiagnostics(): Promise<NexusDbDiagnostics> {
    const start = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1600);

    try {
      const res = await fetch(`${API_BASE}/api/v1/health/db`, {
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      return {
        connected: true,
        databaseName: data.databaseName || 'NexusWMS',
        engine: 'Rust Axum + SQLx PgPool + Redis',
        postgresVersion: data.postgresVersion,
        primaryBackendPid: data.primaryBackendPid,
        writePool: data.writePool || { size: 50, idle: 40 },
        readPool: data.readPool || { size: 50, idle: 45 },
        availableCheckoutPermits: data.availableCheckoutPermits ?? 128,
        latencyMs: Math.round((performance.now() - start) * 10) / 10,
      };
    } catch {
      clearTimeout(timer);
      return {
        connected: false,
        databaseName: 'NexusWMS',
        engine: 'Browser Sandbox (Run `cargo run` in /backend to attach live PostgreSQL)',
        writePool: { size: 50, idle: 48 },
        readPool: { size: 50, idle: 49 },
        availableCheckoutPermits: 128,
        latencyMs: Math.round((performance.now() - start) * 10) / 10,
        note: `Rust API not detected at ${API_BASE}; running local transactional simulation.`,
      };
    }
  },
};
