import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Undo2, Search, Boxes, Truck, Wrench, CircleDollarSign } from "lucide-react";
import { http, brlFull, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";
import { NicheFieldGroup, useNicheFields } from "@/components/NicheFields";

const EQ_STATUS = [
  { id: "disponivel", label: "Disponível" },
  { id: "locado", label: "Locado" },
  { id: "manutencao", label: "Manutenção" },
];

function Kpi({ icon: Icon, label, value, detail, tone = "" }) {
  return <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-muted-foreground">{label}</p><p className={`mt-2 font-display text-xl font-bold tracking-tight ${tone}`}>{value}</p><p className="mt-1 text-[11px] text-muted-foreground">{detail}</p></div><div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/15 bg-primary/5 text-primary"><Icon size={16} /></div></div></div>;
}

const formatDate = (value) => value ? new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR") : "—";

export default function Locacao() {
  const [tab, setTab] = useState("equipamentos");
  const [equipments, setEquipments] = useState([]);
  const [rentals, setRentals] = useState([]);
  const [openEq, setOpenEq] = useState(false);
  const [openRent, setOpenRent] = useState(false);
  const [query, setQuery] = useState("");
  const { fields: equipmentFields, nicheName } = useNicheFields("equipment_fields");
  const e = useForm({ name: "", code: "", daily_rate: "", status: "disponivel", niche_data: {} });
  const r = useForm({ equipment_id: "", client: "", start_date: "", end_date: "", daily_rate: "" });

  const load = async () => {
    try {
      const [equipmentsRes, rentalsRes] = await Promise.all([http.get("/equipments"), http.get("/rentals")]);
      setEquipments(Array.isArray(equipmentsRes.data) ? equipmentsRes.data : []);
      setRentals(Array.isArray(rentalsRes.data) ? rentalsRes.data : []);
    } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível carregar as locações.")); }
  };

  useEffect(() => { load(); }, []);
  const setNicheValue = (key, value) => e.setForm((state) => ({ ...state, niche_data: { ...(state.niche_data || {}), [key]: value } }));
  const equipmentName = (id) => equipments.find((x) => x.id === id)?.name || "—";
  const term = query.trim().toLowerCase();
  const visibleEquipments = !term ? equipments : equipments.filter((x) => `${x.name} ${x.code || ""} ${x.status} ${Object.values(x.niche_data || {}).join(" ")}`.toLowerCase().includes(term));
  const visibleRentals = !term ? rentals : rentals.filter((x) => `${x.client} ${equipmentName(x.equipment_id)} ${x.status}`.toLowerCase().includes(term));
  const available = equipments.filter((x) => x.status === "disponivel").length;
  const rented = equipments.filter((x) => x.status === "locado").length;
  const maintenance = equipments.filter((x) => x.status === "manutencao").length;
  const projected = rentals.filter((x) => x.status !== "devolvido").reduce((sum, x) => {
    const start = new Date(`${x.start_date}T12:00:00`);
    const end = new Date(`${x.end_date}T12:00:00`);
    const days = Math.max(1, Math.floor((end - start) / 86400000) + 1);
    return sum + days * Number(x.daily_rate || 0);
  }, 0);

  const createEq = async (ev) => { ev.preventDefault(); try { await http.post("/equipments", { ...e.form, daily_rate: Number(e.form.daily_rate) || 0 }); setOpenEq(false); e.reset(); await load(); toast.success("Equipamento cadastrado"); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível cadastrar o equipamento.")); } };
  const createRent = async (ev) => { ev.preventDefault(); try { await http.post("/rentals", { ...r.form, daily_rate: Number(r.form.daily_rate) || 0, status: "retirado" }); setOpenRent(false); r.reset(); await load(); toast.success("Locação registrada"); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível registrar a locação.")); } };
  const doReturn = async (x) => { try { const { data } = await http.post(`/rentals/${x.id}/return`); toast.success(data.late_days > 0 ? `Devolvido com ${data.late_days} dia(s) de atraso — multa de ${brlFull(data.fine)}. Cobrança de ${brlFull(data.total)} gerada` : `Devolvido. Cobrança de ${brlFull(data.total)} gerada`); await load(); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível registrar a devolução.")); } };
  const remove = async (path, id) => { try { await http.delete(`/${path}/${id}`); await load(); toast.success("Registro removido"); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível remover o registro.")); } };
  const updateEquipment = async (id, status) => { try { await http.put(`/equipments/${id}`, { status }); setEquipments((current) => current.map((x) => x.id === id ? { ...x, status } : x)); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível atualizar o equipamento.")); } };
  const onSelectEquipment = (ev) => { const id = ev.target.value; const eq = equipments.find((x) => x.id === id); r.setForm((state) => ({ ...state, equipment_id: id, daily_rate: eq ? String(eq.daily_rate) : state.daily_rate })); };

  return <div data-testid="locacao-page" className="rise space-y-6">
    <PageHeader title="Locação" subtitle="Disponibilidade, contratos, devoluções, multas e receita prevista dos equipamentos." action={<div className="flex gap-2"><button onClick={() => setOpenRent(true)} data-testid="new-rental-button" className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-secondary"><Plus size={15} /> Locação</button><button onClick={() => setOpenEq(true)} data-testid="new-equipment-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"><Plus size={15} /> Equipamento</button></div>} />

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Kpi icon={Boxes} label="Disponíveis" value={available} detail={`${equipments.length} equipamentos cadastrados`} /><Kpi icon={Truck} label="Locados" value={rented} detail={`${rentals.filter((x) => x.status !== "devolvido").length} contratos ativos`} /><Kpi icon={Wrench} label="Em manutenção" value={maintenance} detail="Fora da disponibilidade" tone={maintenance ? "text-amber-600 dark:text-amber-400" : ""} /><Kpi icon={CircleDollarSign} label="Receita prevista" value={brlFull(projected)} detail="Contratos ainda não devolvidos" /></div>

    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 md:flex-row md:items-center md:justify-between"><div className="flex gap-1 rounded-md border border-border bg-background p-0.5">{[["equipamentos", "Equipamentos"], ["contratos", "Contratos"]].map(([id, label]) => <button key={id} onClick={() => setTab(id)} data-testid={`rental-tab-${id}`} className={`rounded px-3 py-2 text-xs font-semibold ${tab === id ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>)}</div><div className="relative w-full md:max-w-sm"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(ev) => setQuery(ev.target.value)} placeholder="Buscar equipamento, cliente ou dado do nicho..." data-testid="rental-search" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10" /></div></div>

    {tab === "equipamentos" ? <div className="overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full min-w-[720px] text-sm" data-testid="equipments-table"><thead><tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground"><th className="px-5 py-3 font-semibold">Equipamento</th><th className="px-5 py-3 font-semibold">Código</th><th className="px-5 py-3 text-right font-semibold">Diária</th><th className="px-5 py-3 font-semibold">Situação</th><th className="px-5 py-3" /></tr></thead><tbody>{visibleEquipments.map((x) => <tr key={x.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30"><td className="px-5 py-3.5"><p className="font-medium">{x.name}</p>{equipmentFields.slice(0, 2).filter((field) => x.niche_data?.[field.key]).map((field) => <p key={field.key} className="mt-0.5 text-[10px] text-muted-foreground">{field.label}: {x.niche_data[field.key]}</p>)}</td><td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">{x.code || "—"}</td><td className="px-5 py-3.5 text-right font-mono text-xs font-semibold">{brlFull(x.daily_rate)}</td><td className="px-5 py-3.5"><select value={x.status} data-testid={`equipment-status-${x.id}`} onChange={(ev) => updateEquipment(x.id, ev.target.value)} className="h-8 rounded-md border border-input bg-background px-2 text-xs">{EQ_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></td><td className="px-5 py-3.5 text-right"><button onClick={() => remove("equipments", x.id)} data-testid={`equipment-delete-${x.id}`} className="text-muted-foreground hover:text-destructive"><Trash2 size={15} /></button></td></tr>)}{visibleEquipments.length === 0 && <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-muted-foreground">Nenhum equipamento encontrado.</td></tr>}</tbody></table></div> : <div className="overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full min-w-[900px] text-sm" data-testid="rentals-table"><thead><tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground"><th className="px-5 py-3 font-semibold">Contrato</th><th className="px-5 py-3 font-semibold">Cliente</th><th className="px-5 py-3 font-semibold">Período</th><th className="px-5 py-3 text-right font-semibold">Diária</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Multa / total</th><th className="px-5 py-3" /></tr></thead><tbody>{visibleRentals.map((x) => <tr key={x.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30"><td className="px-5 py-3.5 font-medium">{equipmentName(x.equipment_id)}</td><td className="px-5 py-3.5 text-muted-foreground">{x.client}</td><td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">{formatDate(x.start_date)} → {formatDate(x.end_date)}</td><td className="px-5 py-3.5 text-right font-mono text-xs">{brlFull(x.daily_rate)}</td><td className="px-5 py-3.5"><span className="rounded-md border border-border bg-secondary/40 px-2 py-1 text-[11px] font-medium capitalize">{x.status}</span></td><td className="px-5 py-3.5 text-right font-mono text-xs">{x.status === "devolvido" ? <><span className={Number(x.fine || 0) > 0 ? "text-destructive" : "text-muted-foreground"}>{brlFull(x.fine || 0)}</span>{" / "}<span className="font-semibold">{brlFull(x.total || 0)}</span></> : "—"}</td><td className="px-5 py-3.5"><div className="flex justify-end gap-2">{x.status !== "devolvido" && <button onClick={() => doReturn(x)} data-testid={`rental-return-${x.id}`} title="Registrar devolução" className="flex h-8 w-8 items-center justify-center rounded-md border border-primary/30 text-primary hover:bg-primary/5"><Undo2 size={14} /></button>}<button onClick={() => remove("rentals", x.id)} data-testid={`rental-delete-${x.id}`} className="text-muted-foreground hover:text-destructive"><Trash2 size={15} /></button></div></td></tr>)}{visibleRentals.length === 0 && <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-muted-foreground">Nenhum contrato encontrado.</td></tr>}</tbody></table></div>}

    <Modal open={openEq} onClose={() => setOpenEq(false)} title="Novo equipamento" onSubmit={createEq} testId="equipment-modal"><Field label="Nome" span><input required value={e.form.name} onChange={e.set("name")} className={inputCls} data-testid="equipment-name-input" /></Field><Field label="Código"><input value={e.form.code} onChange={e.set("code")} className={inputCls} data-testid="equipment-code-input" /></Field><Field label="Diária (R$)"><input type="number" min="0" step="0.01" value={e.form.daily_rate} onChange={e.set("daily_rate")} className={inputCls} data-testid="equipment-rate-input" /></Field><NicheFieldGroup fields={equipmentFields} nicheName={nicheName} values={e.form.niche_data} onChange={setNicheValue} prefix="equipment-niche" /></Modal>
    <Modal open={openRent} onClose={() => setOpenRent(false)} title="Nova locação" onSubmit={createRent} testId="rental-modal"><Field label="Equipamento" span><select required value={r.form.equipment_id} onChange={onSelectEquipment} className={inputCls} data-testid="rental-equipment-select"><option value="">Selecione…</option>{equipments.filter((x) => x.status === "disponivel").map((x) => <option key={x.id} value={x.id}>{x.name} — {brlFull(x.daily_rate)}/dia</option>)}</select></Field><Field label="Cliente" span><input required value={r.form.client} onChange={r.set("client")} className={inputCls} data-testid="rental-client-input" /></Field><Field label="Retirada"><input required type="date" value={r.form.start_date} onChange={r.set("start_date")} className={inputCls} data-testid="rental-start-input" /></Field><Field label="Devolução prevista"><input required type="date" min={r.form.start_date || undefined} value={r.form.end_date} onChange={r.set("end_date")} className={inputCls} data-testid="rental-end-input" /></Field><Field label="Diária (R$)" span><input type="number" min="0" step="0.01" value={r.form.daily_rate} onChange={r.set("daily_rate")} className={inputCls} data-testid="rental-rate-input" /></Field></Modal>
  </div>;
}
