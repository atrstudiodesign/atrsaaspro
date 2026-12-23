import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Building2, Check, Wrench, Glasses, PackageOpen, HardHat, BriefcaseBusiness, Megaphone } from "lucide-react";
import LangSwitcher from "@/components/LangSwitcher";
import { usePublicCopy } from "@/lib/usePublicLang";

const icons = [Megaphone, Wrench, Wrench, Glasses, PackageOpen, HardHat, BriefcaseBusiness, Building2];
const sectors = [
  { title: "Agências e marketing", intro: "Da prospecção à margem por cliente, campanha e projeto.", flow: "Lead → briefing → proposta → aprovação → projeto → produção → entrega → cobrança → margem", features: ["CRM e funil comercial", "Briefings e histórico do cliente", "Propostas e contratos", "Projetos, jobs, tarefas e responsáveis", "Calendário de entregas e aprovações", "Custos, horas e rentabilidade por projeto", "Portal do cliente e documentos", "Automações de follow-up e atendimento"] },
  { title: "Serviços técnicos", intro: "Controle comercial, execução em campo, materiais, equipe e financeiro.", flow: "Oportunidade → orçamento → aprovação → agenda → execução → materiais → evidências → cobrança", features: ["CRM e orçamento técnico", "Agenda, visitas e responsáveis", "Checklist de execução", "Materiais e estoque", "Compras e fornecedores", "Documentos e evidências", "Custos e margem por serviço", "Histórico completo do cliente"] },
  { title: "Climatização e manutenção", intro: "Instalações, contratos recorrentes, visitas, equipamentos e manutenção.", flow: "Lead → vistoria → proposta → contrato → instalação/PMOC → visitas → estoque → faturamento", features: ["Cadastro de clientes e unidades", "Equipamentos, capacidades e localização", "Contratos e recorrências", "Visitas e cronograma preventivo", "PMOC e documentação", "Equipe técnica e tarefas", "Peças, estoque e compras", "Custos, cobrança e rentabilidade"] },
  { title: "Óticas e varejo", intro: "Relacionamento, oportunidades, unidades, equipe e indicadores em um ambiente.", flow: "Lead → atendimento → oportunidade → venda → acompanhamento → relacionamento", features: ["CRM por unidade", "Leads e origem de aquisição", "Clientes e histórico", "Tarefas e follow-ups", "Documentos e arquivos", "Equipe e permissões por loja", "Indicadores por operação", "Gestão multiunidade sem cruzar dados"] },
  { title: "Alimentos e distribuição", intro: "Comercial, clientes, estoque, compras, projetos e custos conectados.", flow: "Cliente → oportunidade → pedido/projeto → compra → estoque → execução → custo → financeiro", features: ["CRM e carteira de clientes", "Projetos e demandas comerciais", "Catálogo e itens", "Estoque e movimentações", "Compras e fornecedores", "Custos operacionais", "Financeiro e acompanhamento", "Permissões por equipe e empresa"] },
  { title: "Construção e instalação", intro: "Da proposta ao cronograma, materiais, execução, medição e margem.", flow: "Lead → proposta → contrato → projeto → cronograma → compras → produção → entrega → resultado", features: ["Propostas e contratos", "Projetos e cronogramas", "Tarefas, responsáveis e prazos", "Materiais e requisições", "Compras e recebimentos", "Documentação da execução", "Custos e rentabilidade", "Acompanhamento do cliente"] },
  { title: "Serviços profissionais", intro: "CRM, contratos, projetos, atendimento, documentos e cobrança.", flow: "Lead → diagnóstico → proposta → contrato → projeto → tarefas → entrega → cobrança", features: ["CRM e oportunidades", "Propostas e contratos", "Projetos e tarefas", "Agenda e atendimento", "Arquivos e documentos", "Portal do cliente", "Financeiro e cobrança", "Automação de processos"] },
  { title: "Grupos e operações multiempresa", intro: "Governança central com empresas, unidades, usuários e permissões isoladas.", flow: "Grupo → empresa → unidade → usuário → papel → permissão → operação → auditoria", features: ["Organizações e tenants separados", "Contexto de empresa ativa", "Papéis e permissões granulares", "RLS no acesso aos dados", "Equipe por empresa/unidade", "Indicadores por contexto autorizado", "Trilha de auditoria", "Administração central controlada"] },
];

