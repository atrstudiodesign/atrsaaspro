const { Client } = require("pg");
function cleanConnection(raw){const u=new URL(raw);["sslmode","sslcert","sslkey","sslrootcert","uselibpqcompat"].forEach(k=>u.searchParams.delete(k));return u.toString();}
module.exports=async function handler(req,res){
 if(req.method!=="GET")return res.status(405).json({error:"method_not_allowed"});
 if(process.env.VERCEL_ENV!=="production")return res.status(403).json({error:"production_only"});
 const token=String(req.headers["x-reconcile-token"]||"");
 if(!process.env.MIGRATION_RECONCILE_TOKEN||token!==process.env.MIGRATION_RECONCILE_TOKEN)return res.status(401).json({error:"unauthorized"});
 const raw=process.env.POSTGRES_URL_NON_POOLING||process.env.POSTGRES_URL;if(!raw)return res.status(500).json({error:"database_url_missing"});
 const c=new Client({connectionString:cleanConnection(raw),ssl:{rejectUnauthorized:false}});
 try{
  await c.connect();
  const withStatements=String(req.query?.statements||"")==="1";
  const version=String(req.query?.version||"").trim();
  if(version){
   if(!/^\d{14}$/.test(version))return res.status(400).json({error:"invalid_version"});
   const r=await c.query("select version,name,statements from supabase_migrations.schema_migrations where version=$1",[version]);
   return res.status(200).json(r.rows[0]||null);
  }
  const q=withStatements?"select version,name,statements from supabase_migrations.schema_migrations order by version":"select version,name from supabase_migrations.schema_migrations order by version";
  const r=await c.query(q);
  return res.status(200).json({migrations:r.rows});
 }catch(e){return res.status(500).json({error:"query_failed",code:e?.code||null,detail:String(e?.message||e)})}
 finally{await c.end().catch(()=>{})}
};