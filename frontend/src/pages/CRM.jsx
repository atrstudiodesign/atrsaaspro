import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Zap } from "lucide-react";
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

export default function CRM() {
  const [tab, setTab] = useState("pipeline");
  const [opps, setOpps] = useState([]);
  const [leads, setLeads] = useState([]);
  const [openOpp, setOpenOpp] = useState(false);
  const [openLead, setOpenLead] = useState(false);
  const opp = useForm({ title: "", client: "", value: "", stage: "oportunidade", expected_close: "" });
  const lead = useForm({ name: "", company: "", phone: "", source: "Site", status: "novo" });

  const load = () => {
    http.get("/opportunities").then(({ data }) => setOpps(data));
    http.get("/leads").then(({ data }) => setLeads(data));
  };
  useEffect(load, []);

  const createOpp = async (e) => {
    e.preventDefault();
    try {
      await http.post("/opportunities", { ...opp.form, value: Number(opp.form.value) || 0 });
      setOpenOpp(false);
      opp.reset();
      load();
      toast.success("Oportunidade criada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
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
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const moveStage = async (o, stage) => {
    await http.put(`/opportunities/${o.id}`, { stage });
    load();
  };

  const convert = async (o) => {
    try {
      const { data } = await http.post(`/opportunities/${o.id}/convert`);
      toast.success(`Projeto criado com ${data.tasks_created} tarefas e cobrança gerada`);
      load();
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const remove = async (path, id) => {
    await http.delete(`/${path}/${id}`);
    load();
    toast.success("Removido");
  };

  return (
    <div data-testid="crm-page" className="rise space-y-7">
      <PageHeader
        title="CRM"
        subtitle="Lead → contato → oportunidade → proposta → venda."
        action={
          <div className="flex gap-2">
            <button onClick={() => setOpenLead(true)} data-testid="new-lead-button"
              className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-secondary">
              <Plus size={15} /> Lead
            </button>
            <button onClick={() => setOpenOpp(true)} data-testid="new-opportunity-button"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
              <Plus size={15} /> Oportunidade
            </button>
          </div>
        }
      />

      <div className="flex gap-1 border-b border-border">
        {[["pipeline", "Pipeline"], ["leads", `Leads (${leads.length})`]].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} data-testid={`crm-tab-${id}`}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm transition-colors ${
              tab === id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "pipeline" && (
        <div className="flex gap-4 overflow-x-auto pb-4" data-testid="crm-pipeline">
          {STAGES.map((s) => {
            const items = opps.filter((o) => o.stage === s.id);
            const total = items.reduce((a, b) => a + (b.value || 0), 0);
            return (
              <div key={s.id} className="min-w-[270px] flex-1 rounded-lg border border-border bg-card/60" data-testid={`stage-${s.id}`}>
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wide">{s.label}</p>
                  <span className="font-mono text-[11px] text-muted-foreground">{brl(total)}</span>
                </div>
                <div className="space-y-2 p-3">
                  {items.map((o) => (
                    <div key={o.id} data-testid={`opp-card-${o.id}`}
                      className="rounded-md border border-border bg-card p-3 transition-transform hover:-translate-y-0.5">
                      <p className="text-sm font-medium leading-snug">{o.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{o.client}</p>
                      <p className="mt-2 font-mono text-xs font-semibold text-primary">{brl(o.value)}</p>
                      <div className="mt-3 flex items-center gap-2">
                        <select value={o.stage} onChange={(e) => moveStage(o, e.target.value)} data-testid={`opp-stage-${o.id}`}
                          className="flex-1 rounded border border-input bg-background px-2 py-1 text-[11px]">
                          {STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                          <option value="perdido">Perdido</option>
                        </select>
                        {!o.project_id && (
                          <button onClick={() => convert(o)} title="Aprovar e gerar projeto" data-testid={`opp-convert-${o.id}`}
                            className="rounded border border-primary/40 p-1.5 text-primary transition-colors hover:bg-accent">
                            <Zap size={13} />
                          </button>
                        )}
                        <button onClick={() => remove("opportunities", o.id)} data-testid={`opp-delete-${o.id}`}
                          className="rounded border border-border p-1.5 text-muted-foreground transition-colors hover:text-destructive">
                          <Trash2 size={13} />
                        </button>
                      </div>
                      {o.project_id && <p className="mt-2 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">Projeto gerado</p>}
                    </div>
                  ))}
                  {items.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">Vazio</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "leads" && (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm" data-testid="leads-table">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Nome</th>
                <th className="px-5 py-3 font-medium">Empresa</th>
                <th className="px-5 py-3 font-medium">Telefone</th>
                <th className="px-5 py-3 font-medium">Origem</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/50">
                  <td className="px-5 py-3 font-medium">{l.name}</td>
                  <td className="px-5 py-3 text-muted-foreground">{l.company}</td>
                  <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{l.phone}</td>
                  <td className="px-5 py-3 text-muted-foreground">{l.source}</td>
                  <td className="px-5 py-3">
                    <select value={l.status} data-testid={`lead-status-${l.id}`}
                      onChange={async (e) => { await http.put(`/leads/${l.id}`, { status: e.target.value }); load(); }}
                      className="rounded border border-input bg-background px-2 py-1 text-xs">
                      {LEAD_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button onClick={() => remove("leads", l.id)} data-testid={`lead-delete-${l.id}`}
                      className="text-muted-foreground transition-colors hover:text-destructive">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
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
