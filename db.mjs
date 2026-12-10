import pg from "pg";

const { Pool } = pg;
const connectionString = process.env.DATABASE_URL?.trim();

export const pool = connectionString
  ? new Pool({
      connectionString,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      max: 10
    })
  : null;

if (pool) {
  pool.on("error", error => {
    console.error("Error inesperado en una conexión inactiva de PostgreSQL:", error.message);
  });
}
