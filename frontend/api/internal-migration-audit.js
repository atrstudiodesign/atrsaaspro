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
    const version = typeof req.query?.version === "string" ? req.query.version.trim() : "";
    if (version) {
      if (!/^\d{14}$/.test(version)) return res.status(400).json({ error: "invalid_version" });
      const { rows } = await pool.query(
        "select version, name, statements from supabase_migrations.schema_migrations where version = $1 limit 1",
        [version]
      );
      if (!rows.length) return res.status(404).json({ error: "migration_not_found" });
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json(rows[0]);
    }

    const includeStatements = req.query?.statements === "1";
    if (includeStatements) {
      const offset = Math.max(0, Number.parseInt(String(req.query?.offset || "0"), 10) || 0);
      const limit = Math.min(5, Math.max(1, Number.parseInt(String(req.query?.limit || "5"), 10) || 5));
      const { rows } = await pool.query(
        "select version, name, statements from supabase_migrations.schema_migrations order by version offset $1 limit $2",
        [offset, limit]
      );
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({ migrations: rows, offset, limit });
    }

    const { rows } = await pool.query(
      "select version, name from supabase_migrations.schema_migrations order by version"
    );
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ migrations: rows });
  } catch (error) {
    return res.status(500).json({ error: "migration_history_query_failed", code: error?.code || null, detail: String(error?.message || error) });
  }
};
