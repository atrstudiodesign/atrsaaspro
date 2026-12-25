import { Link } from "react-router-dom";
import AgencyOffer from "@/components/AgencyOffer";
import LangSwitcher from "@/components/LangSwitcher";
import { usePublicCopy } from "@/lib/usePublicLang";
import { CheckCircle2, ArrowRight, ShieldCheck } from "lucide-react";

const plans = [
  { title: "Essencial", price: "29,90", code: "starter", summary: "Para organizar a operação inicial.", items: ["CRM e relacionamento", "Projetos e tarefas", "Financeiro", "Atendimento", "Até 2 usuários e 1 empresa*"], featured: false },
  { title: "Profissional", price: "49,90", code: "pro", summary: "Para equipes que precisam integrar processos.", items: ["Todos os módulos do Essencial", "Compras e estoque", "WhatsApp integrado, quando configurado", "Automações, quando habilitadas", "Até 5 usuários e 3 empresas*"], featured: true },
  { title: "Completo", price: "79,90", code: "business", summary: "Para operações com maior amplitude.", items: ["Módulos do nicho habilitados no sistema", "Recursos avançados de automação", "Portal do cliente, quando disponível", "Atendimento prioritário conforme contratação", "Até 10 usuários e 10 empresas*"], featured: false },
];

export default function Pricing() {
  const { t } = usePublicCopy("pricing");
  const viewPlans = plans.map((plan, i) => (t?.plans?.[i] ? { ...plan, ...t.plans[i] } : plan));
  return (
    <div className="min-h-screen bg-[#020d07] text-white">
      <main className="mx-auto max-w-6xl px-5 py-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link to="/" className="text-sm font-bold text-[#caff21]">← ATR SaaS Pro</Link>
          <LangSwitcher />
        </div>
        <p className="mt-12 text-xs font-bold uppercase tracking-[.2em] text-[#caff21]">{t?.eyebrow || "Assinatura mensal"}</p>
        <h1 className="mt-3 text-4xl font-black md:text-5xl">{t?.h1 || "Um plano para cada fase da empresa."}</h1>
        <p className="mt-5 max-w-3xl leading-7 text-white/65">{t?.intro || "Preços mensais em reais. Os recursos efetivos dependem do nicho escolhido, da configuração de cada organização e das permissões de usuário."}</p>
        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          {viewPlans.map((plan) => (
            <article key={plan.code} className={`flex flex-col rounded-2xl border p-7 ${plan.featured ? "border-[#caff21] bg-[#102716]" : "border-white/15 bg-[#091a10]"}`}>
              <h2 className="text-2xl font-black">{plan.title}</h2>
              <p className="mt-2 text-sm text-white/60">{plan.summary}</p>
              <p className="mt-8"><span className="text-sm text-white/55">R$ </span><strong className="text-5xl tracking-tight">{plan.price}</strong><span className="text-white/55"> {t?.perMonth || "/ mês"}</span></p>
              <ul className="mt-8 flex-1 space-y-4">
                {plan.items.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm leading-6 text-white/75"><CheckCircle2 size={18} className="mt-1 shrink-0 text-[#caff21]" />{item}</li>
                ))}
              </ul>
              <Link to="/registrar" className="mt-9 inline-flex items-center justify-center gap-2 rounded-full bg-[#caff21] px-5 py-3 text-sm font-bold text-[#031006]">{t?.createAccount || "Criar conta"} <ArrowRight size={16} /></Link>
            </article>
          ))}
        </div>
        <AgencyOffer surface="pricing" />
        <div className="mt-10 rounded-2xl border border-white/15 bg-[#0b1c10] p-7">
          <h2 className="text-xl font-bold">{t?.conditionsTitle || "Condições comerciais e acesso"}</h2>
          <p className="mt-3 text-sm leading-7 text-white/65">{t?.conditions || "A cobrança é mensal e processada por integração com o Asaas, conforme as formas de pagamento disponíveis no checkout. A liberação das funcionalidades depende da confirmação da assinatura, do nicho da empresa e das permissões atribuídas. Serviços de terceiros, WhatsApp e personalizações podem exigir contratação ou configuração adicional; não estão incluídos automaticamente. Cancelamento, atraso, reembolso e tratamento de dados seguem as condições contratadas e as leis aplicáveis."}</p>
          <p className="mt-4 text-xs leading-6 text-white/45">{t?.footnote || "* Os quantitativos exibidos são os limites registrados no catálogo de planos; a aplicação efetiva de todas as quotas depende de validação técnica da implementação. Nenhum plano garante recursos indisponíveis para o nicho contratado."}</p>
          <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold text-[#caff21]">
            <Link to="/assinaturas">{t?.links?.subscriptions || "Política de assinaturas"} →</Link>
            <Link to="/termos">{t?.links?.terms || "Termos de uso"} →</Link>
            <Link to="/privacidade">{t?.links?.lgpd || "LGPD"} →</Link>
          </div>
        </div>
        <p className="mt-8 flex items-center gap-2 text-xs text-white/55"><ShieldCheck size={15} /> {t?.secureNote || "O pagamento deve ser confirmado em ambiente de checkout seguro, nunca por transferência solicitada fora dos canais oficiais."}</p>
      </main>
    </div>
  );
}
