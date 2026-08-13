import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const admin = () => createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
const pathOf = (req: Request) => {
  const url = new URL(req.url);
  return url.searchParams.get("path") || url.pathname.replace(/^\/integration-settings/, "") || "/";
};

type Actor = { id: string; tenant_id: string; can_manage: boolean };

async function actor(req: Request): Promise<Actor | null> {
  const auth = req.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  const service = admin();
  const { data: userData, error: userError } = await service.auth.getUser(token);
  if (userError || !userData.user) return null;
  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: tenantId, error: tenantError } = await client.rpc("current_tenant_id");
  if (tenantError || !tenantId) return null;
  const { data: canManage } = await client.rpc("can_manage_tenant", { target_tenant: tenantId });
  return { id: userData.user.id, tenant_id: String(tenantId), can_manage: canManage === true };
}

async function storeSecret(name: string, value: string) {
  const { error } = await admin().rpc("store_integration_secret", { secret_name: name, secret_value: value });
  if (error) throw error;
}

function safeAsaas(row: any) {
  return {
    provider: "asaas",
    status: row?.status || "not_configured",
    environment: row?.config?.environment || "sandbox",
    base_url: row?.config?.base_url || "https://api-sandbox.asaas.com/v3",
    api_key_configured: Boolean(row?.secret_refs?.api_key),
    webhook_token_configured: Boolean(row?.secret_refs?.webhook_token),
    updated_at: row?.updated_at || null,
  };
}

function safeWhatsapp(row: any) {
  return {
    provider: "whatsapp",
    status: row?.status || "not_configured",
    phone_number_id: row?.config?.phone_number_id || "",
    business_account_id: row?.config?.business_account_id || "",
    display_phone: row?.config?.display_phone || "",
    graph_version: row?.config?.graph_version || "v23.0",
    access_token_configured: Boolean(row?.secret_refs?.access_token),
    verify_token_configured: Boolean(row?.secret_refs?.verify_token),
    app_secret_configured: Boolean(row?.secret_refs?.app_secret),
    updated_at: row?.updated_at || null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "PUT"].includes(req.method)) return json({ error: "Método não permitido." }, 405);

  try {
    const current = await actor(req);
    if (!current) return json({ error: "Sessão expirada." }, 401);
    if (!current.can_manage) return json({ error: "Somente administradores da empresa podem alterar integrações." }, 403);

    const service = admin();
    const path = pathOf(req);

    if (req.method === "GET" && (path === "/" || path === "")) {
      const { data, error } = await service
        .from("tenant_integrations")
        .select("provider,status,config,secret_refs,updated_at")
        .eq("tenant_id", current.tenant_id)
        .in("provider", ["asaas", "whatsapp"]);
      if (error) throw error;
      const rows = Object.fromEntries((data || []).map((row: any) => [row.provider, row]));
      return json({ asaas: safeAsaas(rows.asaas), whatsapp: safeWhatsapp(rows.whatsapp) });
    }

    if (req.method === "PUT" && path === "/asaas") {
      const body = await req.json().catch(() => ({}));
      const environment = body?.environment === "production" ? "production" : "sandbox";
      const baseUrl = environment === "production" ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3";
      const { data: existing, error: existingError } = await service.from("tenant_integrations").select("secret_refs").eq("tenant_id", current.tenant_id).eq("provider", "asaas").maybeSingle();
      if (existingError) throw existingError;
      const refs = { ...(existing?.secret_refs || {}) } as Record<string, string>;
      if (String(body?.api_key || "").trim()) {
        const ref = `asaas_api_${current.tenant_id}`;
        await storeSecret(ref, String(body.api_key).trim());
        refs.api_key = ref;
      }
      if (String(body?.webhook_token || "").trim()) {
        const ref = `asaas_webhook_${current.tenant_id}`;
        await storeSecret(ref, String(body.webhook_token).trim());
        refs.webhook_token = ref;
      }
      const status = refs.api_key ? "configured" : "not_configured";
      const { data, error } = await service.from("tenant_integrations").upsert({ tenant_id: current.tenant_id, provider: "asaas", status, config: { environment, base_url: baseUrl }, secret_refs: refs, updated_at: new Date().toISOString() }, { onConflict: "tenant_id,provider" }).select("provider,status,config,secret_refs,updated_at").single();
      if (error) throw error;
      await service.from("audit_logs").insert({ tenant_id: current.tenant_id, actor_id: current.id, action: "integration.asaas.configure", entity_type: "integration", entity_id: "asaas", metadata: { environment, api_key_configured: Boolean(refs.api_key), webhook_token_configured: Boolean(refs.webhook_token) } });
      return json({ asaas: safeAsaas(data) });
    }

    if (req.method === "PUT" && path === "/whatsapp") {
      const body = await req.json().catch(() => ({}));
      const { data: existing, error: existingError } = await service.from("tenant_integrations").select("config,secret_refs").eq("tenant_id", current.tenant_id).eq("provider", "whatsapp").maybeSingle();
      if (existingError) throw existingError;
      const refs = { ...(existing?.secret_refs || {}) } as Record<string, string>;
      const config = {
        phone_number_id: String(body?.phone_number_id ?? existing?.config?.phone_number_id ?? "").trim(),
        business_account_id: String(body?.business_account_id ?? existing?.config?.business_account_id ?? "").trim(),
        display_phone: String(body?.display_phone ?? existing?.config?.display_phone ?? "").trim(),
        graph_version: String(body?.graph_version ?? existing?.config?.graph_version ?? "v23.0").trim() || "v23.0",
      };
      for (const [key, value] of [["access_token", body?.access_token], ["verify_token", body?.verify_token], ["app_secret", body?.app_secret]] as const) {
        if (String(value || "").trim()) {
          const ref = `wa_${key}_${current.tenant_id}`;
          await storeSecret(ref, String(value).trim());
          refs[key] = ref;
        }
      }
      const configured = Boolean(config.phone_number_id && refs.access_token && refs.verify_token && refs.app_secret);
      const status = configured ? "configured" : "not_configured";
      const { data, error } = await service.from("tenant_integrations").upsert({ tenant_id: current.tenant_id, provider: "whatsapp", status, config, secret_refs: refs, updated_at: new Date().toISOString() }, { onConflict: "tenant_id,provider" }).select("provider,status,config,secret_refs,updated_at").single();
      if (error) throw error;
      await service.from("audit_logs").insert({ tenant_id: current.tenant_id, actor_id: current.id, action: "integration.whatsapp.configure", entity_type: "integration", entity_id: "whatsapp", metadata: { phone_number_id: config.phone_number_id, business_account_id: config.business_account_id, display_phone: config.display_phone, graph_version: config.graph_version, access_token_configured: Boolean(refs.access_token), verify_token_configured: Boolean(refs.verify_token), app_secret_configured: Boolean(refs.app_secret) } });
      return json({ whatsapp: safeWhatsapp(data) });
    }

    return json({ error: "Rota não encontrada." }, 404);
  } catch (error) {
    console.error("integration-settings", error);
    return json({ error: (error as Error)?.message || "Não foi possível salvar a integração." }, 500);
  }
});
