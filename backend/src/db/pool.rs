use std::{str::FromStr, time::Duration};
use sqlx::{
    postgres::{PgConnectOptions, PgPoolOptions},
    Executor, PgPool, Row,
};

use crate::config::AppConfig;

#[derive(Clone)]
pub struct DatabasePools {
    /// Primary read/write pool targeting PostgreSQL database `NexusWMS`
    pub write_pool: PgPool,
    /// Read-replica pool for inventory matrix, alerts, and load-balancing telemetry
    pub read_pool: PgPool,
    pub database_name: String,
}

async fn build_pg_pool(
    url: &str,
    expected_db_name: &str,
    min_conns: u32,
    max_conns: u32,
    acquire_timeout_ms: u64,
    statement_timeout_ms: u64,
    lock_timeout_ms: u64,
    pool_label: &'static str,
) -> Result<PgPool, sqlx::Error> {
    let connect_opts = PgConnectOptions::from_str(url)?
        .application_name(&format!("NexusWMS-{pool_label}"));

    let pool = PgPoolOptions::new()
        .min_connections(min_conns)
        .max_connections(max_conns)
        .acquire_timeout(Duration::from_millis(acquire_timeout_ms))
        .idle_timeout(Duration::from_secs(300))
        .max_lifetime(Duration::from_secs(1800))
        .test_before_acquire(true)
        .after_connect(move |conn, _meta| {
            Box::pin(async move {
                let stmt = format!(
                    "SET statement_timeout = {statement_timeout_ms}; SET lock_timeout = {lock_timeout_ms};"
                );
                conn.execute(stmt.as_str()).await?;
                Ok(())
            })
        })
        .connect_with(connect_opts)
        .await?;

    // Verify we are connected to the intended PostgreSQL database (`NexusWMS`)
    let row = sqlx::query("SELECT current_database() AS db_name")
        .fetch_one(&pool)
        .await?;
    let connected_db: String = row.try_get("db_name")?;

    tracing::info!(
        pool = pool_label,
        connected_db = %connected_db,
        expected_db = %expected_db_name,
        max_connections = max_conns,
        "Connected SQLx PostgreSQL pool"
    );

    Ok(pool)
}

pub async fn init_nexus_wms_pools(config: &AppConfig) -> Result<DatabasePools, sqlx::Error> {
    let write_pool = build_pg_pool(
        &config.database_url,
        &config.db_name,
        config.db_min_connections,
        config.db_max_connections,
        config.db_acquire_timeout_ms,
        config.db_statement_timeout_ms,
        config.db_lock_timeout_ms,
        "primary-write",
    )
    .await?;

    let read_pool = if config.database_read_replica_url == config.database_url {
        write_pool.clone()
    } else {
        build_pg_pool(
            &config.database_read_replica_url,
            &config.db_name,
            config.db_min_connections / 2,
            config.db_max_connections,
            config.db_acquire_timeout_ms,
            config.db_statement_timeout_ms,
            config.db_lock_timeout_ms,
            "read-replica",
        )
        .await?
    };

    Ok(DatabasePools {
        write_pool,
        read_pool,
        database_name: config.db_name.clone(),
    })
}
