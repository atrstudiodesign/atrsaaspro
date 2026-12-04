import { useEffect, useState } from "react";
import { Activity, Building2, ClipboardCheck, ClipboardList, Inbox, LayoutDashboard, MapPin, ShoppingBag } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { PageHeader } from "@/components/ui-kit";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import ShopHealthPanel from "@/features/shop-health/ShopHealthPanel";
import ShopDemandsPanel from "@/features/shop-demands/ShopDemandsPanel";
import ShopLocationsPanel from "@/features/shop-locations/ShopLocationsPanel";
import ShopPortfolioPanel from "@/features/shop-portfolio/ShopPortfolioPanel";
import ShopOnboardingPanel from "@/features/shop-onboarding/ShopOnboardingPanel";
import ShopOrdersPanel from "@/features/shop-orders/ShopOrdersPanel";
import ShopCatalogPanel from "@/features/service-catalog/ShopCatalogPanel";
import { catalogOverview, draftOverview, shopAdminAccess } from "@/features/shop-admin/model.mjs";
import { http } from "@/lib/api";

const sections = [
  ["resumo", "Visão geral", LayoutDashboard],
  ["catalogo", "Catálogo", ShoppingBag],
  ["pedidos", "Pedidos", ClipboardList],
  ["onboarding", "Onboarding", ClipboardCheck],
  ["demandas", "Demandas do site", Inbox],
  ["clientes-site", "Clientes do site", Building2],
  ["locais", "Locais", MapPin],
  ["saude", "Saúde da operação", Activity],
];

export default function ATRShopAdmin() {
  const { user } = useAuth();
  return <Workspace key={JSON.stringify([user?.id, user?.tenant_id])} user={user}/>;
}

function Workspace({ user }) {
  const access = shopAdminAccess(user);
  const [params] = useSearchParams();
  const menu = sections.filter(([id]) => (!["pedidos", "onboarding"].includes(id) || access.orders) && (id !== "demandas" || access.demands) && (id !== "clientes-site" || access.portfolio));
  const tab = menu.some(([id]) => id === params.get("secao")) ? params.get("secao") : "resumo";
  if (!access.catalog) return null;
  return <div className="rise space-y-5" data-testid="atr-shop-admin-page">
    <PageHeader title="ATR Shop Admin" subtitle="Operação da loja dentro do ATR SaaS, na empresa selecionada."/>
    <nav aria-label="Seções ATR Shop" className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-2">
      {menu.map(([id, label, Icon]) => <Link key={id} to={id==="resumo"?"/app/atr-shop":`?secao=${id}`} aria-current={tab===id?"page":undefined}
        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${tab===id?"border-primary/30 bg-primary/10 text-primary":"border-transparent hover:bg-secondary"}`}>
        <Icon size={16} aria-hidden="true"/>{label}
      </Link>)}
    </nav>
    {tab==="resumo"&&<Overview ordersAllowed={access.orders}/>}
    {tab==="catalogo"&&<Catalog writable={access.writable}/>}
    {tab==="pedidos"&&<ShopOrdersPanel key={params.get("rascunho") || "pedidos"} writable={access.writable} initiallyExpanded focusDraft={params.get("rascunho")}/>}
    {tab==="onboarding"&&<ShopOnboardingPanel/>}
    {tab==="demandas"&&<ShopDemandsPanel writable={access.demandsWritable}/>}
    {tab==="clientes-site"&&<ShopPortfolioPanel writable={access.portfolioWritable}/>}
    {tab==="locais"&&<ShopLocationsPanel key={String(access.writable)} writable={access.writable}/>}
    {tab==="saude"&&<ShopHealthPanel catalog={access.catalog} orders={access.orders} demands={access.demands} portfolio={access.portfolio}/>}
  </div>;
}

function Overview({ ordersAllowed }) {
  const [catalog, setCatalog] = useState(null);
  const [orders, setOrders] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setCatalog(null);
    setOrders(null);
    const catalogRequest = Promise.all([http.get("/services"), http.get("/shop-catalog")])
      .then(([services, selected]) => catalogOverview(services.data, selected.data))
      .then(value => { if (active) setCatalog(value); });
    const ordersRequest = ordersAllowed
      ? http.get("/shop-orders").then(({data}) => draftOverview(data)).then(value => { if (active) setOrders(value); })
      : Promise.resolve();
    void Promise.allSettled([catalogRequest, ordersRequest]).then(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [ordersAllowed, attempt]);
  const cards = [["Ofertas ativas na seleção", catalog?.active ?? null], ["Ofertas suspensas na seleção", catalog?.paused ?? null]];
  if (ordersAllowed) cards.push(["Rascunhos exibidos (até 50)", orders?.visible ?? null], ["Preparação completa (nesses rascunhos)", orders?.complete ?? null]);
  return <>
    <ModuleOverview title="Operação da loja" loading={loading} cards={cards}
      actionLabel="Ver disponibilidade" description="Dados internos confirmados da empresa ativa. Rascunhos não são vendas."/>
    <div id="module-details" tabIndex={-1} className="atr-module-details-anchor rounded-xl border border-border bg-card p-4">
      <h2 className="font-display font-semibold">Disponibilidade</h2>
      <p className="mt-1 text-sm text-muted-foreground">Catálogo interno, rascunhos e triagem manual de demandas. A importação do histórico da loja, o checkout e os pagamentos ainda não estão disponíveis nesta área.</p>
      {!loading&&(!catalog||(ordersAllowed&&!orders))&&<p role="alert" className="mt-2 text-sm">Parte dos dados não pôde ser confirmada. <button type="button" onClick={()=>setAttempt(x=>x+1)} className="text-primary underline">Atualizar resumo</button></p>}
    </div>
  </>;
}

function Catalog({ writable }) {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setStatus("loading");
    setItems([]);
    void http.get("/services").then(({data}) => {
      if (!Array.isArray(data)) throw new Error("Catálogo não confirmado");
      if (active) { setItems(data); setStatus("ready"); }
    }).catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, [attempt]);
  return <div className="space-y-3">
    {status==="error"&&<p role="alert" className="text-sm">Não foi possível confirmar os serviços. <button type="button" onClick={()=>setAttempt(x=>x+1)} className="text-primary underline">Tentar novamente</button></p>}
    <ShopCatalogPanel items={items} catalogState={status} writable={writable}/>
    <Link to="/app/servicos" className="inline-flex rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-secondary">Gerenciar serviços do SaaS</Link>
  </div>;
}
