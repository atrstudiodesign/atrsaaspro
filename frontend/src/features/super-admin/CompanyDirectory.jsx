import { useMemo, useState } from "react";
import { Building2, ChevronRight, CreditCard, Search, Users, X } from "lucide-react";
import { companyMemberships, filterCompanies } from "./company-directory.mjs";

const STATUS = { active: "Ativa", trial: "Em teste", past_due: "Em atraso", suspended: "Suspensa", cancelled: "Cancelada" };
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "UTC" });

export default function CompanyDirectory({ companies, memberships, loadState, niches, children }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const visible = useMemo(() => filterCompanies(companies, query, status), [companies, query, status]);
  const selected = visible.find(({ id }) => id === selectedId);
  const counts = useMemo(() => companyMemberships(memberships, selected?.id), [memberships, selected?.id]);
  const total = counts.active + counts.inactive + counts.unknown;
  const subscription = selected?.subscriptions?.[0];
  const periodEnd = subscription?.current_period_end && new Date(subscription.current_period_end);
  const renewal = periodEnd && Number.isFinite(periodEnd.getTime()) ? dateFormat.format(periodEnd) : "Não informada";

  function selectCompany(id) {
    setSelectedId(id);
    requestAnimationFrame(() => {
      const panel = document.getElementById("admin-company-detail");
      panel?.focus({ preventScroll: true });
      if (window.matchMedia("(max-width: 767px)").matches) panel?.scrollIntoView({ block: "nearest" });
    });
  }

  return <section aria-labelledby="admin-directory-title" className="min-w-0 rounded-xl border border-border bg-card">
    <header className="border-b border-border px-4 py-4 sm:px-5">
      <p className="text-xs font-semibold text-primary">Super Admin</p>
      <h2 id="admin-directory-title" className="mt-1 font-display text-lg font-bold">Empresas da plataforma</h2>
      <p className="mt-1 text-xs text-muted-foreground">Busque uma empresa e abra a ficha de plano, situação e acessos.</p>
    </header>
    <div className="grid min-w-0 md:grid-cols-[minmax(12rem,0.8fr)_minmax(0,1.6fr)]">
      <div className="min-w-0 border-b border-border p-3 md:border-b-0 md:border-r">
        <label className="relative block">
          <span className="sr-only">Buscar empresa</span>
          <Search size={15} aria-hidden="true" className="absolute left-3 top-3 text-muted-foreground"/>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar empresa" className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-2 text-sm" data-testid="admin-search-tenants"/>
        </label>
        <label className="mt-2 block text-xs text-muted-foreground">Situação
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-2 text-sm text-foreground">
            <option value="">Todas</option>
            {Object.entries(STATUS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        {loadState === "ready" && <p className="px-1 pt-3 text-xs text-muted-foreground" aria-live="polite">{visible.length} de {companies.length} empresas</p>}
        <ul aria-label="Empresas da plataforma" className="mt-2 max-h-64 space-y-1 overflow-y-auto md:max-h-96">
          {visible.map((company) => <li key={company.id}>
            <button type="button" onClick={() => selectCompany(company.id)} aria-current={selected?.id === company.id ? "true" : undefined} aria-controls="admin-company-detail" className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${selected?.id === company.id ? "border-primary/30 bg-primary/10" : "border-transparent hover:bg-secondary"}`}>
              <span className="min-w-0"><span className="block break-words text-sm font-semibold">{company.name}</span><span className="block text-xs text-muted-foreground">{STATUS[company.status] || "Situação não informada"}</span></span>
              <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted-foreground"/>
            </button>
          </li>)}
        </ul>
      </div>
      <div id="admin-company-detail" tabIndex={-1} role="region" aria-label="Ficha da empresa" className="min-w-0 scroll-mt-20 p-4 focus:outline-none sm:p-5">
        {!selected ? <div className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">
          {loadState === "loading" ? "Carregando empresas…" : loadState === "error" ? "Não foi possível carregar a lista." : visible.length ? "Selecione uma empresa na lista para ver a ficha." : companies.length ? "Nenhuma empresa corresponde à busca e ao filtro." : "Nenhuma empresa cadastrada."}
        </div> : <>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0"><h3 className="break-words font-display text-xl font-bold">{selected.name}</h3><p className="text-sm text-muted-foreground">{niches.find(([id]) => id === selected.niche_code)?.[1] || selected.niche_code || "Nicho não informado"}</p></div>
            <button type="button" aria-label="Fechar ficha" onClick={() => setSelectedId(null)} className="rounded-md border border-border p-2 hover:bg-secondary"><X size={15}/></button>
          </div>
          <dl className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-background p-3"><dt className="flex items-center gap-2 text-xs text-muted-foreground"><Building2 size={15}/> Situação</dt><dd className="mt-2 break-words text-sm font-bold">{STATUS[selected.status] || "Não informada"}</dd></div>
            <div className="rounded-lg border border-border bg-background p-3"><dt className="flex items-center gap-2 text-xs text-muted-foreground"><CreditCard size={15}/> Plano</dt><dd className="mt-2 break-words text-sm font-bold">{subscription?.subscription_plans?.name || "Sem plano informado"}</dd><dd className="mt-1 text-xs text-muted-foreground">Fim do ciclo: {renewal}</dd></div>
          </dl>
          <div className="mt-3 rounded-lg border border-border bg-background p-3">
            <h4 className="flex items-center gap-2 text-sm font-semibold"><Users size={15}/> Vínculos de acesso</h4>
            {loadState !== "ready" ? <p className="mt-2 text-xs text-muted-foreground">Não foi possível atualizar os vínculos.</p> : total === 0 ? <p className="mt-2 text-xs text-muted-foreground">Nenhum vínculo encontrado para esta empresa.</p> : <>
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                <span className="bg-primary" style={{ width: `${counts.active / total * 100}%` }}/>
                <span className="bg-muted-foreground/60" style={{ width: `${counts.inactive / total * 100}%` }}/>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{counts.active} ativos · {counts.inactive} inativos{counts.unknown > 0 ? ` · ${counts.unknown} sem situação` : ""}</p>
            </>}
          </div>
          <div className="mt-4">{children(selected)}</div>
        </>}
      </div>
    </div>
  </section>;
}
