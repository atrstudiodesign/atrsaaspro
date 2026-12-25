import React from "react";
import { Link } from "react-router-dom";
import LangSwitcher from "@/components/LangSwitcher";
import { usePublicCopy } from "@/lib/usePublicLang";

const items = ["Dashboard executivo", "CRM e oportunidades", "Propostas e contratos", "Projetos e tarefas", "Produção e kanban", "Estoque e movimentações", "Compras e aprovações", "Financeiro e rentabilidade", "Documentos", "Clientes e portal", "Equipe e permissões", "Automações e WhatsApp"];

export default function Features() {
  const { t } = usePublicCopy("features");
  const viewItems = t?.items?.length === items.length ? t.items : items;
  return (
    <main className="min-h-screen bg-black text-white px-6 py-16">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link to="/" className="text-emerald-400">← ATR SaaS Pro</Link>
          <LangSwitcher />
        </div>
        <p className="text-emerald-400 font-semibold mt-12">{t?.eyebrow || "PLATAFORMA COMPLETA"}</p>
        <h1 className="text-5xl font-bold">{t?.h1 || "Da oportunidade ao resultado financeiro."}</h1>
        <p className="text-xl text-zinc-400 max-w-3xl mt-4">{t?.intro || "Centralize dados, processos e decisões em módulos conectados, mantendo permissões adequadas para cada equipe."}</p>
        <div className="grid md:grid-cols-3 gap-4 mt-10">
          {viewItems.map((x, i) => (
            <section key={x} className="border border-zinc-800 rounded-xl p-6 bg-zinc-950">
              <span className="text-emerald-400 text-sm">{String(i + 1).padStart(2, "0")}</span>
              <h2 className="font-bold text-xl mt-2">{x}</h2>
            </section>
          ))}
        </div>
        <Link to="/registrar" className="inline-block mt-10 bg-emerald-400 text-black font-bold px-6 py-3 rounded-lg">{t?.cta || "Comece agora"}</Link>
      </div>
    </main>
  );
}
