import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useState } from "react";
import { Search, RefreshCw, ClipboardCopy, History, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { http, requestError } from "@/lib/api";

const card="rounded-2xl border border-border bg-card p-5";
const field="w-full min-w-0 rounded-xl border border-border bg-background px-4 py-3 text-foreground outline-none focus:border-lime-300";
const statusLabel={pass:"Conforme",fail:"Pendente",not_tested:"Não testado"};
const category=(id)=>({http:"Infraestrutura",https:"Segurança",title:"SEO",description:"SEO",canonical:"SEO",robots:"SEO",h1:"Conteúdo",viewport:"Mobile",robots_file:"SEO",sitemap:"SEO"})[id]||"Técnico";
function cleanUrl(raw){
 const url=new URL(/^https?:\/\//i.test(raw.trim())?raw.trim():"https://"+raw.trim());
 if(!["https:","http:"].includes(url.protocol)||url.username||url.password||url.port||url.search||url.hash||url.pathname!=="/"||!/^([a-z0-9-]+\.)+[a-z]{2,63}$/i.test(url.hostname))throw Error("Informe apenas um domínio público, sem caminho ou parâmetros.");
 return url.origin+"/";
}
function prompt(check,domain){
 return `Você é um desenvolvedor sênior responsável por corrigir um site sem alterar o conteúdo ou a identidade da marca.
Domínio: ${domain}
Pendência verificada por auditoria HTTP: ${check.label}
Evidência: ${check.detail}
Verifique a origem no código, corrija apenas o necessário e documente: arquivo alterado, teste automatizado, build, commit, deploy e nova medição real. Não invente métricas de performance, SEO ou resultados comerciais.`;
}
const copy=async(text)=>{try{await navigator.clipboard.writeText(text);toast.success("Texto copiado.");}catch{toast.error("Não foi possível copiar. Selecione o texto manualmente.");}};
export default function SiteDiagnostic(){
 const {user}=useAuth();
 const permitted=user?.is_super_admin===true&&String(user?.email||"").toLowerCase()==="tramposshop@gmail.com";
 const [domain,setDomain]=useState(""),[sites,setSites]=useState([]),[selected,setSelected]=useState(null),[loading,setLoading]=useState(false),[running,setRunning]=useState(false),[notice,setNotice]=useState("");
 const load=async()=>{setLoading(true);try{const {data}=await http.get("/growth/seo-sites");const rows=Array.isArray(data)?data:[];setSites(rows);setSelected(old=>old?rows.find(s=>s.id===old.id)||null:rows[0]||null);}catch(e){setNotice(requestError(e,"Não foi possível carregar auditorias."));}finally{setLoading(false);}};
 useEffect(()=>{if(permitted)load();},[permitted]);
 const analyze=async(e)=>{e.preventDefault();if(running)return;setNotice("");setRunning(true);try{
  const target=cleanUrl(domain);
  let current=sites.find(s=>{try{return cleanUrl(s.domain)===target;}catch{return false;}});
  if(!current){const {data}=await http.post("/growth/seo-sites",{name:new URL(target).hostname,domain:target,status:"active",target_keywords:[]});current=data;}
  if(current.status!=="active")throw Error("O domínio está pausado no módulo SEO.");
  const {data:result}=await http.post("/growth/seo-sites/"+encodeURIComponent(current.id)+"/audit",{}, {timeout:60000});
  setSelected(result);await load();
  if(result.technical_audit?.status==="complete")toast.success("Auditoria técnica real registrada.");
  else setNotice(result.technical_audit?.message||"A análise não pôde ser concluída.");
 }catch(e){setNotice(requestError(e,e.message||"Falha na consulta."));}finally{setRunning(false);}};
 const audit=selected?.technical_audit?.status==="complete"?selected.technical_audit:null;
 const checks=Array.isArray(audit?.checks)?audit.checks:[];
 const counts={failed:checks.filter(c=>c.status==="fail").length,passed:checks.filter(c=>c.status==="pass").length,unknown:checks.filter(c=>c.status==="not_tested").length};
 const issues=checks.filter(c=>c.status!=="pass").sort((a,b)=>(a.status==="fail"?0:1)-(b.status==="fail"?0:1));
 if(!permitted)return <p className="p-8 text-destructive">Acesso exclusivo ao Super Admin ATR Studio.</p>;
 return <div className="atr-site-diagnostic min-w-0 space-y-5" data-testid="site-diagnostic">
  <header className="atr-reference-heading mb-7"><p className="text-xs font-bold uppercase tracking-[.23em] text-primary">Super Admin · Inteligência de sites</p><h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Diagnóstico técnico de sites</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Auditoria HTTP com evidências verificadas. Não mede velocidade, Core Web Vitals, tráfego, conversões ou produtividade: esses indicadores exigem ferramentas próprias.</p></header>
  <ModuleOverview loading={loading} cards={[["Sites cadastrados",countRows(sites)],["Site selecionado",audit?"Concluída":selected?"Sem auditoria concluída":null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

  <form onSubmit={analyze} className="mb-7 flex flex-col gap-3 sm:flex-row"><label className="flex-1"><span className="sr-only">Domínio a auditar</span><input className={field} type="text" autoComplete="url" placeholder="https://exemplo.com.br" value={domain} required onChange={e=>setDomain(e.target.value)}/></label><button disabled={running} type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-lime-300 px-6 py-3 font-bold text-[#090c10] disabled:opacity-50"><Search size={18}/>{running?"Analisando…":"Analisar domínio"}</button><button disabled={loading||running} onClick={load} type="button" className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2"><RefreshCw size={16}/> Atualizar</button></form>
  {notice&&<p role="alert" className="mb-5 rounded-xl border border-amber-400/30 p-4 text-sm text-amber-700 dark:text-amber-300">{notice}</p>}
  <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
   <aside className={card}><h2 className="mb-3 flex items-center gap-2 font-bold"><History size={17}/> Histórico de sites</h2><p className="mb-4 text-xs text-muted-foreground">Último diagnóstico salvo por domínio. O histórico de versões ainda não está disponível.</p><div className="space-y-2">{sites.map(s=><button type="button" key={s.id} onClick={()=>{setSelected(s);setDomain(s.domain);}} className={`w-full rounded-xl border p-3 text-left text-sm transition ${selected?.id===s.id?"border-lime-300/70 bg-lime-300/10":"border-border hover:border-primary/35"}`}><strong className="block break-all">{s.name}</strong><span className="block truncate text-xs text-muted-foreground">{s.domain}</span><span className="mt-1 block text-[11px] text-muted-foreground">{s.technical_audit?.checked_at?new Date(s.technical_audit.checked_at).toLocaleString("pt-BR"):"Sem análise"}</span></button>)}{!sites.length&&<p className="text-xs text-muted-foreground">{loading?"Carregando…":"Nenhum domínio registrado."}</p>}</div></aside>
   <section className="min-w-0 space-y-5">
    <div className={card}><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-[.2em] text-primary">Diagnóstico verificável</p><h2 className="mt-1 break-all text-2xl font-bold">{selected?.name||"Selecione um domínio"}</h2><p className="mt-1 text-xs text-muted-foreground">{audit?.checked_at?"Conferido em "+new Date(audit.checked_at).toLocaleString("pt-BR"):"Aguardando análise"}</p></div>{selected?.domain&&<a href={selected.domain} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-2 text-xs">Abrir site <ExternalLink size={14}/></a>}</div>
     {audit?<div className="mt-6 grid gap-3 sm:grid-cols-4"><div className="flex flex-col items-center justify-center rounded-xl border border-lime-300/20 p-5 sm:col-span-1"><div className="flex h-28 w-28 items-center justify-center rounded-full border-[9px] border-lime-300/80 text-4xl font-light">{audit.score}</div><p className="mt-3 text-center text-sm">Score técnico /100</p></div><div className="grid gap-3 sm:col-span-3 sm:grid-cols-3">{[[counts.passed,"Conformes","text-primary"],[counts.failed,"Pendências","text-amber-700 dark:text-amber-300"],[counts.unknown,"Não medidos","text-muted-foreground"]].map(([n,l,color])=><div key={l} className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">{l}</p><p className={`mt-2 text-3xl font-light ${color}`}>{n}</p></div>)}</div></div>:<div className="mt-8 rounded-xl border border-dashed border-border p-7 text-center text-sm text-muted-foreground">Nenhuma pontuação atribuída sem uma consulta concluída.</div>}
     {audit&&<p className="mt-5 text-xs leading-6 text-muted-foreground">{audit.scope}</p>}</div>
    {audit&&<div className={card}><h3 className="mb-4 text-lg font-bold">Verificações detalhadas</h3><div className="grid gap-2 sm:grid-cols-2">{checks.map(c=><div key={c.id} className="rounded-xl border border-border p-3"><div className="flex justify-between gap-2"><strong className="text-sm">{c.label}</strong><span className={`text-xs ${c.status==="pass"?"text-primary":c.status==="fail"?"text-amber-700 dark:text-amber-300":"text-muted-foreground"}`}>{statusLabel[c.status]||"Desconhecido"}</span></div><p className="mt-1 text-xs text-muted-foreground">{category(c.id)}</p><p className="mt-2 break-words text-xs leading-5 text-foreground">{c.detail}</p></div>)}</div></div>}
    {audit&&<div className={card}><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-bold">Prioridades de correção ({issues.length})</h3><button type="button" onClick={()=>copy(issues.map(c=>prompt(c,selected.domain)).join("\n\n---\n\n"))} disabled={!issues.length} className="rounded-xl border border-border px-3 py-2 text-xs disabled:opacity-40">Copiar todos os prompts</button></div>{issues.map(c=><article key={c.id} className="mb-2 rounded-xl border border-border bg-background p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><span className={`text-[11px] font-bold uppercase ${c.status==="fail"?"text-amber-700 dark:text-amber-300":"text-muted-foreground"}`}>{c.status==="fail"?"Pendência verificada":"Não testado"} · {category(c.id)}</span><h4 className="mt-1 font-semibold">{c.label}</h4><p className="mt-1 max-w-3xl break-words text-sm text-muted-foreground">{c.detail}</p></div><button type="button" onClick={()=>copy(prompt(c,selected.domain))} className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-2 text-xs"><ClipboardCopy size={13}/> Copiar prompt</button></div></article>)}{!issues.length&&<p className="text-sm text-primary">Nenhuma pendência nas verificações executadas. Isso não significa ausência de problemas fora do escopo da auditoria.</p>}</div>}
    {selected&&!audit&&selected.technical_audit?.status==="error"&&<p className="rounded-xl border border-red-400/30 p-4 text-sm text-destructive">Última consulta: {selected.technical_audit.message}</p>}
   </section>
  </div>
 </div>;
}
