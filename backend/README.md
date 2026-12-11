# NexusWMS Backend (Rust + Axum + SQLx + PostgreSQL `NexusWMS` + Redis)

Multi-Location Warehouse Management System Backend engineered in **Rust** with high-concurrency SQLx PostgreSQL connection pooling, read/write pool splitting, Redis distributed locking, and multi-warehouse load distribution.

---

## 1. PostgreSQL Database (`NexusWMS`) & Pool Architecture

- **Database Name**: `NexusWMS`
- **Primary Write Pool (`write_pool`)**: Handles all ACID transactions (`reserve_stock_safe`, `allocate_load_distributed`, `dispatch_transfer`, `receive_transfer`) with `SELECT ... FOR UPDATE`, `statement_timeout = 5000ms`, and `lock_timeout = 2000ms`.
- **Read-Replica Pool (`read_pool`)**: Distributes read-heavy traffic (`GET /api/v1/inventory`, `GET /api/v1/inventory/alerts`, `GET /api/v1/transfers`, `GET /api/v1/routing/load-distribution`) away from the primary write pool.
- **Load Distribution Module (`src/modules/routing/`)**: Prevents hot-row lock contention on single hubs using `LEAST_LOADED`, `PROXIMITY_FIRST`, and deadlock-free `SPLIT_FULFILLMENT` (sorting warehouse UUIDs ascending before locking).
- **Concurrency Backpressure & TTL Sweeper**: Bounded `tokio::sync::Semaphore` + `tower::limit::ConcurrencyLimitLayer` + background 15s Tokio task reclaiming expired 5-minute checkout holds.

---

## 2. Step-by-Step Setup & Run Guide

### Step 1: Start PostgreSQL (`NexusWMS`) and Redis
```bash
cd backend
docker-compose up -d
```
Launches PostgreSQL 16 with database **`NexusWMS`** on `localhost:5432`, Redis 7 on `localhost:6379`, and Adminer on `http://localhost:8080`.

### Step 2: Configure Environment
```bash
cp .env.example .env
# DATABASE_URL=postgres://postgres:postgrespassword@localhost:5432/NexusWMS
```

### Step 3: Run Migrations & Start Rust Backend
```bash
cargo run --release
```

Verify SQLx PostgreSQL connection & pool telemetry:
- `GET http://localhost:4000/health`
- `GET http://localhost:4000/api/v1/health/db`
- `GET http://localhost:4000/api/v1/routing/load-distribution`
