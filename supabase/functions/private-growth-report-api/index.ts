import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { ownerEmail, reportOwnerAllowed } from "./policy.mjs";

const headers = {
  "Access-Control-Allow-Origin":"https://saas.atrstudio.com.br",
  "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods":"GET, OPTIONS",
  "Content-Type":"application/json; charset=utf-8",
  "Cache-Control":"private, no-store",
  "Vary":"Authorization, Origin",
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body),{status,headers});
Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response(null,{status:204,headers});
  if (request.method !== "GET") return reply(405,{error:"Método não permitido."});
  const token = request.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return reply(401,{error:"Sessão necessária."});
  try {
    const admin=createClient(Deno.env.get("SUPABASE_URL") || "",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",{
      auth:{persistSession:false,autoRefreshToken:false},
    });
    const {data:auth,error:authError}=await admin.auth.getUser(token);
    if (authError || !auth.user) return reply(401,{error:"Sessão inválida."});
    if (String(auth.user.email || "").trim().toLowerCase() !== ownerEmail)
      return reply(403,{error:"Acesso restrito."});
    const {data:profile,error:profileError}=await admin.from("profiles")
      .select("id,email,is_super_admin,tenant_id,active_tenant_id").eq("id",auth.user.id).maybeSingle();
    if (profileError) return reply(503,{error:"Não foi possível validar o acesso."});
    if (!reportOwnerAllowed(auth.user,profile)) return reply(403,{error:"Acesso restrito."});
    const {data,error}=await admin.from("private_growth_reports")
      .select("research_day,markdown,comparison").eq("owner_id",auth.user.id).eq("report_key","atr-growth").maybeSingle();
    if (error) return reply(503,{error:"Relatório indisponível."});
    return data ? reply(200,data) : reply(404,{error:"Relatório não encontrado."});
  } catch {
    return reply(503,{error:"Relatório indisponível."});
  }
});
