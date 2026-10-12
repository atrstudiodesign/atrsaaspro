import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function digest(value: string, secret: string) {
  const bytes = new TextEncoder().encode(`${secret}:${value}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function recordDenied(client:any, payload:{tenant_id?:string|null,email:string,email_hash:string,ip_hash:string,reason:string,user_agent:string}) {
  try { await client.from("login_denied_events").insert(payload); } catch (error) { console.error("auth-login denied log unavailable", error); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  try {
    const { email, password } = await req.json();
    if (!email || !password) return json({ error: "Informe e-mail e senha." }, 400);

    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const normalizedEmail = String(email).trim().toLowerCase();
    const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const clientIp = forwarded || req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "unknown";

    const emailHash = await digest(`email:${normalizedEmail}`, serviceKey || url);
    const ipHash = await digest(`ip:${clientIp}`, serviceKey || url);
    const limiter = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const userAgent = String(req.headers.get("user-agent") || "").slice(0, 500);
    const { data: candidateProfile } = await limiter.from("profiles").select("id,tenant_id,active_tenant_id,is_super_admin,email").eq("email", normalizedEmail).maybeSingle();
    const candidateTenant = String(candidateProfile?.active_tenant_id || candidateProfile?.tenant_id || "") || null;

    if (candidateTenant && !candidateProfile?.is_super_admin) {
      const { data: allowlistRows, error: allowlistError } = await limiter.from("authorized_emails").select("email,status").eq("tenant_id", candidateTenant);
      if (allowlistError) console.error("auth-login allowlist unavailable", allowlistError);
      if (!allowlistError && Array.isArray(allowlistRows) && allowlistRows.length > 0) {
        const allowed = allowlistRows.some((row:any) => String(row.email || "").toLowerCase() === normalizedEmail && row.status === "active");
        if (!allowed) {
          await recordDenied(limiter, { tenant_id: candidateTenant, email: normalizedEmail, email_hash: emailHash, ip_hash: ipHash, reason: "email_not_authorized", user_agent: userAgent });
          return json({ error: "Este e-mail não está autorizado para acessar esta empresa." }, 403);
        }
      }
    }

    try {
      const [{ data: emailStatus, error: emailRateError }, { data: ipStatus, error: ipRateError }] = await Promise.all([
        limiter.rpc("login_rate_status", { p_identifier_hash: emailHash }),
        limiter.rpc("login_rate_status", { p_identifier_hash: ipHash }),
      ]);
      if (emailRateError || ipRateError) throw emailRateError || ipRateError;
      if (emailStatus?.allowed === false || ipStatus?.allowed === false) {
        const retryAfter = Math.max(Number(emailStatus?.retry_after || 0), Number(ipStatus?.retry_after || 0), 1);
        await recordDenied(limiter, { tenant_id: candidateTenant, email: normalizedEmail, email_hash: emailHash, ip_hash: ipHash, reason: "rate_limited", user_agent: userAgent });
        return json({ error: "Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.", retry_after: retryAfter }, 429);
      }
    } catch (rateError) {
      console.error("auth-login rate check unavailable", rateError);
    }

    const supabase = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password: String(password) });

    if (error || !data.session) {
      try {
        await Promise.all([
          limiter.rpc("login_rate_record", { p_identifier_hash: emailHash, p_success: false, p_max_attempts: 10, p_block_minutes: 15 }),
          limiter.rpc("login_rate_record", { p_identifier_hash: ipHash, p_success: false, p_max_attempts: 30, p_block_minutes: 15 }),
        ]);
      } catch (rateError) {
        console.error("auth-login rate record unavailable", rateError);
      }
      await recordDenied(limiter, { tenant_id: candidateTenant, email: normalizedEmail, email_hash: emailHash, ip_hash: ipHash, reason: "invalid_credentials", user_agent: userAgent });
      return json({ error: "E-mail ou senha inválidos." }, 401);
    }

    try {
      await Promise.all([
        limiter.rpc("login_rate_record", { p_identifier_hash: emailHash, p_success: true, p_max_attempts: 10, p_block_minutes: 15 }),
        limiter.rpc("login_rate_record", { p_identifier_hash: ipHash, p_success: true, p_max_attempts: 30, p_block_minutes: 15 }),
      ]);
    } catch (rateError) {
      console.error("auth-login rate reset unavailable", rateError);
    }

    return json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
      user: { id: data.user.id, email: data.user.email },
    });
  } catch (_) {
    return json({ error: "Não foi possível validar seu acesso." }, 500);
  }
});
