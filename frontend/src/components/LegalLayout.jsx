import { Link, useLocation } from "react-router-dom";
import { ShieldCheck, ArrowLeft, ArrowRight, AlertTriangle, FileText } from "lucide-react";
import LangSwitcher from "@/components/LangSwitcher";
import { publicCopyFor, usePublicCopy, usePublicLang } from "@/lib/usePublicLang";

export const updated = "17 de outubro de 2026";
const updatedByLang = { en: "October 17, 2026", es: "17 de octubre de 2026" };
// Public legal routes and their translation keys in public-pages-copy.json.
// The Portuguese text stays in each page file; when EN/ES is selected the
// layout swaps in the faithful translation for the current route.
const routeCopyKey = {
  "/seguranca": "security",
  "/termos": "terms",
  "/privacidade": "privacy",
  "/licenca": "license",
  "/assinaturas": "subscriptions",
  "/aviso-legal": "legalNotice",
  "/faq": "faq",
};

export function LegalLayout({ eyebrow, title, description, sections, warning, children }) {
  const { pathname } = useLocation();
  const { lang } = usePublicLang();
  const chrome = publicCopyFor(lang, "legalLayout");
  const page = publicCopyFor(lang, routeCopyKey[pathname]);
  const view = page
    ? { eyebrow: page.eyebrow, title: page.title, description: page.description, sections: page.sections, warning: page.warning }
    : { eyebrow, title, description, sections, warning };
  const updatedNote = chrome
    ? chrome.updatedNote.replace("{date}", updatedByLang[lang] || updated)
    : `Versão informativa atualizada em ${updated}. Condições particulares da contratação prevalecem quando legalmente válidas.`;
  return (
    <div className="min-h-screen bg-[#020b06] text-white">
      <header className="border-b border-white/10 bg-[#06170e]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-bold text-[#caff21]"><ArrowLeft size={17} /> ATR SaaS Pro</Link>
          <div className="flex items-center gap-4">
            <LangSwitcher />
            <Link to="/politicas" className="text-xs text-white/65 hover:text-white">{chrome?.policiesCenter || "Central de políticas"}</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-[#caff21]">{view.eyebrow}</p>
        <h1 className="mt-4 max-w-4xl text-4xl font-black leading-tight tracking-tight md:text-5xl">{view.title}</h1>
        <p className="mt-5 max-w-4xl text-base leading-8 text-white/70">{view.description}</p>
        <p className="mt-4 text-xs text-white/45">{updatedNote}</p>
        {view.warning && (
          <div className="mt-7 flex gap-3 rounded-xl border border-amber-400/25 bg-amber-300/5 p-5 text-sm leading-7 text-amber-100">
            <AlertTriangle className="mt-1 shrink-0" size={18} /><p>{view.warning}</p>
          </div>
        )}
        <div className="mt-10 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
          <nav aria-label={chrome?.onThisPage || "Índice da política"} className="self-start rounded-2xl border border-white/10 bg-[#081a10] p-4 lg:sticky lg:top-6">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[#caff21]">{chrome?.onThisPage || "Nesta página"}</p>
            {view.sections.map((s, i) => (
              <a className="block rounded-lg px-2 py-2 text-xs leading-5 text-white/65 hover:bg-white/5 hover:text-white" key={s.title} href={`#item-${i + 1}`}>{i + 1}. {s.title}</a>
            ))}
          </nav>
          <article className="space-y-4">
            {view.sections.map((s, i) => (
              <section id={`item-${i + 1}`} key={s.title} className="scroll-mt-6 rounded-2xl border border-white/10 bg-[#081a10] p-5 md:p-7">
                <h2 className="text-xl font-black tracking-tight md:text-2xl">{i + 1}. {s.title}</h2>
                {s.paragraphs.map((p, j) => <p key={j} className="mt-4 text-sm leading-7 text-white/70">{p}</p>)}
              </section>
            ))}
            {children}
          </article>
        </div>
        <div className="mt-10 flex flex-wrap gap-3 border-t border-white/10 pt-8">
          <Link className="inline-flex items-center gap-2 rounded-full bg-[#caff21] px-5 py-3 text-sm font-bold text-[#061006]" to="/politicas">{chrome?.allPolicies || "Todas as políticas"} <ArrowRight size={16} /></Link>
          <Link className="rounded-full border border-white/25 px-5 py-3 text-sm" to="/faq">{chrome?.detailedFaq || "FAQ detalhado"}</Link>
        </div>
      </main>
    </div>
  );
}

export const policies = [
  { to: "/termos", label: "Termos de Uso", description: "Regras de utilização, obrigações e limitações legais." },
  { to: "/licenca", label: "Licença de Uso", description: "Permissão de acesso, propriedade intelectual e restrições." },
  { to: "/assinaturas", label: "Política de Assinaturas", description: "Cobrança, renovação, inadimplência e cancelamento." },
  { to: "/privacidade", label: "Privacidade e LGPD", description: "Tratamento de dados, direitos e responsabilidades." },
  { to: "/seguranca", label: "Segurança da Informação", description: "Arquitetura, controles e boas práticas." },
  { to: "/aviso-legal", label: "Aviso Legal", description: "Informações, ressalvas e responsabilidade." },
  { to: "/faq", label: "FAQ detalhado", description: "Perguntas e respostas sobre uso, segurança e cobrança." },
];

export function PolicyIndex() {
  const { t: chrome } = usePublicCopy("legalLayout");
  const index = chrome?.policyIndex;
  const items = policies.map((p, i) => (chrome?.policies?.[i] ? { ...p, ...chrome.policies[i] } : p));
  return (
    <div className="min-h-screen bg-[#020b06] px-5 py-14 text-white">
      <main className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link to="/" className="text-sm font-bold text-[#caff21]">← ATR SaaS Pro</Link>
          <LangSwitcher />
        </div>
        <p className="mt-10 text-xs font-bold uppercase tracking-widest text-[#caff21]">{index?.eyebrow || "Transparência"}</p>
        <h1 className="mt-3 text-4xl font-black md:text-5xl">{index?.title || "Central de políticas"}</h1>
        <p className="mt-5 max-w-3xl text-white/65">{index?.intro || "Consulte as regras de uso, licença, condições comerciais, proteção de dados e informações sobre segurança da plataforma. Leia também as condições particulares apresentadas durante a contratação."}</p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((p) => (
            <Link to={p.to} key={p.to} className="rounded-2xl border border-white/10 bg-[#091c10] p-6 transition hover:border-[#caff21]/50">
              <FileText className="text-[#caff21]" />
              <h2 className="mt-4 text-lg font-bold">{p.label}</h2>
              <p className="mt-2 text-sm leading-6 text-white/60">{p.description}</p>
              <span className="mt-5 inline-flex items-center gap-1 text-sm text-[#caff21]">{index?.consult || "Consultar"} <ArrowRight size={15} /></span>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-xs leading-6 text-white/45">
          <ShieldCheck className="mr-1 inline" size={14} /> {index?.note || "Esta central apresenta informações gerais. É necessária revisão jurídica e operacional antes de tratar cláusulas como instrumento contratual definitivo."}
        </p>
      </main>
    </div>
  );
}
