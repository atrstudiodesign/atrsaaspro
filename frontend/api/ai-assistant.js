const BASE = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const ANON = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";

const json = (res, status, body) => res.status(status).json(body);
const norm = (v) => String(v || "").trim().toLowerCase();
const today = () => new Date().toISOString().slice(0, 10);
const money = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const sum = (rows, key) => rows.reduce((s, r) => s + Number(typeof key === "function" ? key(r) : r[key] || 0), 0);
const safe = (v) => Array.isArray(v) ? v : [];
const esc = (v) => encodeURIComponent(String(v ?? ""));

async function supa(path, token, options = {}, admin = false) {
  const key = admin ? SERVICE : ANON;
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${admin ? SERVICE : token}`,
      "Content-Type": "application/json",
      Prefer: options.prefer || "return=representation",
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.message || data?.error || data?.hint || `Supabase ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

async function authContext(req) {
  const auth = String(req.headers.authorization || "");
  if (!auth.startsWith("Bearer ")) throw Object.assign(new Error("Não autenticado."), { status: 401 });
  const token = auth.slice(7);
  const user = await supa("/auth/v1/user", token, { method: "GET" });
  const tid = await supa("/rest/v1/rpc/current_tenant_id", token, { method: "POST", body: "{}" });
  if (!user?.id || !tid) throw Object.assign(new Error("Empresa ativa não encontrada."), { status: 403 });

  const profiles = await supa(`/rest/v1/profiles?id=eq.${esc(user.id)}&select=id,role,is_super_admin`, SERVICE, { method: "GET" }, true);
  const profile = profiles?.[0];
  if (!profile) throw Object.assign(new Error("Perfil não encontrado."), { status: 403 });

  const memberships = await supa(`/rest/v1/tenant_memberships?tenant_id=eq.${esc(tid)}&user_id=eq.${esc(user.id)}&is_active=eq.true&select=role,permissions,is_active`, SERVICE, { method: "GET" }, true);
  const membership = memberships?.[0];
  const role = membership?.role || profile.role;
  if (role === "client") throw Object.assign(new Error("O Assistente IA está disponível apenas para a equipe interna."), { status: 403 });

  const tenants = await supa(`/rest/v1/tenants?id=eq.${esc(tid)}&select=id,name,niche_code,status,settings`, SERVICE, { method: "GET" }, true);
  const tenant = tenants?.[0];
  const subs = await supa(`/rest/v1/subscriptions?tenant_id=eq.${esc(tid)}&select=id,status,current_period_end,subscription_plans(name,code,features,limits)`, SERVICE, { method: "GET" }, true);
  const subscription = subs?.[0] || null;
  const required = Boolean(tenant?.settings?.subscription_required);
  const active = !required || profile.is_super_admin || subscription?.status === "active";
  if (!active) throw Object.assign(new Error("Ative a assinatura da empresa para usar o Assistente IA."), { status: 402 });

  return { token, user, tid, profile, role, tenant, subscription };
}

async function allowed(ctx, permission) {
  if (ctx.profile.is_super_admin) return true;
  try {
    const result = await supa("/rest/v1/rpc/tenant_has_permission", ctx.token, {
      method: "POST",
      body: JSON.stringify({ target_tenant: ctx.tid, permission_key: permission }),
    });
    return result === true;
  } catch (_) { return false; }
}

async function table(ctx, name, permission, select = "*", extra = "") {
  if (!(await allowed(ctx, permission))) return [];
  const joiner = extra ? "&" : "";
  return safe(await supa(`/rest/v1/${name}?tenant_id=eq.${esc(ctx.tid)}&select=${esc(select)}${joiner}${extra}`, ctx.token, { method: "GET" }));
}

async function adminInsert(tableName, payload) {
  const rows = await supa(`/rest/v1/${tableName}`, SERVICE, { method: "POST", body: JSON.stringify(payload) }, true);
  return Array.isArray(rows) ? rows[0] : rows;
}

async function ensureThread(ctx, threadId, prompt) {
  if (threadId) {
    const rows = await supa(`/rest/v1/ai_threads?id=eq.${esc(threadId)}&tenant_id=eq.${esc(ctx.tid)}&user_id=eq.${esc(ctx.user.id)}&select=*`, SERVICE, { method: "GET" }, true);
    if (rows?.[0]) return rows[0];
  }
  const title = String(prompt || "Nova conversa").replace(/^\//, "").slice(0, 72) || "Nova conversa";
  return adminInsert("ai_threads", { tenant_id: ctx.tid, user_id: ctx.user.id, title, metadata: { source: "atr-saas" } });
}

async function audit(ctx, threadId, action, status, input = {}, output = {}, entityType = null, entityId = null) {
  await adminInsert("ai_action_logs", { tenant_id: ctx.tid, thread_id: threadId || null, user_id: ctx.user.id, action, status, input, output, entity_type: entityType, entity_id: entityId });
  try {
    await adminInsert("audit_logs", { tenant_id: ctx.tid, actor_id: ctx.user.id, action: `ai.${action}`, entity_type: entityType || "ai_thread", entity_id: entityId || threadId || null, metadata: { status, ...output } });
  } catch (_) {}
}

async function contextData(ctx) {
  const [clients, leads, opportunities, proposals, projects, tasks, finance, products, purchases, tickets, attachments] = await Promise.all([
    table(ctx, "clients", "clients.read", "id,name,email,phone,company,created_at"),
    table(ctx, "leads", "crm.read", "id,name,company,source,status,created_at"),
    table(ctx, "opportunities", "crm.read", "id,title,client,client_id,value,stage,owner,expected_close,created_at"),
    table(ctx, "proposals", "crm.read", "id,title,status,total,client_id,client_name,created_at"),
    table(ctx, "projects", "projects.read", "id,name,client,client_id,status,budget,material_cost,labor_cost,expenses,end_date,created_at"),
    table(ctx, "tasks", "tasks.read", "id,project_id,title,assignee,priority,status,due_date,hours,created_at"),
    table(ctx, "finance", "finance.read", "id,project_id,description,kind,amount,due_date,status,category,client,created_at"),
    table(ctx, "products", "inventory.read", "id,name,sku,quantity,min_quantity,cost,price,created_at"),
    table(ctx, "purchases", "purchases.read", "id,project_id,supplier,description,status,amount,due_date,created_at"),
    table(ctx, "tickets", "support.read", "id,client_id,title,status,priority,created_at"),
    table(ctx, "entity_attachments", "projects.read", "id,entity_type,entity_id,file_name,mime_type,size_bytes,created_at"),
  ]);
  return { clients, leads, opportunities, proposals, projects, tasks, finance, products, purchases, tickets, attachments };
}

function executiveSummary(ctx, d) {
  const td = today();
  const receive = d.finance.filter(x => x.kind === "receber");
  const pay = d.finance.filter(x => x.kind === "pagar");
  const paid = x => ["pago","paid","recebido","received"].includes(norm(x.status));
  const revenue = sum(receive.filter(paid), "amount");
  const expenses = sum(pay.filter(paid), "amount");
  const overdue = receive.filter(x => !paid(x) && x.due_date && x.due_date < td);
  const pipeline = d.opportunities.filter(x => !["venda","perdido"].includes(norm(x.stage)));
  const lateProjects = d.projects.filter(x => norm(x.status) !== "concluido" && x.end_date && x.end_date < td);
  const lateTasks = d.tasks.filter(x => !["done","concluido","completed"].includes(norm(x.status)) && x.due_date && x.due_date < td);
  const lowStock = d.products.filter(x => Number(x.quantity || 0) <= Number(x.min_quantity || 0));
  return [
    `**${ctx.tenant?.name || "Empresa"} — resumo executivo**`,
    `• Faturamento realizado: **${money(revenue)}**`,
    `• Resultado realizado: **${money(revenue - expenses)}**`,
    `• A receber em aberto: **${money(sum(receive.filter(x => !paid(x)), "amount"))}**`,
    `• Inadimplência: **${money(sum(overdue, "amount"))}** em ${overdue.length} lançamento(s)`,
    `• Pipeline aberto: **${money(sum(pipeline, "value"))}** em ${pipeline.length} oportunidade(s)`,
    `• Projetos atrasados: **${lateProjects.length}** · tarefas vencidas: **${lateTasks.length}**`,
    `• Estoque crítico: **${lowStock.length}** item(ns)`,
    `• Documentos anexados: **${d.attachments.length}**`,
    `• Clientes cadastrados: **${d.clients.length}** · leads: **${d.leads.length}**`,
  ].join("\n");
}

function financeReport(d) {
  const td = today(), paid = x => ["pago","paid","recebido","received"].includes(norm(x.status));
  const receive = d.finance.filter(x => x.kind === "receber"), pay = d.finance.filter(x => x.kind === "pagar");
  const overdue = receive.filter(x => !paid(x) && x.due_date && x.due_date < td).sort((a,b)=>String(a.due_date).localeCompare(String(b.due_date)));
  return [
    "**Financeiro e cobrança**",
    `• Receitas realizadas: **${money(sum(receive.filter(paid),"amount"))}**`,
    `• Despesas realizadas: **${money(sum(pay.filter(paid),"amount"))}**`,
    `• A receber: **${money(sum(receive.filter(x=>!paid(x)),"amount"))}**`,
    `• A pagar: **${money(sum(pay.filter(x=>!paid(x)),"amount"))}**`,
    `• Inadimplência: **${money(sum(overdue,"amount"))}**`,
    overdue.length ? "\n**Prioridade de cobrança**\n" + overdue.slice(0,5).map(x=>`• ${x.client || x.description}: ${money(x.amount)} · venc. ${x.due_date}`).join("\n") : "\nNenhuma cobrança vencida.",
  ].join("\n");
}

function commercialReport(d) {
  const cutoff = new Date(Date.now()-7*86400000).toISOString().slice(0,10);
  const stale = d.leads.filter(x=>["novo","contato"].includes(norm(x.status)) && String(x.created_at||"").slice(0,10) <= cutoff);
  const open = d.opportunities.filter(x=>!["venda","perdido"].includes(norm(x.stage)));
  const pending = d.proposals.filter(x=>!["approved","signed","rejected","cancelled","canceled"].includes(norm(x.status)));
  return [
    "**Comercial e follow-up**",
    `• Pipeline: **${money(sum(open,"value"))}** em ${open.length} oportunidade(s)`,
    `• Leads sem avanço há 7+ dias: **${stale.length}**`,
    `• Propostas em aberto: **${pending.length}**`,
    stale.length ? "\n**Follow-ups prioritários**\n"+stale.slice(0,6).map(x=>`• ${x.name}${x.company?" · "+x.company:""} · origem ${x.source||"não informada"}`).join("\n") : "",
  ].join("\n");
}

function operationsReport(d) {
  const td=today();
  const active=d.projects.filter(x=>norm(x.status)!=="concluido");
  const late=active.filter(x=>x.end_date&&x.end_date<td);
  const overdue=d.tasks.filter(x=>!["done","concluido","completed"].includes(norm(x.status))&&x.due_date&&x.due_date<td);
  return [
    "**Operação e projetos**",
    `• Projetos em andamento: **${active.length}** · atrasados: **${late.length}**`,
    `• Tarefas vencidas: **${overdue.length}**`,
    `• Documentos operacionais acessíveis: **${d.attachments.length}**`,
    "\n**Projetos com maior atenção**",
    ...active.slice(0,6).map(p=>{const cost=Number(p.material_cost||0)+Number(p.labor_cost||0)+Number(p.expenses||0);const margin=Number(p.budget||0)?((Number(p.budget)-cost)/Number(p.budget))*100:0;return `• ${p.name} · ${p.client||"sem cliente"} · margem ${margin.toFixed(1)}% · prazo ${p.end_date||"não informado"}`;})
  ].join("\n");
}

function stockReport(d) {
  const low=d.products.filter(x=>Number(x.quantity||0)<=Number(x.min_quantity||0)).sort((a,b)=>Number(a.quantity)-Number(b.quantity));
  const openPurchases=d.purchases.filter(x=>!["recebido","received","concluido"].includes(norm(x.status)));
  return [
    "**Estoque e compras**",
    `• Itens cadastrados: **${d.products.length}** · críticos: **${low.length}**`,
    `• Compras em aberto: **${openPurchases.length}** · ${money(sum(openPurchases,"amount"))}`,
    low.length ? "\n**Reposição sugerida**\n"+low.slice(0,8).map(x=>`• ${x.name}: atual ${Number(x.quantity||0)} · mínimo ${Number(x.min_quantity||0)}`).join("\n") : "\nNenhum item abaixo do mínimo.",
  ].join("\n");
}

function clientReport(prompt, d) {
  const text=norm(prompt);
  const client=d.clients.find(c=>text.includes(norm(c.name)) || (c.company&&text.includes(norm(c.company))));
  if(!client) return "**Cliente 360°**\nInforme o nome do cliente na pergunta para eu consolidar CRM, projetos e financeiro.";
  const name=norm(client.name), id=client.id;
  const opp=d.opportunities.filter(x=>x.client_id===id||norm(x.client)===name);
  const projects=d.projects.filter(x=>x.client_id===id||norm(x.client)===name);
  const fin=d.finance.filter(x=>norm(x.client)===name);
  const prop=d.proposals.filter(x=>x.client_id===id||norm(x.client_name)===name);
  return [
    `**Cliente 360° — ${client.name}**`,
    `• Oportunidades: **${opp.length}** · pipeline ${money(sum(opp.filter(x=>!["venda","perdido"].includes(norm(x.stage))),"value"))}`,
    `• Propostas: **${prop.length}**`,
    `• Projetos: **${projects.length}**`,
    `• Financeiro vinculado: **${money(sum(fin,"amount"))}** em ${fin.length} lançamento(s)`,
  ].join("\n");
}

function answerPrompt(ctx, prompt, d) {
  const p=norm(prompt);
  if (p.includes("finance") || p.includes("inadimpl") || p.includes("cobran")) return financeReport(d);
  if (p.includes("lead") || p.includes("follow") || p.includes("comercial") || p.includes("pipeline") || p.includes("proposta")) return commercialReport(d);
  if (p.includes("projeto") || p.includes("tarefa") || p.includes("opera")) return operationsReport(d);
  if (p.includes("estoque") || p.includes("compra") || p.includes("reposi")) return stockReport(d);
  if (p.includes("cliente")) return clientReport(prompt,d);
  return executiveSummary(ctx,d);
}

async function createTask(ctx, message) {
  if (!(await allowed(ctx,"tasks.write"))) throw Object.assign(new Error("Sem permissão para criar tarefas."),{status:403});
  const parts=String(message).replace(/^\/criar\s+tarefa\s*/i,"").split("|").map(x=>x.trim());
  const [title,assignee,dueDate,hoursRaw]=parts;
  if(!title) throw Object.assign(new Error("Use: /criar tarefa Título | Responsável | AAAA-MM-DD | horas"),{status:400});
  const payload={tenant_id:ctx.tid,title,assignee:assignee||null,due_date:dueDate||null,hours:Number(hoursRaw||0),status:"todo",priority:"media"};
  const rows=await supa("/rest/v1/tasks",ctx.token,{method:"POST",body:JSON.stringify(payload)});
  return { entity: rows?.[0], text:`Tarefa criada: **${title}**${assignee?` para **${assignee}**`:""}${dueDate?` com prazo **${dueDate}**`:""}.` };
}

async function createProposal(ctx, message) {
  if (!(await allowed(ctx,"crm.write"))) throw Object.assign(new Error("Sem permissão para criar propostas."),{status:403});
  const parts=String(message).replace(/^\/gerar\s+proposta\s*/i,"").split("|").map(x=>x.trim());
  const [clientName,title,valueRaw,validUntil]=parts;
  const value=Number(String(valueRaw||"0").replace(/\./g,"").replace(",","."));
  if(!clientName||!title||!(value>0)) throw Object.assign(new Error("Use: /gerar proposta Cliente | Título | Valor | AAAA-MM-DD"),{status:400});
  const response=await fetch(`${BASE}/functions/v1/commercial-docs-api?path=${encodeURIComponent("/proposals")}`,{
    method:"POST",headers:{Authorization:`Bearer ${ctx.token}`,"Content-Type":"application/json"},
    body:JSON.stringify({title,client_name:clientName,valid_until:validUntil||null,discount:0,notes:"Criada pelo Assistente IA ATR",scope:title,items:[{description:title,quantity:1,unit:"un",unit_price:value}]})
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw Object.assign(new Error(data?.error||"Não foi possível criar a proposta."),{status:response.status});
  return {entity:data,text:`Proposta criada para **${clientName}** no valor de **${money(value)}**.`};
}

module.exports = async function handler(req,res){
  try{
    if(!BASE||!ANON||!SERVICE) return json(res,500,{error:"Integração Supabase do Assistente IA não configurada."});
    const ctx=await authContext(req);
    const path=String(req.query?.path||"/").replace(/^\/+/,"");

    if(req.method==="GET"&&path==="threads"){
      const rows=await supa(`/rest/v1/ai_threads?tenant_id=eq.${esc(ctx.tid)}&user_id=eq.${esc(ctx.user.id)}&select=*&order=updated_at.desc&limit=50`,SERVICE,{method:"GET"},true);
      return json(res,200,rows||[]);
    }
    const messageMatch=path.match(/^threads\/([0-9a-f-]+)\/messages$/i);
    if(req.method==="GET"&&messageMatch){
      const threadRows=await supa(`/rest/v1/ai_threads?id=eq.${esc(messageMatch[1])}&tenant_id=eq.${esc(ctx.tid)}&user_id=eq.${esc(ctx.user.id)}&select=id`,SERVICE,{method:"GET"},true);
      if(!threadRows?.[0]) return json(res,404,{error:"Conversa não encontrada."});
      const rows=await supa(`/rest/v1/ai_messages?thread_id=eq.${esc(messageMatch[1])}&tenant_id=eq.${esc(ctx.tid)}&select=*&order=created_at.asc`,SERVICE,{method:"GET"},true);
      return json(res,200,rows||[]);
    }
    if(req.method==="POST"&&path==="threads"){
      const body=req.body||{};
      const thread=await ensureThread(ctx,null,String(body.title||"Nova conversa"));
      return json(res,201,thread);
    }
    if(req.method==="GET"&&path==="admin/overview"){
      if(!ctx.profile.is_super_admin) return json(res,403,{error:"Acesso exclusivo do Super Admin."});
      const [threads,messages,actions]=await Promise.all([
        supa("/rest/v1/ai_threads?select=id,tenant_id,user_id,created_at",SERVICE,{method:"GET"},true),
        supa("/rest/v1/ai_messages?select=id,tenant_id,role,created_at",SERVICE,{method:"GET"},true),
        supa("/rest/v1/ai_action_logs?select=id,tenant_id,action,status,created_at",SERVICE,{method:"GET"},true)
      ]);
      return json(res,200,{threads:safe(threads).length,messages:safe(messages).length,actions:safe(actions).length,tenants:new Set(safe(threads).map(x=>x.tenant_id)).size});
    }
    if(req.method==="POST"&&path==="chat"){
      const body=req.body||{}, prompt=String(body.message||"").trim().slice(0,4000);
      if(!prompt) return json(res,400,{error:"Digite uma solicitação."});
      const thread=await ensureThread(ctx,body.thread_id,prompt);
      await adminInsert("ai_messages",{tenant_id:ctx.tid,thread_id:thread.id,actor_user_id:ctx.user.id,role:"user",content:prompt,context:{}});
      let responseText="",action=null;
      try{
        if(/^\/criar\s+tarefa/i.test(prompt)){
          const result=await createTask(ctx,prompt);responseText=result.text;action={type:"task.create",entity:result.entity};
          await audit(ctx,thread.id,"task.create","success",{prompt},{entity_id:result.entity?.id},"task",result.entity?.id||null);
        }else if(/^\/gerar\s+proposta/i.test(prompt)){
          const result=await createProposal(ctx,prompt);responseText=result.text;action={type:"proposal.create",entity:result.entity};
          await audit(ctx,thread.id,"proposal.create","success",{prompt},{entity_id:result.entity?.id},"proposal",result.entity?.id||null);
        }else{
          const d=await contextData(ctx);responseText=answerPrompt(ctx,prompt,d);
          await audit(ctx,thread.id,"prompt","success",{prompt},{modules:Object.entries(d).filter(([,v])=>Array.isArray(v)&&v.length).map(([k])=>k)});
        }
      }catch(e){
        responseText=`Não consegui executar essa ação: ${e.message||"erro operacional"}`;
        await audit(ctx,thread.id,"action","failed",{prompt},{error:String(e.message||e)});
      }
      const assistant=await adminInsert("ai_messages",{tenant_id:ctx.tid,thread_id:thread.id,actor_user_id:null,role:"assistant",content:responseText,context:{action}});
      await supa(`/rest/v1/ai_threads?id=eq.${esc(thread.id)}`,SERVICE,{method:"PATCH",body:JSON.stringify({updated_at:new Date().toISOString()})},true);
      return json(res,200,{thread_id:thread.id,message:assistant,action});
    }
    return json(res,404,{error:"Rota do Assistente IA não encontrada."});
  }catch(e){
    return json(res,e.status||500,{error:e.message||"Não foi possível processar o Assistente IA."});
  }
};
