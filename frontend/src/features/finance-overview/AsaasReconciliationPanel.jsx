import { useEffect, useRef, useState } from "react";
import { http } from "@/lib/api";
// Explicit owner and active company; backend repeats this check and finance.read.
export const canReviewAsaas = (user) => user?.id==="3137dca3-ea84-4ef8-a78e-f8390800a843"&&String(user?.email||"").trim().toLowerCase()==="tramposshop@gmail.com"&&user?.is_super_admin===true&&user?.role!=="client"&&user?.tenant_id==="d400a7f3-caa7-49f8-821d-0ead9302612b"&&user?.tenant?.status==="active"&&(!user?.active_tenant_id||user.active_tenant_id===user.tenant_id);

const n=(v)=>Number.isSafeInteger(v)&&v>=0?v:"—";
const time=(v)=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}).format(new Date(v))+" (Brasília)":"—";
function Stats({rows}){return <dl className="grid grid-cols-2 md:grid-cols-4 gap-2">{rows.map(([label,value])=><div key={label} className="rounded-lg bg-background border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-xl font-display font-semibold mt-1">{n(value)}</dd></div>)}</dl>;}
export default function AsaasReconciliationPanel({user}){
 const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(false),request=useRef(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 async function review(){
  if(!canReviewAsaas(user)||busy)return;
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setBusy(true);setError(false);setResult(null);
  try{const {data}=await http.get("/billing/reconciliation",{signal:controller.signal});
   if(controller.signal.aborted)return;
   if(data?.tenant_id!==user.tenant_id||data?.all_history!==true||!data?.ledger||!data?.attributed||!data?.pending)throw Error("Escopo não confirmado.");
   setResult(data);
  }catch(e){if(!controller.signal.aborted)setError(true);}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 if(!canReviewAsaas(user))return null;
 return <section className="rounded-xl border border-border bg-card p-4 space-y-4" data-testid="asaas-reconciliation">
  <header className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-display font-semibold text-lg">Conciliação Asaas</h2><p className="text-xs text-muted-foreground">Prévia de auditoria · somente leitura · ATR Studio</p></div>
  <button type="button" className="rounded-md bg-primary px-4 py-2 text-primary-foreground text-sm font-semibold disabled:opacity-50" disabled={busy} onClick={review}>{busy?"Consultando…":"Conferir vínculos e pendências"}</button></header>
  <p className="text-xs text-muted-foreground">Não gera cobranças, não altera clientes, não marca pagamentos e não soma valores. A fonte são os webhooks Asaas armazenados, não o saldo bancário nem a consulta atual ao provedor.</p>
  {error&&<p role="alert" className="text-sm text-destructive">Não foi possível confirmar a prévia integral desta empresa. Nenhum registro foi alterado. Tente novamente.</p>}
  {result&&<div className="space-y-4">
   <p className="text-xs text-muted-foreground">Fonte: {result.source} · Histórico disponível · Consulta {time(result.checked_at)} · Último webhook de pagamento {time(result.latest_webhook_at)} · Configuração: {result.configured?"produção configurada":"não confirmada"}</p>
   <div className="space-y-2"><h3 className="text-sm font-semibold">Financeiro local — empresa ativa</h3>
   <Stats rows={[["Contas a receber",result.ledger.receivables],["Sem ID Asaas",result.ledger.without_provider],["Sem vínculo de cliente",result.ledger.without_client],["Pago localmente sem ID Asaas",result.ledger.manual_paid]]}/></div>
   <div className="space-y-2"><h3 className="text-sm font-semibold">Cobranças com vínculo comprovado — empresa ativa</h3>
   <Stats rows={[["Receitas de clientes vinculadas",result.attributed.finance],["Assinaturas SaaS vinculadas",result.attributed.saas],["Crédito Asaas · clientes",result.attributed.finance_received],["Crédito Asaas · SaaS",result.attributed.saas_received],["Confirmadas sem crédito",result.attributed.confirmed],["Vencidas",result.attributed.overdue],["Estornadas / canceladas",result.attributed.reversed],["Outras sem comprovação de crédito",result.attributed.unverified],["Assinaturas sem identificadores",result.ledger.subscriptions_without_provider]]}/></div>
   <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 space-y-2"><h3 className="text-sm font-semibold">Conta Asaas — revisão sem atribuição a ativo</h3>
   <Stats rows={[["Cobranças distintas em revisão",result.pending.count],["Crédito sinalizado, sem atribuição",result.pending.credit_signal],["Recebidas fora do Asaas",result.pending.in_cash],["Confirmadas sem crédito",result.pending.confirmed],["Vencidas",result.pending.overdue],["Estornadas / excluídas",result.pending.reversed],["Outras / cronologia incerta",result.pending.other]]}/>
   <p className="text-xs text-muted-foreground">Estes registros não entram no recebido de ATR SaaS, Adega, Bella, ATR OS ou clientes. Uma venda ou confirmação não é saldo recebido.</p></div>
   <div className="text-xs space-y-1"><h3 className="text-sm font-semibold">Como resolver a conciliação</h3><p>Confira no painel Asaas o identificador da cobrança, cliente e operação. Vincule o cliente e projeto corretos no SaaS. Para hospedagem, a referência externa precisa corresponder ao lançamento e à empresa; para assinatura, devem coincidir os IDs da assinatura e do cliente. Valor, data ou nome semelhantes não legitimam o vínculo. Se faltar comprovação, mantenha em revisão.</p></div>
  </div>}
 </section>
}
