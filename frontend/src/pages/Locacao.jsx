import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Undo2 } from "lucide-react";
import { http, brlFull, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";

const EQ_STATUS = [
  { id: "disponivel", label: "Disponível" },
  { id: "locado", label: "Locado" },
  { id: "manutencao", label: "Manutenção" },
];

export default function Locacao() {
  const [tab, setTab] = useState("equipamentos");
  const [equipments, setEquipments] = useState([]);
  const [rentals, setRentals] = useState([]);
  const [openEq, setOpenEq] = useState(false);
  const [openRent, setOpenRent] = useState(false);
  const e = useForm({ name: "", code: "", daily_rate: "", status: "disponivel" });
  const r = useForm({ equipment_id: "", client: "", start_date: "", end_date: "", daily_rate: "" });

  const load = () => {
    http.get("/equipments").then(({ data }) => setEquipments(data));
    http.get("/rentals").then(({ data }) => setRentals(data));
  };
  useEffect(load, []);

  const createEq = async (ev) => {
    ev.preventDefault();
    try {
      await http.post("/equipments", { ...e.form, daily_rate: Number(e.form.daily_rate) || 0 });
      setOpenEq(false);
      e.reset();
      load();
      toast.success("Equipamento cadastrado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const createRent = async (ev) => {
    ev.preventDefault();
    try {
      await http.post("/rentals", { ...r.form, daily_rate: Number(r.form.daily_rate) || 0, status: "retirado" });
      setOpenRent(false);
      r.reset();
      load();
      toast.success("Locação registrada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const doReturn = async (x) => {
    try {
      const { data } = await http.post(`/rentals/${x.id}/return`);
      toast.success(
        data.late_days > 0
          ? `Devolvido com ${data.late_days} dia(s) de atraso — multa de ${brlFull(data.fine)}. Cobrança de ${brlFull(data.total)} gerada`
          : `Devolvido. Cobrança de ${brlFull(data.total)} gerada`
      );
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

  const eqName = (id) => equipments.find((x) => x.id === id)?.name || "—";
  const onSelectEquipment = (ev) => {
    const id = ev.target.value;
    const eq = equipments.find((x) => x.id === id);
    r.setForm((s) => ({ ...s, equipment_id: id, daily_rate: eq ? String(eq.daily_rate) : s.daily_rate }));
  };

  return (
    <div data-testid="locacao-page" className="rise space-y-7">
      <PageHeader
        title="Locação"
        subtitle="Equipamentos, reservas, contratos, devolução, multas e manutenção."
        action={
          <div className="flex gap-2">
            <button onClick={() => setOpenRent(true)} data-testid="new-rental-button"
              className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-secondary">
              <Plus size={15} /> Locação
            </button>
            <button onClick={() => setOpenEq(true)} data-testid="new-equipment-button"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
              <Plus size={15} /> Equipamento
            </button>
          </div>
        }
      />

      <div className="flex gap-1 border-b border-border">
        {[["equipamentos", `Equipamentos (${equipments.length})`], ["contratos", `Contratos (${rentals.length})`]].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} data-testid={`rental-tab-${id}`}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm transition-colors ${
              tab === id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "equipamentos" ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm" data-testid="equipments-table">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Equipamento</th>
                <th className="px-5 py-3 font-medium">Código</th>
                <th className="px-5 py-3 text-right font-medium">Diária</th>
                <th className="px-5 py-3 font-medium">Situação</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {equipments.map((x) => (
                <tr key={x.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/50">
                  <td className="px-5 py-3 font-medium">{x.name}</td>
                  <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{x.code}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs">{brlFull(x.daily_rate)}</td>
                  <td className="px-5 py-3">
                    <select value={x.status} data-testid={`equipment-status-${x.id}`}
                      onChange={async (ev) => { await http.put(`/equipments/${x.id}`, { status: ev.target.value }); load(); }}
                      className="rounded border border-input bg-background px-2 py-1 text-xs">
                      {EQ_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button onClick={() => remove("equipments", x.id)} data-testid={`equipment-delete-${x.id}`}
                      className="text-muted-foreground transition-colors hover:text-destructive">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
              {equipments.length === 0 && (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-xs text-muted-foreground">Nenhum equipamento</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm" data-testid="rentals-table">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Equipamento</th>
                <th className="px-5 py-3 font-medium">Cliente</th>
                <th className="px-5 py-3 font-medium">Período</th>
                <th className="px-5 py-3 text-right font-medium">Diária</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Multa / total</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {rentals.map((x) => (
                <tr key={x.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/50">
                  <td className="px-5 py-3 font-medium">{eqName(x.equipment_id)}</td>
                  <td className="px-5 py-3 text-muted-foreground">{x.client}</td>
                  <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{x.start_date} → {x.end_date}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs">{brlFull(x.daily_rate)}</td>
                  <td className="px-5 py-3 text-muted-foreground">{x.status}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs">
                    {x.status === "devolvido" ? (
                      <>
                        <span className={x.fine > 0 ? "text-destructive" : "text-muted-foreground"}>{brlFull(x.fine || 0)}</span>
                        {" / "}
                        <span className="font-semibold">{brlFull(x.total || 0)}</span>
                      </>
                    ) : "—"}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      {x.status !== "devolvido" && (
                        <button onClick={() => doReturn(x)} data-testid={`rental-return-${x.id}`} title="Registrar devolução"
                          className="rounded border border-primary/40 p-1.5 text-primary transition-colors hover:bg-accent">
                          <Undo2 size={14} />
                        </button>
                      )}
                      <button onClick={() => remove("rentals", x.id)} data-testid={`rental-delete-${x.id}`}
                        className="text-muted-foreground transition-colors hover:text-destructive">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {rentals.length === 0 && (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-xs text-muted-foreground">Nenhum contrato</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={openEq} onClose={() => setOpenEq(false)} title="Novo equipamento" onSubmit={createEq} testId="equipment-modal">
        <Field label="Nome" span><input required value={e.form.name} onChange={e.set("name")} className={inputCls} data-testid="equipment-name-input" /></Field>
        <Field label="Código"><input value={e.form.code} onChange={e.set("code")} className={inputCls} data-testid="equipment-code-input" /></Field>
        <Field label="Diária (R$)"><input type="number" step="0.01" value={e.form.daily_rate} onChange={e.set("daily_rate")} className={inputCls} data-testid="equipment-rate-input" /></Field>
      </Modal>

      <Modal open={openRent} onClose={() => setOpenRent(false)} title="Nova locação" onSubmit={createRent} testId="rental-modal">
        <Field label="Equipamento" span>
          <select required value={r.form.equipment_id} onChange={onSelectEquipment} className={inputCls} data-testid="rental-equipment-select">
            <option value="">Selecione…</option>
            {equipments.filter((x) => x.status !== "manutencao").map((x) => (
              <option key={x.id} value={x.id}>{x.name} — {x.status}</option>
            ))}
          </select>
        </Field>
        <Field label="Cliente" span><input required value={r.form.client} onChange={r.set("client")} className={inputCls} data-testid="rental-client-input" /></Field>
        <Field label="Retirada"><input required type="date" value={r.form.start_date} onChange={r.set("start_date")} className={inputCls} data-testid="rental-start-input" /></Field>
        <Field label="Devolução prevista"><input required type="date" value={r.form.end_date} onChange={r.set("end_date")} className={inputCls} data-testid="rental-end-input" /></Field>
        <Field label="Diária (R$)" span><input type="number" step="0.01" value={r.form.daily_rate} onChange={r.set("daily_rate")} className={inputCls} data-testid="rental-rate-input" /></Field>
      </Modal>
    </div>
  );
}
