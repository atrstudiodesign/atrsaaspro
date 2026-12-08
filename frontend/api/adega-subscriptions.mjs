const SOURCE_RPC = "https://fwjsxknbdkxzkoxvuncp.supabase.co/rest/v1/rpc/atr_saas_adega_snapshot";
const OWNER_EMAIL = "tramposshop@gmail.com";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function makeHandler(env = process.env, fetcher = fetch) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return res.status(405).json({error:"Método não permitido."});
    }
    const bearer = String(req.headers.authorization || "");
    if (!/^Bearer [\w.-]{20,8192}$/.test(bearer)) return res.status(401).json({error:"Entre para continuar."});
    const base = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
    const anon = env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const service = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
    if (!base || !anon || !service) return res.status(503).json({error:"Consulta indisponível."});
    try {
      const userResponse = await fetcher(base+"/auth/v1/user", {headers:{apikey:anon,Authorization:bearer},signal:AbortSignal.timeout(4500),redirect:"error"});
      if (userResponse.status===401 || userResponse.status===403) return res.status(401).json({error:"Sessão inválida."});
      if (!userResponse.ok) throw new Error("auth_unavailable");
      const actor=await userResponse.json();
      if (String(actor?.email || "").trim().toLowerCase()!==OWNER_EMAIL || !actor?.email_confirmed_at || !uuid.test(actor?.id || "")) {
        return res.status(403).json({error:"Consulta restrita ao Super Admin autorizado."});
      }
      const profileResp = await fetcher(base+"/rest/v1/profiles?id=eq."+encodeURIComponent(actor.id)+"&select=role,is_super_admin", {
        headers:{apikey:service,Authorization:"Bearer "+service},signal:AbortSignal.timeout(4500),redirect:"error",
      });
      if (!profileResp.ok) throw new Error("profile_unavailable");
      const profile=(await profileResp.json())?.[0];
      if (profile?.is_super_admin!==true || !profile?.role || profile.role==="client") {
        return res.status(403).json({error:"Consulta restrita ao Super Admin autorizado."});
      }

      if (!env.ADEGA_COMERCIAL_READER_TOKEN || !env.ADEGA_PUBLIC_API_KEY) {
        return res.status(503).json({error:"A ponte de leitura do Adega ainda não está configurada."});
      }
      const source = await fetcher(SOURCE_RPC,{
        method:"POST",headers:{apikey:env.ADEGA_PUBLIC_API_KEY,"Content-Type":"application/json"},
        body:JSON.stringify({p_token:env.ADEGA_COMERCIAL_READER_TOKEN}),signal:AbortSignal.timeout(6500),redirect:"error",
      });
      if(!source.ok) throw new Error("source_unavailable");
      const payload=await source.json();
      if(payload?.source!=="ADEGA_PRO" || !Array.isArray(payload.subscriptions) || !Array.isArray(payload.sellers) || !payload.received) throw new Error("source_invalid");
      return res.status(200).json(payload);
    } catch {
      return res.status(502).json({error:"Não foi possível confirmar os dados do Adega. Tente atualizar."});
    }
  };
}
export default makeHandler();
