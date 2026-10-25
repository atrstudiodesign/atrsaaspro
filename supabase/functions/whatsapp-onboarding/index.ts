import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...cors, "Content-Type": "application/json" },
});
const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const admin = () => createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
const pathOf = (req: Request) => {
  const url = new URL(req.url);
  return url.searchParams.get("path") || url.pathname.replace(/^\/whatsapp-onboarding/, "") || "/";
};

type Actor = { id: string; tenant_id: string; can_manage: boolean };
type PlatformMeta = {
  config: Record<string, unknown>;
  secret_refs: Record<string, string>;
  status: string;
};

async function actor(req: Request): Promise<Actor | null> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
  if (!token) return null;
  const service = admin();
  const { data: authData, error: authError } = await service.auth.getUser(token);
  if (authError || !authData.user) return null;
  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: tenantId, error: tenantError } = await client.rpc("current_tenant_id");
  if (tenantError || !tenantId) return null;
  const { data: canManage } = await client.rpc("can_manage_tenant", { target_tenant: tenantId });
  return { id: authData.user.id, tenant_id: String(tenantId), can_manage: canManage === true };
}

async function readSecret(name: string) {
  if (!name) throw new Error("Referência de segredo ausente.");
  const { data, error } = await admin().rpc("read_integration_secret", { secret_name: name });
  if (error || !data) throw error || new Error("Segredo da integração não encontrado.");
  return String(data);
}

async function storeSecret(name: string, value: string) {
  const { error } = await admin().rpc("store_integration_secret", { secret_name: name, secret_value: value });
  if (error) throw error;
}

async function platformMeta(): Promise<PlatformMeta | null> {
  const { data, error } = await admin().from("platform_integrations")
    .select("status,config,secret_refs")
    .eq("provider", "meta_ads")
    .maybeSingle();
  if (error) throw error;
  return data as PlatformMeta | null;
}

const cleanId = (value: unknown) => String(value || "").replace(/[^0-9]/g, "");
const graphVersion = (value: unknown) => /^v\d+\.\d+$/.test(String(value || "")) ? String(value) : "v26.0";

async function graphRequest(url: string, accessToken: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error?.message || "A Meta recusou a solicitação.");
  return result;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "POST"].includes(req.method)) return json({ error: "Método não permitido." }, 405);
  try {
    const current = await actor(req);
    if (!current) return json({ error: "Sessão expirada." }, 401);
    if (!current.can_manage) return json({ error: "Somente administradores da empresa podem conectar o WhatsApp." }, 403);
    const platform = await platformMeta();
    const config = platform?.config || {};
    const refs = platform?.secret_refs || {};
    const version = graphVersion(config.graph_version);
    const enabled = Boolean(config.app_id && config.configuration_id && refs.app_secret && refs.verify_token);
    const path = pathOf(req);

    if (req.method === "GET" && (path === "/" || path === "/config")) {
      return json({
        enabled,
        app_id: enabled ? String(config.app_id) : "",
        configuration_id: enabled ? String(config.configuration_id) : "",
        graph_version: version,
        webhook_url: `${supabaseUrl}/functions/v1/whatsapp-api/webhook`,
      });
    }

    if (req.method === "POST" && path === "/complete") {
      if (!enabled) return json({ error: "O Embedded Signup ainda não foi configurado pelo Super Admin." }, 409);
      const body = await req.json().catch(() => ({}));
      const code = String(body?.code || "").trim();
      const wabaId = cleanId(body?.waba_id);
      const phoneNumberId = cleanId(body?.phone_number_id);
      const businessId = cleanId(body?.business_id);
      if (!code || !wabaId || !phoneNumberId) return json({ error: "A Meta não devolveu todos os dados da conexão. Reinicie o cadastro." }, 400);

      const appSecret = await readSecret(refs.app_secret);
      const exchangeUrl = new URL(`https://graph.facebook.com/${version}/oauth/access_token`);
      exchangeUrl.searchParams.set("client_id", String(config.app_id));
      exchangeUrl.searchParams.set("client_secret", appSecret);
      exchangeUrl.searchParams.set("code", code);
      const exchangeResponse = await fetch(exchangeUrl.toString(), { headers: { Accept: "application/json" } });
      const exchange = await exchangeResponse.json().catch(() => ({}));
      if (!exchangeResponse.ok || !exchange?.access_token) return json({ error: exchange?.error?.message || "Não foi possível concluir a autorização da Meta." }, 400);
      const accessToken = String(exchange.access_token);

      const phones = await graphRequest(
        `https://graph.facebook.com/${version}/${wabaId}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status,name_status`,
        accessToken,
      );
      const phone = (phones?.data || []).find((item: any) => String(item?.id) === phoneNumberId);
      if (!phone) return json({ error: "O número escolhido não pertence à conta WhatsApp Business autorizada." }, 400);

      await graphRequest(`https://graph.facebook.com/${version}/${wabaId}/subscribed_apps`, accessToken, { method: "POST", body: "{}" });

      const tokenRef = `wa_access_${current.tenant_id}_${phoneNumberId}`;
      await storeSecret(tokenRef, accessToken);
      const settings = {
        graph_version: version,
        onboarding_method: "embedded_signup_v4",
        meta_business_id: businessId || null,
        verified_name: phone?.verified_name || "",
        quality_rating: phone?.quality_rating || "",
        code_verification_status: phone?.code_verification_status || "",
        name_status: phone?.name_status || "",
        connected_at: new Date().toISOString(),
      };
      const payload = {
        tenant_id: current.tenant_id,
        provider: "meta_cloud",
        phone_number_id: phoneNumberId,
        business_account_id: wabaId,
        display_phone: phone?.display_phone_number || "",
        token_secret_ref: tokenRef,
        webhook_verify_secret_ref: refs.verify_token,
        app_secret_ref: refs.app_secret,
        status: "connected",
        settings,
      };
      const { data: account, error: accountError } = await admin().from("whatsapp_accounts")
        .upsert(payload, { onConflict: "tenant_id" })
        .select("id,tenant_id,phone_number_id,business_account_id,display_phone,status,settings,created_at")
        .single();
      if (accountError) throw accountError;
      await admin().from("audit_logs").insert({
        tenant_id: current.tenant_id,
        actor_id: current.id,
        action: "integration.whatsapp.embedded_signup.complete",
        entity_type: "whatsapp_account",
        entity_id: account.id,
        metadata: { phone_number_id: phoneNumberId, business_account_id: wabaId, onboarding_method: "embedded_signup_v4" },
      });
      return json({ ok: true, account });
    }

    return json({ error: "Rota não encontrada." }, 404);
  } catch (error) {
    console.error("whatsapp-onboarding", error);
    return json({ error: (error as Error)?.message || "Não foi possível concluir a integração." }, 500);
  }
});
