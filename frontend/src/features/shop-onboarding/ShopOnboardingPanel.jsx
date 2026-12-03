import { useEffect, useState } from "react";
import { ArrowRight, ClipboardCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { inputCls } from "@/components/ui-kit";
import { http } from "@/lib/api";
import { onboardingSteps } from "../shop-orders/model.mjs";
import { stages, summarizePreparation } from "./model.mjs";

export default function ShopOnboardingPanel() {
  const [request, setRequest] = useState(0);
  const [result, setResult] = useState({ phase: "loading" });
  const [stage, setStage] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    void http.get("/shop-orders").then(({ data }) => {
      summarizePreparation(data);
      if (active) setResult({ phase: "ready", data });
    }).catch(() => { if (active) setResult({ phase: "error" }); });
    return () => { active = false; };
  }, [request]);

  const summary = result.phase === "ready" ? summarizePreparation(result.data, stage, query) : null;
  function refresh() {
    setResult({ phase: "loading" });
    setRequest(value => value + 1);
  }

  return <section aria-labelledby="shop-onboarding-title" className="space-y-4">
    <div className="rounded-xl border border-border bg-card p-4">
      <h2 id="shop-onboarding-title" className="flex items-center gap-2 font-display font-semibold"><ClipboardCheck size={18} aria-hidden="true" className="text-primary"/> Onboarding interno</h2>
      <p className="mt-1 text-sm text-muted-foreground">Acompanhe a preparação dos últimos 50 rascunhos desta empresa. Esta fila não inclui sessões externas do cliente.</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      {stages.map(([key, label]) => <div key={key} className="rounded-xl border border-border bg-card p-4">
        <div className="text-sm text-muted-foreground">{label}</div>
        <div className="mt-2 font-display text-2xl font-semibold">{summary?.counts[key] ?? "—"}</div>
      </div>)}
    </div>
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-[180px] flex-1 text-sm">Buscar cliente ou rascunho
          <input type="search" className={inputCls+" mt-1"} value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <label className="text-sm">Etapa
          <select className={inputCls+" mt-1"} value={stage} onChange={event => setStage(event.target.value)}>
            <option value="">Todas as etapas</option>
            {stages.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <button type="button" onClick={refresh} disabled={result.phase==="loading"} className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50">Atualizar fila</button>
      </div>
      {result.phase==="loading" && <p className="mt-4 text-sm" role="status">Carregando preparação…</p>}
      {result.phase==="error" && <p className="mt-4 text-sm" role="alert">Não foi possível confirmar a fila. Use Atualizar fila para tentar novamente.</p>}
      {summary?.rows.length===0 && <p className="mt-4 text-sm text-muted-foreground" role="status">{result.data.orders.length?"Nenhum rascunho corresponde aos filtros.":"Nenhum rascunho para preparar nesta empresa."}</p>}
      <ul className="mt-4 grid gap-3 lg:grid-cols-2">
        {summary?.rows.map(({ order, done, status }) => <li key={order.id} className="rounded-lg border border-border p-3">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="font-semibold">{order.clients?.name || "Cliente não disponível"}</h3>
            <span className="text-xs text-muted-foreground">Rascunho · {order.id.slice(0,8)}</span>
          </div>
          <p className="mt-2 text-sm">{stages.find(([key]) => key === status)?.[1]} · {done}/{onboardingSteps.length}</p>
          <progress className="mt-2 w-full" max={onboardingSteps.length} value={done} aria-label="Etapas de preparação concluídas"/>
          <Link className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            to={`?secao=pedidos&rascunho=${encodeURIComponent(order.id)}#shop-preparacao`}>Ver preparação <ArrowRight size={14} aria-hidden="true"/></Link>
        </li>)}
      </ul>
    </div>
  </section>;
}
