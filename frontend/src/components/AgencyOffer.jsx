import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, Calculator, Compass } from "lucide-react";
import { agencyOfferItems, agencyOfferVisible } from "@/features/agency-pilot/offer.mjs";
import { usePublicCopy } from "@/lib/usePublicLang";

const icons = [BarChart3, Calculator, Compass];

export default function AgencyOffer({ surface }) {
  const { t } = usePublicCopy("agency");
  if (!agencyOfferVisible(process.env.REACT_APP_SHOW_AGENCY_OFFER)) return null;
  const pricing = surface === "pricing";
  const items = agencyOfferItems.map((item, i) => (t?.items?.[i] ? { ...item, ...t.items[i] } : item));

  return (
    <section id="gestao-da-agencia" aria-labelledby="agency-offer-heading" className={pricing
      ? "mt-10 scroll-mt-24"
      : "mx-auto max-w-[1440px] scroll-mt-24 px-5 py-16 lg:px-10"}>
      <div className="rounded-3xl border border-[#7da529]/45 bg-gradient-to-br from-[#153822] via-[#0a2014] to-[#05130c] p-6 sm:p-9">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-[#caff21]/40 px-3 py-1 text-xs font-bold text-[#caff21]">{t?.badge1 || "Módulo premium"}</span>
          <span className="rounded-full border border-white/25 px-3 py-1 text-xs font-bold text-white/85">{t?.badge2 || "Em homologação"}</span>
        </div>
        <h2 id="agency-offer-heading" className="mt-4 text-3xl font-black tracking-tight">{t?.title || "Gestão da Agência"}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-white/80 sm:text-base">
          {t?.intro || "Da previsão comercial à revisão da proposta. Conheça o escopo em validação para equipes que querem precificar com clareza."}
        </p>
        <ul className="mt-6 grid gap-3 md:grid-cols-3">
          {items.map(({ title, description }, index) => {
            const Icon = icons[index];
            return (
              <li key={title} className="min-w-0 rounded-2xl border border-white/15 bg-black/20 p-4">
                <Icon aria-hidden="true" size={20} className="text-[#caff21]" />
                <h3 className="mt-3 text-sm font-bold">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-white/75">{description}</p>
              </li>
            );
          })}
        </ul>
        <p className="mt-6 max-w-2xl text-sm leading-6 text-white/80">
          {t?.note || "Ainda não disponível para contratação. A modalidade de acesso e as condições comerciais serão informadas após a homologação. Nenhum plano atual é alterado."}
        </p>
        {!pricing && (
          <Link to="/planos" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#caff21] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">
            {t?.seePlans || "Ver planos disponíveis hoje"} <ArrowRight aria-hidden="true" size={16} />
          </Link>
        )}
      </div>
    </section>
  );
}
