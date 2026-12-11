mod config;
mod db;
mod error;
mod modules;
mod redis_lock;
mod state;

use std::{net::SocketAddr, sync::Arc, time::Duration};
use tokio::sync::Semaphore;
use tower::limit::ConcurrencyLimitLayer;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::{
    config::AppConfig,
    db::pool::init_nexus_wms_pools,
    modules::checkout::service::expire_stale_reservations,
    redis_lock::RedisLockService,
    state::AppState,
};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "nexus_wms_backend=info,tower_http=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let config = AppConfig::from_env();

    // Initialize Primary (Write) and Read-Replica SQLx PgPools for database `NexusWMS`
    let pools = init_nexus_wms_pools(&config).await?;
    sqlx::migrate!("./migrations").run(&pools.write_pool).await?;

    let redis = RedisLockService::connect(&config.redis_url).await?;
    let checkout_permits = Arc::new(Semaphore::new(config.max_concurrent_checkouts));

    // Background TTL sweeper task: reclaims expired checkout reservations every 15 seconds
    let sweeper_pool = pools.write_pool.clone();
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(15));
        loop {
            interval.tick().await;
            match expire_stale_reservations(&sweeper_pool).await {
                Ok(reclaimed) if reclaimed > 0 => {
                    tracing::info!(reclaimed, "Reclaimed expired reservation holds in NexusWMS");
                }
                Err(err) => {
                    tracing::warn!(?err, "Reservation TTL sweeper cycle failed");
                }
                _ => {}
            }
        }
    });

    let state = AppState {
        pools,
        redis,
        config: config.clone(),
        checkout_permits,
    };

    let app = modules::api_router()
        .with_state(state)
        .layer(ConcurrencyLimitLayer::new(512))
        .layer(TraceLayer::new_for_http())
        .layer(CorsLayer::permissive());

    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    tracing::info!(
        database = %config.db_name,
        "NexusWMS Rust API listening on http://{}",
        addr
    );

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
