use std::env;

#[derive(Clone, Debug)]
pub struct AppConfig {
    pub port: u16,
    pub db_name: String,
    pub database_url: String,
    pub database_read_replica_url: String,
    pub db_max_connections: u32,
    pub db_min_connections: u32,
    pub db_acquire_timeout_ms: u64,
    pub db_statement_timeout_ms: u64,
    pub db_lock_timeout_ms: u64,
    pub max_concurrent_checkouts: usize,
    pub redis_url: String,
    pub payment_gateway_api_key: String,
    pub payment_gateway_merchant_id: String,
}

impl AppConfig {
    pub fn from_env() -> Self {
        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.parse::<u16>().ok())
            .unwrap_or(4000);

        let db_name = env::var("DB_NAME").unwrap_or_else(|_| "NexusWMS".to_string());

        let database_url = env::var("DATABASE_URL").unwrap_or_else(|_| {
            format!("postgres://postgres:postgrespassword@localhost:5432/{db_name}")
        });

        let database_read_replica_url = env::var("DATABASE_READ_REPLICA_URL")
            .unwrap_or_else(|_| database_url.clone());

        let db_max_connections = env::var("DB_MAX_CONNECTIONS")
            .ok()
            .and_then(|v| v.parse::<u32>().ok())
            .unwrap_or(50);

        let db_min_connections = env::var("DB_MIN_CONNECTIONS")
            .ok()
            .and_then(|v| v.parse::<u32>().ok())
            .unwrap_or(10);

        let db_acquire_timeout_ms = env::var("DB_ACQUIRE_TIMEOUT_MS")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
            .unwrap_or(3000);

        let db_statement_timeout_ms = env::var("DB_STATEMENT_TIMEOUT_MS")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
            .unwrap_or(5000);

        let db_lock_timeout_ms = env::var("DB_LOCK_TIMEOUT_MS")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
            .unwrap_or(2000);

        let max_concurrent_checkouts = env::var("MAX_CONCURRENT_CHECKOUTS")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(128);

        let redis_url = env::var("REDIS_URL")
            .unwrap_or_else(|_| "redis://127.0.0.1:6379".to_string());

        let payment_gateway_api_key = env::var("PAYMENT_GATEWAY_API_KEY")
            .unwrap_or_else(|_| "dummy_sk_test_51MzNexusWmsSecretToken987123".to_string());

        let payment_gateway_merchant_id = env::var("PAYMENT_GATEWAY_MERCHANT_ID")
            .unwrap_or_else(|_| "acct_nexus_retail_demo".to_string());

        Self {
            port,
            db_name,
            database_url,
            database_read_replica_url,
            db_max_connections,
            db_min_connections,
            db_acquire_timeout_ms,
            db_statement_timeout_ms,
            db_lock_timeout_ms,
            max_concurrent_checkouts,
            redis_url,
            payment_gateway_api_key,
            payment_gateway_merchant_id,
        }
    }
}
