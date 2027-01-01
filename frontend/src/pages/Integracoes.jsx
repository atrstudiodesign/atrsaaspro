import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useState } from "react";
import { PlugZap, ArrowRight, CheckCircle2, RefreshCw, ShieldCheck, CreditCard, MessageCircle, Chrome, Megaphone } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { PageHeader, Field, inputCls } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import { Link } from "react-router-dom";
import { integrationWorkspaceKey, providerState } from "@/features/integration-directory/model.mjs";

const stateColors = {
  ok: "bg-primary/10 text-primary",
  pending: "bg-amber-500/10 text-amber-500",
  error: "bg-destructive/10 text-destructive",
  neutral: "bg-muted text-muted-foreground",
};

function StateCard({ title, state, detail, scope, icon: Icon, to, href, action, onAction }) {
 const [label, tone] = state;
 const actionClass = "inline-flex w-fit max-w-full items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
 const actionBody = <>{action}<ArrowRight size={13} aria-hidden="true"/></>;
 return <article className="flex min-w-0 flex-col rounded-xl border border-border bg-card p-4">
  <div className="flex flex-wrap items-start justify-between gap-2">
   <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${stateColors[tone]}`}><Icon size={17} aria-hidden="true"/></span>
   <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${stateColors[tone]}`}>{label}</span>
  </div>
  <div className="mt-3 flex-1">
   <p className="text-xs text-muted-foreground">{scope}</p>
   <h3 className="mt-0.5 font-display text-sm font-semibold">{title}</h3>
   <p className="mb-3 mt-1 break-words text-xs leading-5 text-muted-foreground">{detail}</p>
  </div>
  {to&&<Link className={actionClass} to={to}>{actionBody}</Link>}
  {href&&<a className={actionClass} href={href} onClick={onAction?e=>{e.preventDefault();onAction();}:undefined}>{actionBody}</a>}
 </article>;
}

export default function Integracoes(){
 const {user}=useAuth();
 return <IntegrationWorkspace key={integrationWorkspaceKey(user)} user={user}/>;
}

