import { useEffect, useMemo, useState } from "react";
import { Archive, FileSignature, Plus, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { toast } from "sonner";
import { http, brlFull, apiError } from "@/lib/api";
import { PageHeader } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

const fmtDate = (value) => value ? new Date(String(value).slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR") : "—";

export default function Contratos() {
  const { user } = useAuth();
  const [data, setData] = useState({ contracts: [], proposals: [], rentals: [], billing: null });
  const [archived, setArchived] = useState([]);
  const [showArchived, setShowArchived] = useState(false);

  const load = async () => {
    const results = await Promise.allSettled([
      http.get("/commercial/contracts"),
      http.get("/commercial/proposals"),
      http.get("/rentals"),
      http.get("/billing/status"),
    ]);
    const list = (index) => results[index].status === "fulfilled" && Array.isArray(results[index].value.data) ? results[index].value.data : [];
    setData({
      contracts: list(0),
      proposals: list(1),
      rentals: list(2),
      billing: results[3].status === "fulfilled" ? results[3].value.data : null,
    });
    try {
      const response = await http.get("/commercial/contracts/archived");
      setArchived(Array.isArray(response.data) ? response.data : []);
    } catch (_) {
      setArchived([]);
    }
  };

  useEffect(() => { load(); }, []);

  const versionedProposalIds = useMemo(() => new Set(data.contracts.map((item) => item.proposal_id).filter(Boolean)), [data.contracts]);

  const contracts = useMemo(() => {
    const persisted = data.contracts.map((x) => ({
      ...x,
      rowType: "commercial_contract",
      displayId: x.contract_number,
      type: x.contract_type || "Contrato de prestação de serviços",
      name: x.title,
      client: x.client_name,
      value: Number(x.total || 0),
      date: x.valid_until,
      icon: FileSignature,
      to: "/app/propostas",
    }));

    const legacy = data.proposals
      .filter((x) => ([ "approved", "signed" ].includes(String(x.status).toLowerCase()) || x.signed_at) && !versionedProposalIds.has(x.id))
      .map((x) => ({
        ...x,
        rowType: "legacy_proposal",
        displayId: `PROP-${x.number || String(x.id).slice(0, 8)}`,
        type: "Proposta aprovada — contrato ainda não versionado",
        name: x.title,
        client: x.client_name,
        value: Number(x.total || 0),
        date: x.valid_until,
        icon: FileSignature,
        to: "/app/propostas",
      }));

    const rentals = data.rentals.map((x) => ({
      ...x,
      rowType: "rental",
      displayId: x.contract_number || String(x.id).slice(0, 8).toUpperCase(),
      type: "Contrato de locação",
      name: x.equipment_name || x.contract_number || "Locação",
      client: x.client || "Cliente",
      value: Number(x.total || x.amount || 0),
      date: x.end_date || x.return_due_date,
      icon: Truck,
      to: "/app/locacao",
    }));

    return [...persisted, ...legacy, ...rentals];
  }, [data, versionedProposalIds]);

  const today = new Date().toISOString().slice(0, 10);
  const d30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const expiring = contracts.filter((x) => x.date && String(x.date).slice(0, 10) >= today && String(x.date).slice(0, 10) <= d30);

  const createVersion = async (contract) => {
    try {
      await http.post(`/commercial/contracts/from-proposal/${contract.proposal_id}`);
      await load();
      toast.success("Nova versão do contrato criada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível criar nova versão."));
    }
  };

  const archiveContract = async (contract) => {
    if (!window.confirm(`Arquivar ${contract.contract_number}?`)) return;
    try {
      await http.post(`/commercial/contracts/${contract.id}/archive`);
      await load();
      toast.success("Contrato arquivado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível arquivar o contrato."));
    }
  };

  const restoreContract = async (contract) => {
    try {
      await http.post(`/commercial/contracts/${contract.id}/restore`);
      await load();
      toast.success("Contrato restaurado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível restaurar o contrato."));
    }
  };

  const deleteContract = async (contract) => {
    if (!window.confirm(`Excluir definitivamente o rascunho ${contract.contract_number}?`)) return;
    try {
      await http.delete(`/commercial/contracts/${contract.id}`);
      await load();
      toast.success("Rascunho de contrato excluído");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Contrato assinado deve ser arquivado, não excluído."));
    }
  };

  const documentFor = (contract) => {
    const rows = Array.isArray(contract.items) ? contract.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unit: item.unit_price,
      total: item.total ?? Number(item.quantity || 0) * Number(item.unit_price || 0),
    })) : [];
    return {
      type: contract.contract_type || "CONTRATO DE PRESTAÇÃO DE SERVIÇOS",
      number: contract.contract_number,
      title: contract.title,
      subtitle: `Versão ${contract.version || 1} · documento versionado`,
      company: user?.tenant_name || "ATR Studio",
      issuer: documentIssuerFromUser(user),
      recipient: [
        { label: "Cliente", value: contract.client_name },
        { label: "Contrato", value: contract.contract_number },
        { label: "Versão", value: contract.version || 1 },
        { label: "Pagamento", value: contract.payment_terms || contract.payment_method || "A combinar" },
        { label: "Prazo", value: contract.delivery_days ? `${contract.delivery_days} dias úteis` : "A combinar" },
        { label: "Status", value: contract.status },
      ],
      rows,
      total: contract.total,
      sections: [
        { title: "1. Objeto e escopo", content: contract.scope || "Escopo conforme itens deste contrato." },
        { title: "2. Condições específicas", content: contract.contract_terms || "Condições conforme proposta aprovada." },
        { title: "3. Pagamento", content: contract.payment_terms || contract.payment_method || "A combinar" },
        { title: "4. Prazo e garantia", content: `Prazo: ${contract.delivery_days ? `${contract.delivery_days} dias úteis` : "a combinar"}. Garantia: ${contract.warranty_days ? `${contract.warranty_days} dias` : "conforme escopo"}.` },
        { title: "5. Aceite", content: contract.acceptance_terms || "O aceite confirma ciência e concordância com este instrumento." },
        { title: "6. Observações", content: contract.notes || "Sem observações adicionais." },
      ],
      notes: `Snapshot preservado da proposta original. Criado em ${contract.created_at ? new Date(contract.created_at).toLocaleString("pt-BR") : "data não informada"}.`,
      responsible: user?.name || "Responsável ATR Studio",
      signature: contract.signature_data ? {
        signer_name: contract.signer_name,
        signer_tax_id: contract.signer_tax_id,
        signature_data: contract.signature_data,
        image: contract.signature_data,
        signed_at: contract.signed_at,
      } : null,
      initialMode: "contract",
    };
  };

  const displayed = showArchived
    ? archived.map((x) => ({
        ...x,
        rowType: "commercial_contract",
        displayId: x.contract_number,
        type: x.contract_type || "Contrato de prestação de serviços",
        name: x.title,
        client: x.client_name,
        value: Number(x.total || 0),
        date: x.valid_until,
        icon: FileSignature,
      }))
    : contracts;

  return (
    <div className="rise space-y-6">
      <PageHeader
        title="Contratos & renovações"
        subtitle="Contratos versionados, aceites, PDFs timbrados e histórico preservado por cliente e proposta."
        action={
          <button type="button" onClick={() => setShowArchived((value) => !value)} className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold">
            {showArchived ? <RotateCcw size={15}/> : <Archive size={15}/>}
            {showArchived ? "Ver contratos ativos" : `Arquivados (${archived.length})`}
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Contratos identificados</p><p className="mt-2 font-display text-2xl font-bold">{contracts.length}</p></div>
        <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Próximos 30 dias</p><p className="mt-2 font-display text-2xl font-bold text-primary">{expiring.length}</p></div>
        <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Assinatura SaaS</p><p className="mt-2 font-display text-lg font-bold">{data.billing?.subscription?.status || "Sem assinatura"}</p><p className="mt-1 text-[11px] text-muted-foreground">{data.billing?.subscription?.current_period_end ? "Próximo ciclo " + new Date(data.billing.subscription.current_period_end).toLocaleDateString("pt-BR") : ""}</p></div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {displayed.map((contract) => {
          const Icon = contract.icon || FileSignature;
          const persistent = contract.rowType === "commercial_contract";
          return (
            <div key={`${contract.rowType}-${contract.id}`} className="flex flex-col gap-3 border-b border-border/60 p-4 hover:bg-secondary/20 sm:flex-row sm:items-center">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon size={17}/></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{contract.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">{contract.client} · {contract.type}</p>
                {persistent && <p className="mt-1 font-mono text-[10px] text-primary">{contract.contract_number} · v{contract.version}</p>}
              </div>
              <div className="text-left sm:text-right">
                <p className="font-mono text-xs font-semibold">{brlFull(contract.value)}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">{fmtDate(contract.date)} · {contract.status}</p>
              </div>
              {showArchived && persistent ? (
                <button type="button" onClick={() => restoreContract(contract)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-primary/30 px-3 text-xs font-semibold text-primary"><RotateCcw size={13}/> Restaurar</button>
              ) : persistent ? (
                <div className="flex flex-wrap justify-end gap-1.5">
                  <button type="button" onClick={() => createVersion(contract)} title="Criar nova versão" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-semibold text-muted-foreground hover:text-primary"><Plus size={13}/> Nova versão</button>
                  <RecordActions
                    testIdPrefix={`contract-${contract.id}`}
                    title={contract.title}
                    text={`${contract.client_name} · ${contract.contract_number} · ${brlFull(contract.total)} · ${contract.status}`}
                    onEdit={() => { window.location.href = "/app/propostas"; }}
                    onDelete={!contract.signed_at ? () => deleteContract(contract) : undefined}
                    document={documentFor(contract)}
                  />
                  <button type="button" onClick={() => archiveContract(contract)} title="Arquivar" className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-primary"><Archive size={13}/></button>
                </div>
              ) : (
                <RecordActions
                  testIdPrefix={`contract-${contract.id}`}
                  title={contract.name}
                  text={`${contract.client} · ${contract.type} · ${brlFull(contract.value)} · ${contract.status}`}
                  onEdit={() => { window.location.href = contract.to; }}
                  document={{
                    type: contract.type,
                    number: String(contract.displayId || contract.id).slice(0, 24),
                    title: contract.name,
                    subtitle: contract.type,
                    company: user?.tenant_name || "ATR Studio",
                    issuer: documentIssuerFromUser(user),
                    recipient: [{ label: "Cliente", value: contract.client }, { label: "Status", value: contract.status }, { label: "Vencimento", value: fmtDate(contract.date) }],
                    rows: contract.value ? [{ description: contract.name, quantity: 1, unit: contract.value, total: contract.value }] : [],
                    total: contract.value || null,
                    notes: contract.rowType === "legacy_proposal" ? "Registro legado ainda não convertido em contrato versionado." : "Documento consolidado a partir do registro de origem.",
                    responsible: user?.name || "Responsável",
                  }}
                />
              )}
            </div>
          );
        })}
        {!displayed.length && (
          <div className="p-12 text-center">
            <ShieldCheck size={24} className="mx-auto text-primary"/>
            <p className="mt-3 text-sm text-muted-foreground">{showArchived ? "Nenhum contrato arquivado." : "Nenhum contrato identificado."}</p>
          </div>
        )}
      </div>
    </div>
  );
}
