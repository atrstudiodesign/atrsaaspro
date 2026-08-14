import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-client-info, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const APP_URL = (Deno.env.get("APP_URL") || "https://saas.atrstudio.com.br").replace(/\/+$/, "");
const RESET_REDIRECT = `${APP_URL}/redefinir-senha`;

async function digest(value: string, secret: string) {
  const bytes = new TextEncoder().encode(`${secret}:${value}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const email = String(body?.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) return json({ error: "Informe um e-mail válido." }, 400);

    const url = Deno.env.get("SUPABASE_URL") || "";
    const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const clientIp = forwarded || req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "unknown";
    const limiter = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
    const identifier = await digest(`password-reset:${email}:${clientIp}`, service || url);

    try {
      const { data: status } = await limiter.rpc("login_rate_status", { p_identifier_hash: identifier });
      if (status?.allowed === false) return json({ error: "Muitas solicitações. Aguarde alguns minutos e tente novamente.", retry_after: Number(status?.retry_after || 1) }, 429);
    } catch (rateError) {
      console.error("password reset rate check unavailable", rateError);
    }

    const supabase = createClient(url, anon, { auth: { autoRefreshToken: false, persistSession: false } });
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: RESET_REDIRECT });

    try {
      await limiter.rpc("login_rate_record", { p_identifier_hash: identifier, p_success: !error, p_max_attempts: 5, p_block_minutes: 15 });
    } catch (rateError) {
      console.error("password reset rate record unavailable", rateError);
    }

    // Resposta neutra evita enumeração de contas por e-mail.
    return json({ ok: true, message: "Se existir uma conta com esse e-mail, enviaremos as instruções de redefinição." });
  } catch (_) {
    return json({ ok: true, message: "Se existir uma conta com esse e-mail, enviaremos as instruções de redefinição." });
  }
});
