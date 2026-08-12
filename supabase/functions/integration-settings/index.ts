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

const admin = () =>
  createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const pathOf = (req: Request) => {
  const url = new URL(req.url);
  return url.searchParams.get("path") || url.pathname.replace(/^\/integration-settings/, "") || "/";
};

type Actor = {
  id: string;
  tenant_id: string;
  can_manage: boolean;
};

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

  const [{ data: tenantId, error: tenantError }, { data: profile }] = await Promise.all([
    client.rpc("current_tenant_id"),
    service.from("profiles").select("id").eq("id", userData.user.id).single(),
  ]);

  if (tenantError || !tenantId || !profile) return null;

  const { data: canManage } = await client.rpc("can_manage_tenant", {
    target_tenant: tenantId,
  });

  return {
    id: profile.id,
    tenant_id: tenantId,
    can_manage: canManage === true,
  };
}

function safeAsaas(row: any) {
  return {
    provider: "asaas",
    status: row?.status || "not_configured",
    environment: row?.config?.environment || "production",
    api_key_configured: Boolean(row?.secret_refs?.api_key),
    updated_at: row?.updated_at || null,
  };
}

function safeWhatsapp(row: any) {
  return {
    provider: "whatsapp",
    status: row?.status || "disconnected",
    phone_number_id: row?.phone_number_id || "",
    business_account_id: row?.business_account_id || "",
    display_phone: row?.display_phone || "",
    access_token_configured: Boolean(row?.token_secret_ref),
    verify_token_configured: Boolean(row?.webhook_verify_secret_ref),
    app_secret_configured: Boolean(row?.app_secret_ref),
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
      const [{ data: asaas, error: asaasError }, { data: whatsapp, error: whatsappError }] = await Promise.all([
        service.from("tenant_integrations").select("provider,status,config,secret_refs,updated_at").eq("tenant_id", current.tenant_id).eq("provider", "asaas").maybeSingle(),
        service.from("whatsapp_accounts").select("status,phone_number_id,business_account_id,display_phone,token_secret_ref,webhook_verify_secret_ref,app_secret_ref").eq("tenant_id", current.tenant_id).maybeSingle(),
      ]);

      if (asaasError) throw asaasError;
      if (whatsappError) throw whatsappError;

      return json({
        asaas: safeAsaas(asaas),
        whatsapp: safeWhatsapp(whatsapp),
      });
    }

    if (req.method === "PUT" && path === "/asaas") {
      const body = await req.json().catch(() => ({}));
      const environment = ["production", "sandbox"].includes(String(body?.environment))
        ? String(body.environment)
        : "production";
      const apiKey = String(body?.api_key || "").trim();

      const { data: existing, error: existingError } = await service
        .from("tenant_integrations")
        .select("id,secret_refs")
        .eq("tenant_id", current.tenant_id)
        .eq("provider", "asaas")
        .maybeSingle();
      if (existingError) throw existingError;

      const secretRefs = { ...(existing?.secret_refs || {}) } as Record<string, string>;
      if (apiKey) {
        const secretRef = `asaas_api_${current.tenant_id}`;
        const { error: secretError } = await service.rpc("store_integration_secret", {
          secret_name: secretRef,
          secret_value: apiKey,
        });
        if (secretError) throw secretError;
        secretRefs.api_key = secretRef;
      }

      const payload = {
        tenant_id: current.tenant_id,
        provider: "asaas",
        status: secretRefs.api_key ? "configured" : "not_configured",
        config: { environment },
        secret_refs: secretRefs,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await service
        .from("tenant_integrations")
        .upsert(payload, { onConflict: "tenant_id,provider" })
        .select("provider,status,config,secret_refs,updated_at")
        .single();
      if (error) throw error;

      await service.from("audit_logs").insert({
        tenant_id: current.tenant_id,
        actor_id: current.id,
        action: "integration.asaas.configure",
        entity_type: "integration",
        entity_id: "asaas",
        metadata: {
          environment,
          api_key_configured: Boolean(secretRefs.api_key),
        },
      });

      return json({ asaas: safeAsaas(data) });
    }

    return json({ error: "Rota não encontrada." }, 404);
  } catch (error) {
    console.error("integration-settings", error);
    return json({ error: (error as Error)?.message || "Não foi possível salvar a integração." }, 500);
  }
});
