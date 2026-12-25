import React from "react";
import { Link } from "react-router-dom";
import LangSwitcher from "@/components/LangSwitcher";
import { usePublicCopy } from "@/lib/usePublicLang";

const cards = [
  ["Organizações separadas", "Cada empresa opera em seu próprio contexto de dados."],
  ["Usuários e papéis", "Permissões definem quais módulos e ações cada pessoa pode utilizar."],
  ["Visão administrativa", "Gestão central para quem possui autorização, sem transformar acesso administrativo em acesso público."],
];

export default function MultiCompany() {
  const { t } = usePublicCopy("multi");
  const viewCards = t?.cards?.length === cards.length ? t.cards : cards;
  return (
    <main className="min-h-screen bg-black text-white px-6 py-16">
      <article className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link to="/" className="text-emerald-400">← ATR SaaS Pro</Link>
          <LangSwitcher />
        </div>
        <p className="text-emerald-400 font-semibold">{t?.eyebrow || "MULTIEMPRESAS"}</p>
        <h1 className="text-5xl font-bold">{t?.h1 || "Gestão centralizada sem misturar dados."}</h1>
        <p className="text-xl text-zinc-300">{t?.intro || "Estruture organizações, equipes, clientes e operações separadamente, mantendo uma experiência única de gestão e controles de acesso por empresa."}</p>
        <div className="grid md:grid-cols-3 gap-4">
          {viewCards.map(([title, description]) => (
            <section key={title} className="border border-emerald-900 bg-zinc-950 rounded-xl p-6">
              <h2 className="font-bold text-xl">{title}</h2>
              <p className="text-zinc-400 mt-2">{description}</p>
            </section>
          ))}
        </div>
        <Link to="/registrar" className="inline-block bg-emerald-400 text-black font-bold px-6 py-3 rounded-lg">{t?.cta || "Criar minha conta"}</Link>
      </article>
    </main>
  );
}
