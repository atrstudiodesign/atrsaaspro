import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET") return json({ status: "method_not_allowed" }, 405);

  const started = performance.now();
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const { error } = await supabase.from("tenants").select("id").limit(1);
    if (error) throw error;

    return json({
      status: "ok",
      service: "atr-saas-api",
      database: "ok",
      latency_ms: Math.max(0, Math.round(performance.now() - started)),
      checked_at: new Date().toISOString(),
    });
  } catch (_) {
    return json({
      status: "degraded",
      service: "atr-saas-api",
      database: "unavailable",
      latency_ms: Math.max(0, Math.round(performance.now() - started)),
      checked_at: new Date().toISOString(),
    }, 503);
  }
});
