const repo = "atrstudiodesign/atrsaaspro";
const workflows = new Set(["ATR SAAS Quality","ATR SAAS Edge Quality"]);
const shaPattern = /^[a-f0-9]{40}$/i;

export function summarizeWorkflows(payload, sha) {
  if (!Array.isArray(payload?.workflow_runs)) return { state:"unknown", checks:[] };
  const newest = new Map();
  for (const run of payload.workflow_runs) {
    if (run?.head_sha !== sha || run.event !== "push" || !workflows.has(run.name) || newest.has(run.name)) continue;
    newest.set(run.name,run);
  }
  const checks=[...newest.values()].map(run=>({
    name:run.name,
    state:run.status!=="completed"?"pending":run.conclusion==="success"?"ok":"bad",
  }));
  return {state:checks.some(x=>x.state==="bad")?"bad":checks.some(x=>x.state==="pending")?"pending":newest.has("ATR SAAS Quality")?"ok":"unknown",checks};
}

export default async function handler(req,res) {
  res.setHeader("Cache-Control","public, max-age=15, s-maxage=60, stale-while-revalidate=60");
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).json({error:"Método não permitido."}); }
  const env=process.env;
  const sha=(env.VERCEL_GIT_COMMIT_SHA||"").toLowerCase();
  const matched=env.VERCEL_GIT_REPO_OWNER?.toLowerCase()==="atrstudiodesign"&&env.VERCEL_GIT_REPO_SLUG?.toLowerCase()==="atrsaaspro";
  const known=Boolean(shaPattern.test(sha)&&matched);
  const deployment={provider:env.VERCEL==="1"?"vercel":null,environment:env.VERCEL_ENV==="production"?"production":null,sha:known?sha:null};
  let git={state:"unknown",checks:[]};
  if(deployment.provider==="vercel"&&deployment.environment==="production"&&known){
    try{
      const response=await fetch(`https://api.github.com/repos/${repo}/actions/runs?event=push&head_sha=${sha}&per_page=20`,{headers:{Accept:"application/vnd.github+json","User-Agent":"ATR-SaaS-Release-Health"},signal:AbortSignal.timeout(4500)});
      if(response.ok)git=summarizeWorkflows(await response.json(),sha);
    }catch {}
  }
  return res.status(200).json({deployment,git});
}
