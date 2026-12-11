use std::sync::Arc;
use tokio::sync::Semaphore;

use crate::{config::AppConfig, db::pool::DatabasePools, redis_lock::RedisLockService};

#[derive(Clone)]
pub struct AppState {
    pub pools: DatabasePools,
    pub redis: RedisLockService,
    pub config: AppConfig,
    /// Bounded semaphore preventing DB connection pool exhaustion under flash-sale bursts
    pub checkout_permits: Arc<Semaphore>,
}
