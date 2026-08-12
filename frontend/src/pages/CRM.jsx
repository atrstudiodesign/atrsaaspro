import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Zap, Search, Target, Users, CircleDollarSign, TrendingUp } from "lucide-react";
import { http, brl, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";

const STAGES = [
  { id: "lead", label: "Lead" },
  { id: "contato", label: "Contato" },
  { id: "oportunidade", label: "Oportunidade" },
  { id: "proposta", label: "Proposta" },
  { id: "venda", label: "Venda" },
];

const LEAD_STATUS = ["novo", "contato", "qualificado", "descartado"];

function Stat({ icon: Icon, label, value, hint }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 font-display text-2xl font-semibold tracking-tight">{value}</p>
          {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
        </div>
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon size={17} />
        </div>
      </div>
    </div>
  );
}

export default function CRM() {
  const [tab, setTab] = useState("pipeline");
  const [opps, setOpps] = useState([]);
  const [leads, setLeads] = useState([]);
  const [query, setQuery] = useState("");
  const [openOpp, setOpenOpp] = useState(false);
  const [openLead, setOpenLead] = useState(false);
  const opp = useForm({ title: "", client: "", value: "", stage: "oportunidade", expected_close: "" });
  const lead = useForm({ name: "", company: "", phone: "", source: "Site", status: "novo" });

  const load = () => {
    http.get("/opportunities").then(({ data }) => setOpps(data)).catch(() => toast.error("Não foi possível carregar as oportunidades"));
    http.get("/leads").then(({ data }) => setLeads(data)).catch(() => toast.error("Não foi possível carregar os leads"));
  };
  useEffect(load, []);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredOpps = useMemo(
    () => opps.filter((o) => !normalizedQuery || `${o.title} ${o.client}`.toLowerCase().includes(normalizedQuery)),
    [opps, normalizedQuery]
  );
  const filteredLeads = useMemo(
    () => leads.filter((l) => !normalizedQuery || `${l.name} ${l.company || ""} ${l.phone || ""}`.toLowerCase().includes(normalizedQuery)),
    [leads, normalizedQuery]
  );

  const pipelineValue = opps.filter((o) => !["venda", "perdido"].includes(o.stage)).reduce((sum, o) => sum + (Number(o.value) || 0), 0);
  const salesValue = opps.filter((o) => o.stage === "venda").reduce((sum, o) => sum + (Number(o.value) || 0), 0);
  const proposals = opps.filter((o) => o.stage === "proposta").length;
  const qualifiedLeads = leads.filter((l) => l.status === "qualificado").length;

  const createOpp = async (e) => {
    e.preventDefault();
    try {
      await http.post("/opportunities", { ...opp.form, value: Number(opp.form.value) || 0 });
      setOpenOpp(false);
      opp.reset();
      load();
      toast.success("Oportunidade criada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error));
    }
  };

  const createLead = async (e) => {
    e.preventDefault();
    try {
      await http.post("/leads", lead.form);
      setOpenLead(false);
      lead.reset();
      load();
      toast.success("Lead criado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error));
    }
  };

  const moveStage = async (o, stage) => {
    try {
      await http.put(`/opportunities/${o.id}`, { stage });
      load();
    } catch (err) {
      toast.error(apiError(err.response?.data?.error));
    }
  };

  const convert = async (o) => {
    try {
      const { data } = await http.post(`/opportunities/${o.id}/convert`);
      toast.success(`Projeto criado com ${data.tasks_created} tarefas e cobrança gerada`);
      load();
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error));
    }
  };

  const remove = async (path, id) => {
    try {
      await http.delete(`/${path}/${id}`);
      load();
      toast.success("Removido");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error));
    }
  };

  return (
    <div data-testid="crm-page" className="rise space-y-6">
      <PageHeader
        title="CRM"
        subtitle="Do primeiro contato à venda, sem perder contexto entre etapas."
        action={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setOpenLead(true)} data-testid="new-lead-button"
              className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-semibold transition-colors hover:bg-secondary">
              <Plus size={15} /> Novo lead
            </button>
            <button onClick={() => setOpenOpp(true)} data-testid="new-opportunity-button"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
              <Plus size={15} /> Nova oportunidade
            </button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={CircleDollarSign} label="Pipeline aberto" value={brl(pipelineValue)} hint={`${opps.filter((o) => !["venda", "perdido"].includes(o.stage)).length} oportunidades ativas`} />
        <Stat icon={TrendingUp} label="Vendas" value={brl(salesValue)} hint={`${opps.filter((o) => o.stage === "venda").length} negócios fechados`} />
        <Stat icon={Target} label="Propostas" value={proposals} hint="Em negociação" />
        <Stat icon={Users} label="Leads qualificados" value={qualifiedLeads} hint={`${leads.length} leads no total`} />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 rounded-md bg-secondary p-1">
          {[["pipeline", "Pipeline"], ["leads", `Leads (${leads.length})`]].map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} data-testid={`crm-tab-${id}`}
              className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}>
              {label}
            </button>
          ))}
        </div>
        <label className="relative block w-full sm:max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar cliente, negócio ou lead"
            data-testid="crm-search"
            className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring/20"
          />
        </label>
      </div>

      {tab === "pipeline" && (
        <div className="flex gap-3 overflow-x-auto pb-3" data-testid="crm-pipeline">
          {STAGES.map((s) => {
            const items = filteredOpps.filter((o) => o.stage === s.id);
            const total = items.reduce((a, b) => a + (Number(b.value) || 0), 0);
            return (
              <section key={s.id} className="min-w-[286px] flex-1 rounded-xl border border-border bg-secondary/35" data-testid={`stage-${s.id}`}>
                <div className="border-b border-border px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em]">{s.label}</p>
                    <span className="rounded-full bg-card px-2 py-0.5 font-mono text-[10px] text-muted-foreground">{items.length}</span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">{brl(total)}</p>
                </div>
                <div className="space-y-2 p-2.5">
                  {items.map((o) => (
                    <article key={o.id} data-testid={`opp-card-${o.id}`}
                      className="rounded-lg border border-border bg-card p-3.5 transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{o.title}</p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">{o.client}</p>
                        </div>
                        <p className="shrink-0 font-mono text-xs font-semibold text-primary">{brl(o.value)}</p>
                      </div>
                      {o.expected_close && <p className="mt-3 text-[11px] text-muted-foreground">Previsão: {o.expected_close}</p>}
                      <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
                        <select value={o.stage} onChange={(e) => moveStage(o, e.target.value)} data-testid={`opp-stage-${o.id}`}
                          className="min-w-0 flex-1 rounded-md border border-input bg-background px-2 py-1.5 text-[11px]">
                          {STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                          <option value="perdido">Perdido</option>
                        </select>
                        {!o.project_id && (
                          <button onClick={() => convert(o)} title="Aprovar e gerar projeto" aria-label="Aprovar e gerar projeto" data-testid={`opp-convert-${o.id}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-primary/30 bg-primary/5 text-primary transition-colors hover:bg-primary/10">
                            <Zap size={13} />
                          </button>
                        )}
                        <button onClick={() => remove("opportunities", o.id)} aria-label="Remover oportunidade" data-testid={`opp-delete-${o.id}`}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive">
                          <Trash2 size={13} />
                        </button>
                      </div>
                      {o.project_id && <p className="mt-2 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">Projeto e cobrança gerados</p>}
                    </article>
                  ))}
                  {items.length === 0 && <p className="py-8 text-center text-xs text-muted-foreground">Nenhuma oportunidade</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {tab === "leads" && (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[760px] text-sm" data-testid="leads-table">
            <thead className="bg-secondary/45">
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                <th className="px-5 py-3 font-semibold">Lead</th>
                <th className="px-5 py-3 font-semibold">Empresa</th>
                <th className="px-5 py-3 font-semibold">Telefone</th>
                <th className="px-5 py-3 font-semibold">Origem</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {filteredLeads.map((l) => (
                <tr key={l.id} className="border-b border-border/70 last:border-0 hover:bg-secondary/30">
                  <td className="px-5 py-3.5 font-semibold">{l.name}</td>
                  <td className="px-5 py-3.5 text-muted-foreground">{l.company || "—"}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">{l.phone || "—"}</td>
                  <td className="px-5 py-3.5 text-muted-foreground">{l.source || "—"}</td>
                  <td className="px-5 py-3.5">
                    <select value={l.status} data-testid={`lead-status-${l.id}`}
                      onChange={async (e) => { try { await http.put(`/leads/${l.id}`, { status: e.target.value }); load(); } catch (err) { toast.error(apiError(err.response?.data?.error)); } }}
                      className="rounded-md border border-input bg-background px-2.5 py-1.5 text-xs">
                      {LEAD_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button onClick={() => remove("leads", l.id)} aria-label="Remover lead" data-testid={`lead-delete-${l.id}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredLeads.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-muted-foreground">Nenhum lead encontrado</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={openOpp} onClose={() => setOpenOpp(false)} title="Nova oportunidade" onSubmit={createOpp} testId="opportunity-modal">
        <Field label="Título" span><input required value={opp.form.title} onChange={opp.set("title")} className={inputCls} data-testid="opp-title-input" /></Field>
        <Field label="Cliente"><input required value={opp.form.client} onChange={opp.set("client")} className={inputCls} data-testid="opp-client-input" /></Field>
        <Field label="Valor (R$)"><input type="number" step="0.01" value={opp.form.value} onChange={opp.set("value")} className={inputCls} data-testid="opp-value-input" /></Field>
        <Field label="Etapa">
          <select value={opp.form.stage} onChange={opp.set("stage")} className={inputCls} data-testid="opp-stage-select">
            {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Previsão de fechamento"><input type="date" value={opp.form.expected_close} onChange={opp.set("expected_close")} className={inputCls} data-testid="opp-date-input" /></Field>
      </Modal>

      <Modal open={openLead} onClose={() => setOpenLead(false)} title="Novo lead" onSubmit={createLead} testId="lead-modal">
        <Field label="Nome"><input required value={lead.form.name} onChange={lead.set("name")} className={inputCls} data-testid="lead-name-input" /></Field>
        <Field label="Empresa"><input value={lead.form.company} onChange={lead.set("company")} className={inputCls} data-testid="lead-company-input" /></Field>
        <Field label="Telefone"><input value={lead.form.phone} onChange={lead.set("phone")} className={inputCls} data-testid="lead-phone-input" /></Field>
        <Field label="Origem"><input value={lead.form.source} onChange={lead.set("source")} className={inputCls} data-testid="lead-source-input" /></Field>
      </Modal>
    </div>
  );
}
