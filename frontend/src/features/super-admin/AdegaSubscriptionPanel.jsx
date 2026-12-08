import { useEffect, useState } from "react";
import { http } from "@/lib/api";

const date = value => value ? new Date(value).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"}) : "Não informado";
const money = (v,c="BRL") => new Intl.NumberFormat("pt-BR",{style:"currency",currency:/^[A-Z]{3}$/.test(c || "")?c:"BRL"}).format(v);
const labels={ACTIVE:"Ativa",TRIALING:"Em teste",PAST_DUE:"Em atraso",ENDED:"Encerrada",CANCELLED:"Cancelada",SUSPENDED:"Suspensa",ATIVO:"Ativo",PENDENTE:"Pendente",SUSPENSO:"Suspenso",CANCELADO:"Cancelado"};
const status=value=>labels[value] || value || "Não informado";

export default function AdegaSubscriptionPanel() {
  const [attempt,setAttempt]=useState(0);
  const [data,setData]=useState(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError("");setData(null);
    http.get("/api/adega-subscriptions",{signal:controller.signal}).then(({data:snapshot})=>{
      if(controller.signal.aborted) return;
      if(snapshot?.source !== "ADEGA_PRO") {
        setError("Não foi possível identificar o Adega como origem dos dados.");
        return;
      }
      setData(snapshot);
    }).catch(err=>{
      if(!controller.signal.aborted) setError(err?.response?.data?.error || "Não foi possível consultar o Adega.");
    }).finally(()=>{if(!controller.signal.aborted)setLoading(false)});
    return ()=>controller.abort();
  },[attempt]);
  const cards=data?[
    ["Assinaturas ativas",data.activeCount,"Das "+data.subscriptionCount+" registradas no Adega."],
    ["Mensalidades ativas previstas",data.forecast.map(x=>money(x.amount,x.currency)).join(" · ")||"—","Valor dos planos ativos; não é entrada no caixa."],
    ["Recebido no mês · Asaas",data.received.amount!=null?money(data.received.amount,data.received.currency):"Não conciliado",data.received.count+" recebimento(s) vinculado(s) com data de crédito; "+data.received.pendingLinks+" sem vínculo no mês."],
    ["Vendedores ativos",data.activeSellerCount,"De "+data.sellerCount+" cadastrados."],
    ["Indicações no mês",data.referralMonthCount,"Data de entrada no Adega."],
    ["Indicações convertidas",data.referralConvertedCount,"Total histórico de contratações convertidas."],
  ]:[];
  return <section id="assinaturas-adega" className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="adega-subscriptions-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase text-primary">Central de assinaturas · consulta</p>
      <h2 id="adega-subscriptions-heading" className="font-display text-lg font-semibold">Adega Pro · assinaturas e indicações</h2>
      <p className="text-xs text-muted-foreground">Dados do Adega, sem alteração de planos ou cobranças.</p></div>
      <button type="button" disabled={loading} onClick={()=>setAttempt(x=>x+1)} className="rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50">Atualizar</button>
    </div>
    {loading&&<p role="status" className="text-sm">Consultando o Adega Pro…</p>}
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    {data&&<>
      <p className="text-xs text-muted-foreground">Consultado em {new Date(data.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} (Brasília).</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(([label,value,detail])=><article key={label} className="rounded-lg border border-border p-3"><h3 className="text-xs text-muted-foreground">{label}</h3><p className="text-lg font-bold">{value}</p><p className="text-xs text-muted-foreground">{detail}</p></article>)}
      </div>
      <div className="grid gap-4 2xl:grid-cols-2">
        <div><h3 className="mb-2 text-sm font-semibold">Assinaturas por empresa</h3><div className="overflow-x-auto">
          <table className="w-full text-left text-xs"><thead><tr><th className="p-2">Empresa</th><th className="p-2">Plano</th><th className="p-2">Situação</th><th className="p-2">Data do próximo marco</th></tr></thead><tbody>
            {data.subscriptions.map(row=><tr key={row.id} className="border-t border-border"><td className="p-2">{row.company}</td><td className="p-2">{row.plan_code||"Não informado"}</td><td className="p-2">{status(row.status)}</td><td className="p-2">{date(row.due_at)}</td></tr>)}
          </tbody></table>
          {!data.subscriptions.length&&<p className="p-2 text-xs">Nenhuma assinatura registrada.</p>}
          {data.subscriptionCount>data.subscriptions.length&&<p className="p-2 text-xs">Mostrando as primeiras {data.subscriptions.length}; totais completos nos blocos.</p>}
        </div></div>
        <div><h3 className="mb-2 text-sm font-semibold">Indicações por vendedor</h3><div className="overflow-x-auto">
          <table className="w-full text-left text-xs"><thead><tr><th className="p-2">Vendedor</th><th className="p-2">Situação</th><th className="p-2">Neste mês</th><th className="p-2">Em andamento</th><th className="p-2">Convertidas</th><th className="p-2">Canceladas</th><th className="p-2">Pgto. confirmado</th></tr></thead><tbody>
            {data.sellers.map(row=><tr key={row.id} className="border-t border-border"><td className="p-2">{row.name}</td><td className="p-2">{row.active&&row.registration_status==="ATIVO"?"Ativo":row.registration_status==="ATIVO"?"Inativo":status(row.registration_status)}</td><td className="p-2">{row.month_count}</td><td className="p-2">{row.in_progress}</td><td className="p-2">{row.converted}</td><td className="p-2">{row.cancelled}</td><td className="p-2">{row.paid}</td></tr>)}
          </tbody></table>
          {!data.sellers.length&&<p className="p-2 text-xs">Nenhum vendedor cadastrado.</p>}
          {data.sellerCount>data.sellers.length&&<p className="p-2 text-xs">Mostrando os primeiros {data.sellers.length}; totais completos nos blocos.</p>}
        </div></div>
      </div>
    </>}
  </section>;
}
