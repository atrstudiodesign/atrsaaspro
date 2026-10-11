const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL,
  ssl: { rejectUnauthorized: false },
  max: 1,
});

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method_not_allowed" });
  const auth = req.headers.authorization || "";
  const queryToken = typeof req.query?.token === "string" ? req.query.token : "";
  const validToken = process.env.MIGRATION_AUDIT_TOKEN;
  if (!validToken || (auth !== `Bearer ${validToken}` && queryToken !== validToken)) {
    return res.status(401).json({ error: "unauthorized" });
  }
  try {
    const { rows } = await pool.query(
      "select version, name, statements from supabase_migrations.schema_migrations order by version"
    );
    return res.status(200).json({ migrations: rows });
  } catch (error) {
    return res.status(500).json({ error: "migration_history_query_failed", detail: String(error?.message || error) });
  }
};
