import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const auth = req.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return json({ error: "Link de redefinição inválido ou expirado." }, 401);

  try {
    const body = await req.json().catch(() => ({}));
    const password = String(body?.password || "");
    if (password.length < 8) return json({ error: "A nova senha deve ter pelo menos 8 caracteres." }, 400);
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return json({ error: "Use pelo menos uma letra e um número na nova senha." }, 400);

    const url = Deno.env.get("SUPABASE_URL") || "";
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return json({ error: "Link de redefinição inválido ou expirado." }, 401);

    const { error: updateError } = await admin.auth.admin.updateUserById(data.user.id, { password });
    if (updateError) return json({ error: "Não foi possível redefinir a senha." }, 400);

    return json({ ok: true });
  } catch (_) {
    return json({ error: "Não foi possível redefinir a senha." }, 500);
  }
});
