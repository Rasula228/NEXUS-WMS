use redis::{aio::ConnectionManager, AsyncCommands, Script};

use crate::error::AppError;

#[derive(Clone)]
pub struct RedisLockService {
    conn: ConnectionManager,
}

impl RedisLockService {
    pub async fn connect(redis_url: &str) -> Result<Self, AppError> {
        let client = redis::Client::open(redis_url)?;
        let conn = ConnectionManager::new(client).await?;
        Ok(Self { conn })
    }

    /// Acquires a distributed Redlock-style mutex with SET NX PX.
    pub async fn acquire_lock(
        &self,
        resource: &str,
        token: &str,
        ttl_ms: u64,
    ) -> Result<bool, AppError> {
        let mut conn = self.conn.clone();
        let lock_key = format!("lock:{resource}");

        let result: Option<String> = redis::cmd("SET")
            .arg(&lock_key)
            .arg(token)
            .arg("NX")
            .arg("PX")
            .arg(ttl_ms)
            .query_async(&mut conn)
            .await?;

        Ok(result.as_deref() == Some("OK"))
    }

    /// Atomically releases the distributed mutex only if the caller owns the token.
    pub async fn release_lock(&self, resource: &str, token: &str) -> Result<bool, AppError> {
        let mut conn = self.conn.clone();
        let lock_key = format!("lock:{resource}");

        let script = Script::new(
            r#"
            if redis.call("get", KEYS[1]) == ARGV[1] then
                return redis.call("del", KEYS[1])
            else
                return 0
            end
            "#,
        );

        let deleted: i32 = script.key(&lock_key).arg(token).invoke_async(&mut conn).await?;
        Ok(deleted == 1)
    }

    /// Sub-millisecond cached stock availability lookup.
    pub async fn get_cached_available(&self, warehouse_id: &str, product_id: &str) -> Result<Option<i32>, AppError> {
        let mut conn = self.conn.clone();
        let cache_key = format!("stock:{warehouse_id}:{product_id}");
        let val: Option<i32> = conn.get(&cache_key).await?;
        Ok(val)
    }

    /// Updates cached available stock with a 60s TTL.
    pub async fn set_cached_available(
        &self,
        warehouse_id: &str,
        product_id: &str,
        available: i32,
    ) -> Result<(), AppError> {
        let mut conn = self.conn.clone();
        let cache_key = format!("stock:{warehouse_id}:{product_id}");
        let _: () = conn.set_ex(&cache_key, available, 60).await?;
        Ok(())
    }
}
