import { PortfolioCurrencyReference } from "@/components/CurrencyReference";
import { useFxQuote } from "@/lib/use-fx-quote";
import { useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import AdegaSubscriptionPanel from "@/features/super-admin/AdegaSubscriptionPanel";
import OsCommandPanel from "@/features/super-admin/OsCommandPanel";

const tabs = "min-h-11 gap-2 px-3 data-[state=active]:ring-1 data-[state=active]:ring-primary";
function BellaMark() {
  // The B path and wordmark colors are from the Bella PDV web header Logo component.
  return <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-950 px-2 py-1">
    <svg aria-hidden="true" viewBox="0 0 100 100" className="h-5 w-5" fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M 20 20 L 50 20 C 70 20 70 45 50 50 C 75 50 75 80 50 80 L 20 80 Z" stroke="#3b82f6"/>
      <path d="M 20 20 L 20 80" stroke="#60a5fa"/>
    </svg>
    <span className="font-display font-semibold tracking-tight"><span className="font-light text-[#60a5fa]">Bella</span><span className="text-slate-200">PDV</span></span>
  </span>;
}
function NotConnected({product}) {
  return <div className="rounded-lg border border-border bg-background p-4" role="status">
    <p className="text-sm font-semibold">{product} · Ainda não conectado</p>
    <p className="mt-1 text-xs text-muted-foreground">Fonte operacional Firebase / Firestore (projeto bellapdv-15ae0). A conta atual não tem acesso confirmado ao projeto; o Supabase Bella separado não é comprovado como fonte da operação ativa. Nenhuma receita ou assinatura foi estimada.</p>
  </div>;
}

export default function CommandCenterProducts({ heading, saasOverview }) {
  const [selected, setSelected] = useState("adega");
  const {quote,status}=useFxQuote(true);
  return <Tabs value={selected} onValueChange={setSelected} className="min-w-0">
    <div className="atr-evidence-panel-heading"><div><span className="atr-evidence-eyebrow">Portfólio de produtos</span>{heading}<p className="mt-1">Selecione um ativo para consultar exclusivamente sua própria fonte de dados. Nenhuma soma entre ativos; cadastro, assinatura e receita conciliada são evidências distintas.</p></div>
    <TabsList aria-label="Sistemas monitorados pelo Command Center" className="h-auto w-full flex-wrap justify-start sm:w-auto">
      <TabsTrigger value="adega" aria-label="Adega Pro" className={tabs}><span className="rounded-md bg-neutral-950 px-2 py-1"><img src="/brands/adega-pro.svg" alt="" width="760" height="170" className="h-6 w-auto max-w-28 object-contain"/></span></TabsTrigger>
      <TabsTrigger value="bella" aria-label="Bella PDV Pro" className={tabs}><BellaMark/></TabsTrigger>
      <TabsTrigger value="atros" aria-label="ATR OS" className={tabs}>ATR OS</TabsTrigger>
      <TabsTrigger value="saas" aria-label="ATR SaaS" className={tabs}>ATR SaaS</TabsTrigger>
    </TabsList>
    </div>
    <TabsContent value="adega" className="mt-3">{selected==="adega"&&<AdegaSubscriptionPanel/>}</TabsContent>
    <TabsContent value="bella" className="mt-3"><NotConnected product="Bella PDV Pro"/></TabsContent>
    <TabsContent value="atros" className="mt-3">{selected==="atros"&&<OsCommandPanel/>}</TabsContent>
    <TabsContent value="saas" className="mt-3">{selected==="saas"&&saasOverview}</TabsContent>
    <div className="mt-4"><PortfolioCurrencyReference quote={quote} status={status}/></div>
  </Tabs>;
}
