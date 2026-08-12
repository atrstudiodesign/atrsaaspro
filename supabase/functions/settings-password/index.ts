import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "PUT, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function digest(value: string, secret: string) {
  const bytes = new TextEncoder().encode(`${secret}:${value}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["PUT", "POST"].includes(req.method)) return json({ error: "Método não permitido" }, 405);

  const auth = req.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return json({ error: "Não autenticado" }, 401);

  try {
    const body = await req.json().catch(() => ({}));
    const currentPassword = String(body?.current_password || "");
    const newPassword = String(body?.new_password || "");
    if (!currentPassword || newPassword.length < 8) return json({ error: "Informe a senha atual e uma nova senha com pelo menos 8 caracteres." }, 400);
    if (currentPassword === newPassword) return json({ error: "A nova senha deve ser diferente da senha atual." }, 400);

    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

    const { data: userData, error: userError } = await admin.auth.getUser(token);
    if (userError || !userData.user?.email) return json({ error: "Sessão inválida ou expirada." }, 401);

    const identifier = await digest(`password-change:${userData.user.id}`, service || url);
    const { data: rateStatus, error: rateError } = await admin.rpc("login_rate_status", { p_identifier_hash: identifier });
    if (rateError) return json({ error: "Não foi possível validar a segurança da alteração de senha. Tente novamente em alguns instantes." }, 503);
    if (rateStatus?.allowed === false) {
      return json({ error: "Muitas tentativas de alteração de senha. Aguarde alguns minutos e tente novamente.", retry_after: Number(rateStatus?.retry_after || 1) }, 429);
    }

    const verifier = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: verifyError } = await verifier.auth.signInWithPassword({ email: userData.user.email, password: currentPassword });
    if (verifyError) {
      await admin.rpc("login_rate_record", { p_identifier_hash: identifier, p_success: false, p_max_attempts: 5, p_block_minutes: 15 });
      return json({ error: "Senha atual incorreta." }, 400);
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(userData.user.id, { password: newPassword });
    if (updateError) return json({ error: "Não foi possível alterar a senha." }, 400);

    await admin.rpc("login_rate_record", { p_identifier_hash: identifier, p_success: true, p_max_attempts: 5, p_block_minutes: 15 });
    return json({ ok: true });
  } catch (_) {
    return json({ error: "Não foi possível alterar a senha." }, 500);
  }
});