import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "POST"].includes(req.method)) return json({ error: "Método não permitido" }, 405);

  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Não autenticado" }, 401);

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      {
        global: { headers: { Authorization: auth } },
        auth: { persistSession: false, autoRefreshToken: false },
      }
    );

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return json({ error: "Sessão inválida ou expirada" }, 401);

    if (req.method === "GET" && new URL(req.url).searchParams.get("mode") === "realtime") {
      const { data: tenantId, error: scopeError } = await supabase.rpc("current_tenant_id");
      if (scopeError || !tenantId) return json({ error: "Empresa ativa não identificada." }, 403);
      // Only the project's anonymous/publishable key, never a service key.
      const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
      if (!publishableKey) return json({ error: "Atualização instantânea indisponível." }, 503);
      return json({ tenant_id: tenantId, publishable_key: publishableKey });
    }

    const { data, error } = await supabase.rpc("dashboard_summary");
    if (error) return json({ error: "Não foi possível carregar o Dashboard." }, 400);

    return json(data || {});
  } catch (_) {
    return json({ error: "Não foi possível carregar o Dashboard." }, 500);
  }
});