function IntegrationWorkspace({user}){
 const hashView=()=>window.location.hash==="#integracao-mercado-pago"?"empresa":window.location.hash.startsWith("#integracao-")&&user?.is_super_admin?"plataforma":"providers";
 const [screen,setScreen]=useState(hashView);
 useEffect(()=>{const changed=()=>setScreen(hashView());window.addEventListener("hashchange",changed);return()=>window.removeEventListener("hashchange",changed);},[user?.is_super_admin]); // eslint-disable-line react-hooks/exhaustive-deps
 function openSection(view,anchor){setScreen(view);requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById(anchor)?.scrollIntoView({block:"start"})));}

 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(false),[saving,setSaving]=useState("");
 const [google,setGoogle]=useState({client_id:"",client_secret:"",developer_token:"",project_id:"",redirect_uri:""});
 const [mp,setMp]=useState({public_key:"",access_token:"",webhook_secret:""});
 const [meta,setMeta]=useState({app_id:"",configuration_id:"",graph_version:"v26.0",app_secret:"",verify_token:"",access_token:""});
 const [tenantMp,setTenantMp]=useState({public_key:"",access_token:"",webhook_secret:""});
 const [email,setEmail]=useState({host:"smtp.resend.com",port:"465",username:"resend",from:"",api_key:""});
 const load=async()=>{setLoading(true);setLoadError(false);try{const [{data:settings},{data:growth}]=await Promise.all([http.get("/integrations"),http.get("/growth/integration-status")]);setData({...settings,growth});setEmail(current=>({...current,host:settings?.email?.config?.host||"smtp.resend.com",port:String(settings?.email?.config?.port||465),username:settings?.email?.config?.username||"resend",from:settings?.email?.config?.from||"",api_key:""}));setGoogle(current=>({...current,client_id:settings?.google?.config?.client_id||"",project_id:settings?.google?.config?.project_id||"",redirect_uri:settings?.google?.config?.redirect_uri||"",client_secret:"",developer_token:""}));setMeta(current=>({...current,app_id:settings?.meta_ads?.config?.app_id||"",configuration_id:settings?.meta_ads?.config?.configuration_id||"",graph_version:settings?.meta_ads?.config?.graph_version||"v26.0",app_secret:"",verify_token:"",access_token:""}))}catch(e){setLoadError(true);toast.error(apiError(e.response?.data?.error,"Não foi possível carregar integrações."))}finally{setLoading(false)}};
 useEffect(()=>{load()},[]);
 const tenantMap=useMemo(()=>Object.fromEntries((data?.growth?.tenant||[]).map(x=>[x.provider,x])),[data]);
 const savePlatform=async(kind,payload)=>{if(kind==="google-platform"&&!/^[0-9]+-[a-zA-Z0-9_-]+[.]apps[.]googleusercontent[.]com$/.test(payload.client_id.trim())){toast.error("Informe um Client ID Google válido terminado em .apps.googleusercontent.com");return;}setSaving(kind);try{await http.put(`/integrations/${kind}`,payload);toast.success("Integração salva no servidor");await load()}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível salvar."))}finally{setSaving("")}};
 const saveEmail=async(e)=>{e.preventDefault();setSaving("email-platform");try{await http.put("/integrations/email-platform",email);setEmail(x=>({...x,api_key:""}));toast.success("Configuração de e-mail salva no Vault.");await load()}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível salvar o e-mail."))}finally{setSaving("")}};
 const testEmail=async()=>{setSaving("email-test");try{const {data:result}=await http.post("/integrations/email-platform/test",{});toast.success(result?.message||"Teste aceito pelo Resend.");}catch(err){toast.error(apiError(err.response?.data?.error,"Falha no teste de e-mail."))}finally{setSaving("")}};
 const saveTenantMp=async(e)=>{e.preventDefault();setSaving("tenant-mp");try{await http.put("/integrations/mercado-pago-tenant",tenantMp);toast.success("Mercado Pago da empresa atualizado");setTenantMp({public_key:"",access_token:"",webhook_secret:""});await load()}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível configurar Mercado Pago."))}finally{setSaving("")}};
 const state=p=>providerState(p,{loading,failed:loadError});
 const invalidMpPublicKey=value=>{const v=String(value||"").trim();return Boolean(v)&&!/^(APP_USR-|TEST-)/.test(v);};
 const tenantMpKeyInvalid=invalidMpPublicKey(tenantMp.public_key)||invalidMpPublicKey(tenantMap.mercado_pago?.config?.public_key);
 const platformMpKeyInvalid=invalidMpPublicKey(mp.public_key)||invalidMpPublicKey(data?.mercado_pago?.config?.public_key);
 const googleState=tenantMap.google?.status,mpState=tenantMap.mercado_pago?.status;
 const available=!loading&&!loadError;
 return <div className="rise space-y-5">
  <PageHeader title="Integrações" subtitle="Confira as conexões da empresa e acesse as configurações de cada provedor." action={<button onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold"><RefreshCw size={14} className={loading?"animate-spin":""}/>Atualizar</button>}/>
  <nav className="musi-view-toggle" aria-label="Áreas de integrações">{[["providers","Conexões e provedores"],["empresa","Configurações da empresa"],...(user?.is_super_admin?[["plataforma","Configurações da plataforma"]]:[])].map(([id,label])=><button key={id} type="button" aria-pressed={screen===id} onClick={()=>setScreen(id)}>{label}</button>)}</nav>
  {screen==="providers"&&<ModuleOverview presentation="strip" loading={loading} cards={[["Provedores da empresa",available?countRows(data?.growth?.tenant):null],["E-mail da plataforma",available&&data?.email?.configured===true?"Configurado":null],["Conta Google",available&&googleState==="connected"?"Conectada":null]]}/>}
  {loadError&&<p role="alert" className="rounded-xl border border-border bg-card p-3 text-sm">Não consegui confirmar o estado das integrações. Clique em Atualizar para tentar novamente.</p>}

  {screen==="providers"&&<section id="module-details" tabIndex={-1} aria-labelledby="integration-provider-heading" className="atr-module-details-anchor space-y-3">
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div><h2 id="integration-provider-heading" className="font-display font-semibold">Conexões e provedores</h2>
    <p className="mt-1 text-xs text-muted-foreground">Veja o que está configurado e o que ainda precisa de atenção.</p></div>
    <Link to="/app/saude-integracoes" className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:text-primary">Saúde das integrações <ArrowRight size={13} aria-hidden="true"/></Link>
   </div>
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    <StateCard title="Google" state={state(googleState)} scope="Empresa ativa" detail="Conexão OAuth e propriedades do Google." icon={Chrome} to="/app/conta-google" action="Abrir Conta Google"/>
    <StateCard title="Mercado Pago" state={state(mpState)} scope="Empresa ativa" detail="Credenciais de pagamento e assinatura do webhook." icon={CreditCard} href="#integracao-mercado-pago" onAction={()=>openSection("empresa","integracao-mercado-pago")} action="Configurar Mercado Pago"/>
    <StateCard title="WhatsApp Cloud API" state={state(data?.whatsapp?.status)} scope="Plataforma" detail="Conexão do WhatsApp Business." icon={MessageCircle}/>
    <StateCard title="Asaas" state={state(data?.asaas?.status)} scope="Plataforma" detail={available&&data?.asaas?.environment?`Ambiente: ${data.asaas.environment}`:"Integração de cobranças da plataforma."} icon={CreditCard}/>
    <StateCard title="Meta Ads" state={state(data?.meta_ads?.status)} scope="Plataforma" detail="Configuração da plataforma para contas de anúncios." icon={Megaphone} href={user?.is_super_admin?"#integracao-meta":undefined} onAction={()=>openSection("plataforma","integracao-meta")} action="Ver configuração da Meta"/>
    <StateCard title="E-mail transacional" state={state(user?.is_super_admin&&typeof data?.email?.configured==="boolean"?(data.email.configured?"configured":"not_configured"):null)} scope="Plataforma" detail={data?.email?.sending_status==="domain_verified"?"Domínio do remetente verificado; SMTP e webhook separados.":data?.email?.sending_status==="review_required"?"Credencial cadastrada; revalidar domínio do remetente.":"Configuração de envio pelo Resend."} icon={ShieldCheck} href={user?.is_super_admin?"#integracao-email":undefined} onAction={()=>openSection("plataforma","integracao-email")} action="Configurar e-mail"/>
   </div>
  </section>}

  {screen==="empresa"&&<section id="integracao-mercado-pago" tabIndex={-1} className="scroll-mt-28 rounded-xl border border-border bg-card p-5"><div className="flex items-center gap-2"><CreditCard size={16} className="text-primary"/><div><h2 className="font-display font-semibold">Mercado Pago · somente esta empresa</h2><p className="text-xs text-muted-foreground">Escopo: empresa ativa. Vale só para as cobranças dela; não altera o Mercado Pago da plataforma (Super Admin, mais abaixo).</p></div></div>
   <form onSubmit={saveTenantMp} className="mt-5 grid gap-4 md:grid-cols-2"><Field label="Public Key (empresa)"><input aria-invalid={tenantMpKeyInvalid||undefined} value={tenantMp.public_key} onChange={e=>setTenantMp(x=>({...x,public_key:e.target.value}))} placeholder={tenantMap.mercado_pago?.config?.public_key?"Configurada — deixe vazio para manter":"APP_USR-... ou TEST-..."} className={inputCls}/></Field><Field label="Access Token (empresa)"><input type="password" value={tenantMp.access_token} onChange={e=>setTenantMp(x=>({...x,access_token:e.target.value}))} placeholder={tenantMap.mercado_pago?.credentials_configured?"Configurado — deixe vazio para manter":"APP_USR-..."} className={inputCls}/></Field><Field label="Webhook Secret" span><input type="password" value={tenantMp.webhook_secret} onChange={e=>setTenantMp(x=>({...x,webhook_secret:e.target.value}))} placeholder={tenantMap.mercado_pago?.credentials_configured?"Configurado — deixe vazio para manter":"Chave secreta dos Webhooks"} className={inputCls}/></Field>{tenantMpKeyInvalid&&<p role="alert" className="md:col-span-2 rounded-md border border-amber-500/40 p-3 text-xs text-amber-600 dark:text-amber-300">A Public Key salva/digitada não parece uma chave do Mercado Pago (ex.: contém e-mail). Informe uma chave APP_USR-… ou TEST-… antes de salvar; o valor atual não é exibido.</p>}
   <div className="md:col-span-2 flex justify-end"><button disabled={saving==="tenant-mp"} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{saving==="tenant-mp"?"Salvando...":"Salvar Mercado Pago da empresa"}</button></div></form>
  </section>}

  {screen==="plataforma"&&user?.is_super_admin&&<section id="integracao-plataforma" className="rounded-xl border border-primary/20 bg-primary/5 p-5"><div className="flex items-center gap-2"><PlugZap size={16} className="text-primary"/><div><h2 className="font-display font-semibold">Credenciais da plataforma · Super Admin</h2><p className="text-xs text-muted-foreground">Estas credenciais habilitam OAuth e integrações para os tenants. Secrets são enviados ao backend e armazenados no Vault.</p></div></div>
   <div id="integracao-email" tabIndex={-1} className="mt-5 mb-5 scroll-mt-28 rounded-lg border border-border bg-background p-4 space-y-3">
    <div className="flex items-center justify-between gap-3"><div><p className="font-semibold">E-mail transacional · Resend</p><p className="mt-1 text-xs text-muted-foreground">Disponível somente para Super Admin. A credencial de envio fica no Vault e nunca retorna ao navegador. A configuração não altera o SMTP do Supabase Auth nem ativa envios automáticos.</p></div><span className="rounded-md border px-2 py-1 text-[10px] font-semibold">{data?.email?.configured?"ENVIO CONFIGURADO":data?.email?.api_key_configured?"CREDENCIAL SALVA · REVISAR":"NÃO CONFIGURADO"}</span></div>
    <form onSubmit={saveEmail} className="grid gap-3 md:grid-cols-2">
     {data?.email?.credential_scope==="verified_saas_sender"&&<div className="md:col-span-2 rounded-lg border border-border p-3 text-xs space-y-1"><p className="font-semibold">Chave de envio existente · remetente ATR verificado</p><p>{data.email.sending_status==="domain_verified"?"Domínio verificado": "Revisar metadados de domínio"}{data.email.domain_verified_at?` · ${new Date(data.email.domain_verified_at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} BRT`:""}. Para usar outro remetente, informe credencial própria.</p><p>SMTP: não testado neste painel. Webhooks do Caçador e Engajar: geridos separadamente, sem alterações aqui. Nenhum envio automático ou teste de entrega é executado ao carregar ou salvar.</p></div>}
     <Field label="SMTP Host"><input value={email.host} onChange={e=>setEmail(x=>({...x,host:e.target.value}))} className={inputCls} required/></Field>
     <Field label="Porta SMTP"><select value={email.port} onChange={e=>setEmail(x=>({...x,port:e.target.value}))} className={inputCls}><option value="465">465 · TLS</option><option value="587">587 · STARTTLS</option></select></Field>
     <Field label="Usuário SMTP"><input value={email.username} onChange={e=>setEmail(x=>({...x,username:e.target.value}))} className={inputCls} required/></Field>
     <Field label="Remetente"><input type="email" readOnly={data?.email?.credential_scope==="verified_saas_sender"&&!email.api_key.trim()} value={email.from} onChange={e=>setEmail(x=>({...x,from:e.target.value}))} placeholder="notificacoes@seudominio.com.br" className={inputCls} required/></Field>
     <Field label="Resend API Key" span><input type="password" autoComplete="new-password" value={email.api_key} onChange={e=>setEmail(x=>({...x,api_key:e.target.value}))} placeholder={data?.email?.api_key_configured?"API Key salva — deixe vazio para manter":"re_..."} className={inputCls}/></Field>
     <div className="md:col-span-2 flex flex-wrap items-center gap-2"><button type="submit" disabled={saving==="email-platform"} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{saving==="email-platform"?"Salvando...":"Salvar configuração de e-mail"}</button><button type="button" onClick={testEmail} disabled={!data?.email?.configured||saving==="email-test"||saving==="email-platform"} className="rounded-md border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50">{saving==="email-test"?"Enviando teste...":"Enviar teste para meu e-mail"}</button></div>
    </form>
    <p className="text-[11px] leading-5 text-muted-foreground">Parâmetros SMTP de referência: smtp.resend.com · usuário resend · porta 465 TLS ou 587 STARTTLS. A configuração não certifica conectividade SMTP. O teste explícito usa a API HTTPS do Resend para o e-mail do Super Admin e não confirma recebimento até chegar à caixa. Webhooks são geridos nos próprios módulos.</p>
   </div>
   <div className="mt-5 grid gap-5 xl:grid-cols-3">
    <form onSubmit={e=>{e.preventDefault();savePlatform("google-platform",google)}} className="rounded-lg border border-border bg-background p-4 space-y-3"><p className="font-semibold">Google OAuth</p><input value={google.client_id} onChange={e=>setGoogle(x=>({...x,client_id:e.target.value}))} placeholder="Client ID completo: ...apps.googleusercontent.com" className={inputCls}/><input type="password" value={google.client_secret} onChange={e=>setGoogle(x=>({...x,client_secret:e.target.value}))} placeholder={data?.google?.credentials_configured?"Client Secret configurado":"Client Secret"} className={inputCls}/><input type="password" autoComplete="off" value={google.developer_token} onChange={e=>setGoogle(x=>({...x,developer_token:e.target.value}))} placeholder={data?.google?.secret_flags?.developer_token?"Google Ads Developer Token configurado — deixe vazio para manter":"Google Ads Developer Token (opcional)"} className={inputCls}/><input value={google.project_id} onChange={e=>setGoogle(x=>({...x,project_id:e.target.value}))} placeholder={data?.google?.config?.project_id||"Google Cloud Project ID"} className={inputCls}/><input value={google.redirect_uri} onChange={e=>setGoogle(x=>({...x,redirect_uri:e.target.value}))} placeholder="Callback padrão do ATR SaaS (deixe vazio)" className={inputCls}/><button disabled={saving==="google-platform"} className="w-full rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">Salvar Google</button></form>
    <form onSubmit={e=>{e.preventDefault();savePlatform("mercado-pago",mp)}} className="rounded-lg border border-border bg-background p-4 space-y-3"><p className="font-semibold">Mercado Pago · Plataforma (todas as empresas)</p><p className="text-[11px] text-muted-foreground">Escopo: plataforma inteira. Não confundir com o Mercado Pago desta empresa, acima.</p><input aria-label="Public Key da plataforma" aria-invalid={platformMpKeyInvalid||undefined} value={mp.public_key} onChange={e=>setMp(x=>({...x,public_key:e.target.value}))} placeholder={data?.mercado_pago?.config?.public_key?"Public Key configurada — deixe vazio para manter":"Public Key da plataforma (APP_USR-...)"} className={inputCls}/><input type="password" value={mp.access_token} onChange={e=>setMp(x=>({...x,access_token:e.target.value}))} placeholder={data?.mercado_pago?.credentials_configured?"Access Token configurado":"Access Token"} className={inputCls}/><input type="password" value={mp.webhook_secret} onChange={e=>setMp(x=>({...x,webhook_secret:e.target.value}))} placeholder="Webhook Secret" className={inputCls}/>{platformMpKeyInvalid&&<p role="alert" className="rounded-md border border-amber-500/40 p-2 text-[11px] text-amber-600 dark:text-amber-300">A Public Key salva/digitada não parece uma chave do Mercado Pago (ex.: contém e-mail). Informe APP_USR-… ou TEST-…; o valor atual não é exibido.</p>}<button disabled={saving==="mercado-pago"} className="w-full rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">Salvar Mercado Pago da plataforma</button></form>
    <form id="integracao-meta" tabIndex={-1} onSubmit={e=>{e.preventDefault();savePlatform("meta-platform",meta)}} className="scroll-mt-28 rounded-lg border border-border bg-background p-4 space-y-3"><div><p className="font-semibold">Meta · WhatsApp Embedded Signup v4</p><p className="mt-1 text-[10px] text-muted-foreground">App ID e App Secret também podem ser usados pelas integrações Meta Ads.</p></div><input value={meta.app_id} onChange={e=>setMeta(x=>({...x,app_id:e.target.value}))} placeholder={data?.meta_ads?.config?.app_id||"App ID"} className={inputCls}/><input value={meta.configuration_id} onChange={e=>setMeta(x=>({...x,configuration_id:e.target.value}))} placeholder={data?.meta_ads?.config?.configuration_id||"Configuration ID do Embedded Signup v4"} className={inputCls}/><input value={meta.graph_version} onChange={e=>setMeta(x=>({...x,graph_version:e.target.value}))} placeholder="v26.0" className={inputCls}/><input type="password" autoComplete="off" value={meta.app_secret} onChange={e=>setMeta(x=>({...x,app_secret:e.target.value}))} placeholder={data?.meta_ads?.secret_flags?.app_secret?"App Secret configurado — deixe vazio para manter":"App Secret"} className={inputCls}/><input type="password" autoComplete="off" value={meta.verify_token} onChange={e=>setMeta(x=>({...x,verify_token:e.target.value}))} placeholder={data?.meta_ads?.secret_flags?.verify_token?"Verify Token configurado — deixe vazio para manter":"Verify Token do webhook"} className={inputCls}/><input type="password" autoComplete="off" value={meta.access_token} onChange={e=>setMeta(x=>({...x,access_token:e.target.value}))} placeholder={data?.meta_ads?.secret_flags?.access_token?"Access Token configurado — deixe vazio para manter":"Access Token opcional para Meta Ads"} className={inputCls}/><p className="text-[10px] leading-4 text-muted-foreground">Callback: https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1/whatsapp-api/webhook</p><button disabled={saving==="meta-platform"} className="w-full rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">Salvar Meta e WhatsApp</button></form>
   </div>
  </section>}
  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-muted-foreground"><div className="flex items-center gap-2 font-semibold text-primary"><CheckCircle2 size={14}/>Proteção de credenciais</div><p className="mt-2">A interface mostra somente estado e metadados. Tokens, secrets e senhas ficam no Supabase Vault e não voltam ao navegador depois de gravados.</p></div>
 </div>;
}