export default function Solutions() {
  const { t } = usePublicCopy("solutions");
  const viewSectors = sectors.map((sector, i) => ({ ...sector, ...(t?.sectors?.[i] || {}), icon: icons[i] }));
  const cta = t?.cta || "Comece agora →";
  return (
    <main className="min-h-screen bg-[#030706] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5">
          <Link to="/" className="font-black">ATR <span className="text-emerald-400">SaaS Pro</span></Link>
          <div className="flex items-center gap-3">
            <LangSwitcher />
            <Link to="/funcionalidades" className="hidden px-4 py-2 text-sm text-zinc-300 sm:block">{t?.navFeatures || "Funcionalidades"}</Link>
            <Link to="/registrar" className="rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-bold text-black">{cta}</Link>
          </div>
        </div>
      </header>
      <section className="border-b border-white/10 bg-[radial-gradient(circle_at_70%_0%,rgba(16,185,129,.15),transparent_30%)]">
        <div className="mx-auto max-w-7xl px-5 py-20">
          <span className="text-xs font-bold uppercase tracking-[.25em] text-emerald-400">{t?.eyebrow || "Soluções por setor"}</span>
          <h1 className="mt-4 max-w-4xl text-5xl font-black leading-tight md:text-6xl">{t?.h1 || "Funcionalidades robustas para cada tipo de operação."}</h1>
          <p className="mt-5 max-w-3xl text-lg leading-8 text-zinc-400">{t?.intro || "O núcleo é único, mas cada setor combina CRM, propostas, projetos, produção, estoque, compras, financeiro, documentos, equipe, atendimento e automações conforme seu fluxo real."}</p>
        </div>
      </section>
      <div className="mx-auto max-w-7xl space-y-5 px-5 py-16">
        {viewSectors.map(({ icon: Icon, title, intro, flow, features }, idx) => (
          <section key={title} className="overflow-hidden rounded-2xl border border-white/10 bg-[#080d0b]">
            <div className="grid lg:grid-cols-[.75fr_1.25fr]">
              <div className="border-b border-white/10 p-7 lg:border-b-0 lg:border-r">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-400 text-black"><Icon size={21} /></div>
                <div className="mt-5 text-xs font-bold text-emerald-400">0{idx + 1}</div>
                <h2 className="mt-2 text-3xl font-black">{title}</h2>
                <p className="mt-3 leading-7 text-zinc-400">{intro}</p>
                <div className="mt-6 rounded-xl border border-emerald-500/20 bg-black/30 p-4">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">{t?.flowLabel || "Fluxo recomendado"}</div>
                  <p className="mt-2 text-sm leading-6 text-zinc-300">{flow}</p>
                </div>
              </div>
              <div className="p-7">
                <div className="text-xs font-bold uppercase tracking-[.2em] text-zinc-500">{t?.resourcesLabel || "Recursos do setor"}</div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {features.map((f) => (
                    <div key={f} className="flex gap-3 rounded-xl border border-white/10 bg-black/25 p-4 text-sm"><Check size={17} className="shrink-0 text-emerald-400" /><span>{f}</span></div>
                  ))}
                </div>
                <Link to="/registrar" className="mt-6 inline-flex items-center gap-2 font-bold text-emerald-400">{t?.configure || "Configurar minha operação"} <ArrowRight size={16} /></Link>
              </div>
            </div>
          </section>
        ))}
      </div>
      <section className="border-t border-white/10 py-16">
        <div className="mx-auto max-w-7xl px-5">
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/20 p-8 md:flex md:items-center md:justify-between">
            <div>
              <h2 className="text-3xl font-black">{t?.finalTitle || "CRM → Proposta → Projeto → Produção → Custos → Financeiro → Lucro"}</h2>
              <p className="mt-3 text-zinc-400">{t?.finalText || "Um fluxo conectado, adaptado ao setor e ao contexto autorizado de cada empresa."}</p>
            </div>
            <Link to="/registrar" className="mt-6 inline-flex rounded-xl bg-emerald-400 px-7 py-4 font-black text-black md:mt-0">{cta.replace(/\s*→\s*$/, "")}</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
