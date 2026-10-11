const { Pool } = require("pg");

function postgresConnectionString() {
  const raw = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || "";
  if (!raw) return "";
  const url = new URL(raw);
  ["sslmode", "sslcert", "sslkey", "sslrootcert", "uselibpqcompat"].forEach((key) => url.searchParams.delete(key));
  return url.toString();
}

const pool = new Pool({
  connectionString: postgresConnectionString(),
  ssl: { rejectUnauthorized: false },
  max: 1,
});

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method_not_allowed" });
  try {
    const { rows } = await pool.query(
      "select version, name from supabase_migrations.schema_migrations order by version"
    );
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ migrations: rows });
  } catch (error) {
    return res.status(500).json({ error: "migration_history_query_failed", code: error?.code || null, detail: String(error?.message || error) });
  }
};
