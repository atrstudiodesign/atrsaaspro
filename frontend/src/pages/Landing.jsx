import { Link } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight, Menu, X, CheckCircle2, Play, ShieldCheck, LayoutDashboard,
  Users, FolderKanban, Boxes, ShoppingCart, Wallet, BarChart3, Building2,
  ChevronDown, Globe2, MessageCircle, Sparkles, TrendingUp, ClipboardList,
} from "lucide-react";
import { AtrLogo } from "@/components/Brand";
import ActivationCampaign from "@/components/ActivationCampaign";
import AgencyOffer from "@/components/AgencyOffer";

/*
 * Landing pública do ATR SaaS Pro.
 * Escopo intencional: somente esta página pública do frontend.
 * Nenhuma rota, autenticação, permissão, admin ou backend é alterado aqui;
 * os links existentes de login/cadastro/planos são apenas preservados.
 */

const BASE_PRICE_BRL = 29.9;
const FALLBACK_RATES = { USD: 5.6807, EUR: 6.0664 }; // PTAX 18/12/2026
const WHATSAPP_NUMBER = "5511939026928";

const COPY = {
  "pt-BR": {
    nav: ["Soluções", "Recursos", "Preço", "Dúvidas"],
    login: "Entrar", start: "Começar agora", plans: "Planos",
    eyebrow: "ATR SAAS PRO · GESTÃO EMPRESARIAL",
    h1a: "Seu negócio", h1b: "mais organizado,", h1c: "produtivo e lucrativo.",
    hero: "CRM, vendas, estoque, financeiro, projetos, compras e multiempresa. Tudo em um só lugar para você focar no crescimento do seu negócio.",
    seeFeatures: "Ver recursos", free30: "30 dias grátis",
    initialPrice: "preço inicial para novos clientes", loyalty: "com fidelidade de 12 meses",
    month: "/mês", want: "EU QUERO",
    checks: ["Gestão integrada", "Acesso pelo navegador", "Perfis e permissões"],
    demo: "Interface demonstrativa com dados ilustrativos",
    kpis: ["Vendas do mês", "Clientes ativos", "Tarefas concluídas", "Fluxo previsto"],
    marquee: ["CRM", "Vendas", "Estoque", "Financeiro", "Projetos e tarefas", "Compras", "Multiempresa"],
    whyEyebrow: "Por que escolher?", whyTitle: "Mais controle. Mais resultados.",
    whyText: "Uma plataforma para simplificar a gestão da sua empresa e conectar equipe, informações e processos — sem planilhas soltas e sem retrabalho.",
    allSolutions: "Conheça todas as soluções",
    benefits: [
      ["Tudo em um só lugar", "Centralize clientes, projetos, materiais e finanças."],
      ["Acesso de qualquer lugar", "Plataforma web adaptada ao celular e ao computador."],
      ["Controle de acesso", "Autenticação e permissões conforme cada perfil."],
      ["Operação organizada", "Acompanhe responsabilidades e etapas em cada fluxo."],
      ["Indicadores claros", "Visualize o andamento da sua operação."],
      ["Atendimento organizado", "Organize contatos e demandas dos seus clientes."],
    ],
    solEyebrow: "Soluções completas", solTitle: "Tudo que sua empresa precisa.",
    allFeatures: "Ver todas as funcionalidades",
    features: [
      ["CRM e Vendas", "Leads, clientes, oportunidades e propostas conectados."],
      ["Estoque", "Materiais, saldos e movimentações sob controle."],
      ["Financeiro", "Contas, lançamentos e indicadores em um só lugar."],
      ["Projetos e Tarefas", "Organize entregas, equipes, etapas e prazos."],
      ["Compras", "Solicitações, aprovações e pedidos organizados."],
      ["Multiempresa", "Gerencie organizações em contextos separados."],
      ["Relatórios", "Informações da operação para apoiar decisões."],
    ],
    howEyebrow: "Como funciona", howTitle: "Do contato à entrega, em três passos.",
    steps: [
      ["Conquiste e organize clientes", "Registre contatos, acompanhe oportunidades e prepare propostas com informações centralizadas."],
      ["Planeje e execute o trabalho", "Distribua responsabilidades, organize etapas e acompanhe entregas em projetos e tarefas."],
      ["Acompanhe sua operação", "Consulte indicadores e informações financeiras para orientar a gestão do negócio."],
    ],
    priceEyebrow: "Preço inicial", priceTitle: "Comece pagando pouco. Cresça com o sistema inteiro.",
    priceText: "Preço inicial para novos clientes, com fidelidade de 12 meses e 30 dias grátis para conhecer a plataforma.",
    priceIncludes: ["CRM, vendas e propostas", "Estoque, compras e financeiro", "Projetos, tarefas e relatórios", "Multiempresa e permissões por perfil"],
    currencyNote: "Conversão aproximada",
    rateFallback: "PTAX Banco Central · 18/12/2026",
    rateLive: "Cotação atualizada via AwesomeAPI",
    faqEyebrow: "Perguntas frequentes", faqTitle: "Dúvidas sobre a plataforma?",
    faq: [
      ["Preciso instalar alguma coisa?", "Não. O sistema pode ser acessado pelo navegador em dispositivos compatíveis."],
      ["Posso usar no celular?", "Sim. A interface web se adapta a diferentes tamanhos de tela."],
      ["Como funciona o preço inicial?", "R$29,90/mês para novos clientes, com fidelidade de 12 meses e 30 dias grátis. Valores em euro e dólar são conversões aproximadas do preço em reais."],
      ["Quais módulos estão disponíveis?", "CRM, propostas, projetos, tarefas, produção, estoque, compras, financeiro e outros recursos. A disponibilidade pode variar conforme seu acesso."],
      ["Posso gerenciar mais de uma empresa?", "Sim. A plataforma possui estrutura multiempresa com permissões e separação de contextos."],
    ],
    finalTitle: "Sua empresa merece uma gestão mais inteligente.",
    finalText: "Teste por 30 dias grátis ou fale agora no WhatsApp e feche pelo preço inicial.",
    footerText: "Plataforma de gestão integrada, com transparência sobre segurança, dados e condições de utilização.",
    meetAtr: "Conheça a ATR Studio",
    footerCols: [
      ["Plataforma", [["Funcionalidades", "/funcionalidades"], ["Segmentos", "/solucoes"], ["Multiempresa", "/multiempresas"], ["Segurança e banco de dados", "/seguranca"], ["Planos e preços", "/planos"]]],
      ["Políticas e legislação", [["Central de políticas", "/politicas"], ["Termos de uso", "/termos"], ["Licença de uso", "/licenca"], ["Política de assinaturas", "/assinaturas"], ["Privacidade e LGPD", "/privacidade"], ["Aviso legal", "/aviso-legal"]]],
      ["Suporte e acesso", [["FAQ detalhado", "/faq"], ["Área do cliente", "/login"], ["Criar conta", "/registrar"]]],
    ],
    rights: "Todos os direitos reservados.", policies: "Políticas e transparência",
    developed: "Desenvolvido por ATR Studio",
    waMessage: (price) => `EU QUERO o ATR SaaS Pro por ${price}/mês com fidelidade de 12 meses e 30 dias grátis`,
  },
  en: {
    nav: ["Solutions", "Features", "Pricing", "FAQ"],
    login: "Sign in", start: "Start now", plans: "Plans",
    eyebrow: "ATR SAAS PRO · BUSINESS MANAGEMENT",
    h1a: "Your business,", h1b: "more organized,", h1c: "productive and profitable.",
    hero: "CRM, sales, inventory, finance, projects, purchasing and multi-company management. Everything in one place so you can focus on growing your business.",
    seeFeatures: "See features", free30: "30 days free",
    initialPrice: "introductory price for new customers", loyalty: "with a 12-month commitment",
    month: "/month", want: "I WANT IT",
    checks: ["Integrated management", "Browser access", "Profiles and permissions"],
    demo: "Demo interface with illustrative data",
    kpis: ["Monthly sales", "Active customers", "Tasks completed", "Forecast cash flow"],
    marquee: ["CRM", "Sales", "Inventory", "Finance", "Projects & tasks", "Purchasing", "Multi-company"],
    whyEyebrow: "Why choose it?", whyTitle: "More control. Better results.",
    whyText: "One platform to simplify how you run your company and connect your team, information and processes — no scattered spreadsheets, no rework.",
    allSolutions: "Explore all solutions",
    benefits: [
      ["Everything in one place", "Centralize customers, projects, materials and finances."],
      ["Access from anywhere", "A web platform that adapts to phone and computer."],
      ["Access control", "Authentication and permissions for every profile."],
      ["Organized operations", "Track responsibilities and stages in every workflow."],
      ["Clear indicators", "See how your operation is performing."],
      ["Organized support", "Organize customer contacts and requests."],
    ],
    solEyebrow: "Complete solutions", solTitle: "Everything your company needs.",
    allFeatures: "See all features",
    features: [
      ["CRM & Sales", "Leads, customers, opportunities and proposals connected."],
      ["Inventory", "Materials, balances and movements under control."],
      ["Finance", "Accounts, entries and indicators in one place."],
      ["Projects & Tasks", "Organize deliverables, teams, stages and deadlines."],
      ["Purchasing", "Requests, approvals and orders organized."],
      ["Multi-company", "Manage organizations in separate contexts."],
      ["Reports", "Operational information to support decisions."],
    ],
    howEyebrow: "How it works", howTitle: "From first contact to delivery, in three steps.",
    steps: [
      ["Win and organize customers", "Record contacts, track opportunities and prepare proposals with centralized information."],
      ["Plan and execute the work", "Assign responsibilities, organize stages and track deliverables in projects and tasks."],
      ["Track your operation", "Check indicators and financial information to guide your business."],
    ],
    priceEyebrow: "Introductory price", priceTitle: "Start for less. Grow with the full system.",
    priceText: "Introductory price for new customers, with a 12-month commitment and 30 free days to explore the platform.",
    priceIncludes: ["CRM, sales and proposals", "Inventory, purchasing and finance", "Projects, tasks and reports", "Multi-company and profile permissions"],
    currencyNote: "Approximate conversion",
    rateFallback: "Central Bank PTAX · Dec 18, 2026",
    rateLive: "Exchange rate updated via AwesomeAPI",
    faqEyebrow: "Frequently asked questions", faqTitle: "Questions about the platform?",
    faq: [
      ["Do I need to install anything?", "No. The system runs in your browser on compatible devices."],
      ["Can I use it on my phone?", "Yes. The web interface adapts to different screen sizes."],
      ["How does the introductory price work?", "R$29.90/month for new customers, with a 12-month commitment and 30 free days. Euro and dollar amounts are approximate conversions of the real-denominated price."],
      ["Which modules are available?", "CRM, proposals, projects, tasks, production, inventory, purchasing, finance and more. Availability may vary by access level."],
      ["Can I manage more than one company?", "Yes. The platform supports multiple companies with permissions and separated contexts."],
    ],
    finalTitle: "Your company deserves smarter management.",
    finalText: "Try it free for 30 days or message us on WhatsApp now and lock in the introductory price.",
    footerText: "An integrated management platform, transparent about security, data and terms of use.",
    meetAtr: "Meet ATR Studio",
    footerCols: [
      ["Platform", [["Features", "/funcionalidades"], ["Segments", "/solucoes"], ["Multi-company", "/multiempresas"], ["Security & database", "/seguranca"], ["Plans & pricing", "/planos"]]],
      ["Policies & legal", [["Policy center", "/politicas"], ["Terms of use", "/termos"], ["License", "/licenca"], ["Subscription policy", "/assinaturas"], ["Privacy & LGPD", "/privacidade"], ["Legal notice", "/aviso-legal"]]],
      ["Support & access", [["Detailed FAQ", "/faq"], ["Customer area", "/login"], ["Create account", "/registrar"]]],
    ],
    rights: "All rights reserved.", policies: "Policies & transparency",
    developed: "Developed by ATR Studio",
    waMessage: (price) => `I WANT ATR SaaS Pro for ${price}/month with a 12-month commitment and 30 days free`,
  },
  es: {
    nav: ["Soluciones", "Recursos", "Precio", "Dudas"],
    login: "Entrar", start: "Empezar ahora", plans: "Planes",
    eyebrow: "ATR SAAS PRO · GESTIÓN EMPRESARIAL",
    h1a: "Tu negocio,", h1b: "más organizado,", h1c: "productivo y rentable.",
    hero: "CRM, ventas, inventario, finanzas, proyectos, compras y multiempresa. Todo en un solo lugar para que te concentres en hacer crecer tu negocio.",
    seeFeatures: "Ver recursos", free30: "30 días gratis",
    initialPrice: "precio inicial para nuevos clientes", loyalty: "con compromiso de 12 meses",
    month: "/mes", want: "LO QUIERO",
    checks: ["Gestión integrada", "Acceso desde el navegador", "Perfiles y permisos"],
    demo: "Interfaz de demostración con datos ilustrativos",
    kpis: ["Ventas del mes", "Clientes activos", "Tareas completadas", "Flujo previsto"],
    marquee: ["CRM", "Ventas", "Inventario", "Finanzas", "Proyectos y tareas", "Compras", "Multiempresa"],
    whyEyebrow: "¿Por qué elegirlo?", whyTitle: "Más control. Mejores resultados.",
    whyText: "Una plataforma para simplificar la gestión de tu empresa y conectar equipo, información y procesos, sin hojas sueltas ni retrabajo.",
    allSolutions: "Conoce todas las soluciones",
    benefits: [
      ["Todo en un solo lugar", "Centraliza clientes, proyectos, materiales y finanzas."],
      ["Acceso desde cualquier lugar", "Plataforma web adaptada al celular y la computadora."],
      ["Control de acceso", "Autenticación y permisos según cada perfil."],
      ["Operación organizada", "Sigue responsabilidades y etapas en cada flujo."],
      ["Indicadores claros", "Visualiza el avance de tu operación."],
      ["Atención organizada", "Organiza contactos y demandas de tus clientes."],
    ],
    solEyebrow: "Soluciones completas", solTitle: "Todo lo que tu empresa necesita.",
    allFeatures: "Ver todas las funcionalidades",
    features: [
      ["CRM y Ventas", "Leads, clientes, oportunidades y propuestas conectados."],
      ["Inventario", "Materiales, saldos y movimientos bajo control."],
      ["Finanzas", "Cuentas, registros e indicadores en un solo lugar."],
      ["Proyectos y Tareas", "Organiza entregas, equipos, etapas y plazos."],
      ["Compras", "Solicitudes, aprobaciones y pedidos organizados."],
      ["Multiempresa", "Gestiona organizaciones en contextos separados."],
      ["Informes", "Información de la operación para apoyar decisiones."],
    ],
    howEyebrow: "Cómo funciona", howTitle: "Del contacto a la entrega, en tres pasos.",
    steps: [
      ["Gana y organiza clientes", "Registra contactos, sigue oportunidades y prepara propuestas con información centralizada."],
      ["Planifica y ejecuta el trabajo", "Distribuye responsabilidades, organiza etapas y sigue entregas en proyectos y tareas."],
      ["Sigue tu operación", "Consulta indicadores e información financiera para orientar tu negocio."],
    ],
    priceEyebrow: "Precio inicial", priceTitle: "Empieza pagando poco. Crece con el sistema completo.",
    priceText: "Precio inicial para nuevos clientes, con compromiso de 12 meses y 30 días gratis para conocer la plataforma.",
    priceIncludes: ["CRM, ventas y propuestas", "Inventario, compras y finanzas", "Proyectos, tareas e informes", "Multiempresa y permisos por perfil"],
    currencyNote: "Conversión aproximada",
    rateFallback: "PTAX Banco Central · 18/12/2026",
    rateLive: "Cotización actualizada vía AwesomeAPI",
    faqEyebrow: "Preguntas frecuentes", faqTitle: "¿Dudas sobre la plataforma?",
    faq: [
      ["¿Necesito instalar algo?", "No. El sistema se usa desde el navegador en dispositivos compatibles."],
      ["¿Puedo usarlo en el celular?", "Sí. La interfaz web se adapta a diferentes tamaños de pantalla."],
      ["¿Cómo funciona el precio inicial?", "R$29,90/mes para nuevos clientes, con compromiso de 12 meses y 30 días gratis. Los valores en euros y dólares son conversiones aproximadas del precio en reales."],
      ["¿Qué módulos están disponibles?", "CRM, propuestas, proyectos, tareas, producción, inventario, compras, finanzas y más. La disponibilidad puede variar según tu acceso."],
      ["¿Puedo gestionar más de una empresa?", "Sí. La plataforma tiene estructura multiempresa con permisos y separación de contextos."],
    ],
    finalTitle: "Tu empresa merece una gestión más inteligente.",
    finalText: "Pruébalo gratis por 30 días o habla ahora por WhatsApp y asegura el precio inicial.",
    footerText: "Plataforma de gestión integrada, con transparencia sobre seguridad, datos y condiciones de uso.",
    meetAtr: "Conoce ATR Studio",
    footerCols: [
      ["Plataforma", [["Funcionalidades", "/funcionalidades"], ["Segmentos", "/solucoes"], ["Multiempresa", "/multiempresas"], ["Seguridad y base de datos", "/seguranca"], ["Planes y precios", "/planos"]]],
      ["Políticas y legislación", [["Central de políticas", "/politicas"], ["Términos de uso", "/termos"], ["Licencia de uso", "/licenca"], ["Política de suscripciones", "/assinaturas"], ["Privacidad y LGPD", "/privacidade"], ["Aviso legal", "/aviso-legal"]]],
      ["Soporte y acceso", [["FAQ detallado", "/faq"], ["Área del cliente", "/login"], ["Crear cuenta", "/registrar"]]],
    ],
    rights: "Todos los derechos reservados.", policies: "Políticas y transparencia",
    developed: "Desarrollado por ATR Studio",
    waMessage: (price) => `LO QUIERO: ATR SaaS Pro por ${price}/mes con compromiso de 12 meses y 30 días gratis`,
  },
};

const FEATURE_ICONS = [Users, Boxes, Wallet, FolderKanban, ShoppingCart, Building2, BarChart3];
const BENEFIT_ICONS = [LayoutDashboard, Globe2, ShieldCheck, CheckCircle2, TrendingUp, MessageCircle];
const STEP_ICONS = [Users, ClipboardList, BarChart3];
const LANGS = [["pt-BR", "PT-BR"], ["en", "EN"], ["es", "ES"]];
const CURRENCIES = ["BRL", "EUR", "USD"];

function useReveal() {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof IntersectionObserver === "undefined") return undefined;
    const els = root.querySelectorAll(".atr-reveal");
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("atr-in"); io.unobserve(e.target); } }),
      { threshold: 0.12 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return ref;
}

function Heading({ eyebrow, title, children }) {
  return (
    <div className="atr-reveal">
      <p className="text-[11px] font-bold uppercase tracking-[.24em] text-[#caff21]">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-black leading-[1.08] tracking-[-.04em] sm:text-4xl lg:text-5xl">{title}</h2>
      {children}
    </div>
  );
}

export default function Landing() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [lang, setLang] = useState(() => {
    try { const saved = window.localStorage.getItem("atr-saas-lang"); return COPY[saved] ? saved : "pt-BR"; }
    catch { return "pt-BR"; }
  });
  const [currency, setCurrency] = useState(() => {
    try { const saved = window.localStorage.getItem("atr-saas-currency"); return CURRENCIES.includes(saved) ? saved : "BRL"; }
    catch { return "BRL"; }
  });
  const [rates, setRates] = useState(FALLBACK_RATES);
  const [liveRate, setLiveRate] = useState(false);
  const rootRef = useReveal();
  const t = COPY[lang];

  useEffect(() => {
    try {
      window.localStorage.setItem("atr-saas-lang", lang);
      window.localStorage.setItem("atr-saas-currency", currency);
    } catch { /* armazenamento indisponível: a página continua funcional */ }
    document.documentElement.lang = lang;
  }, [lang, currency]);

  useEffect(() => {
    let cancelled = false;
    fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("fx"))))
      .then((data) => {
        const usd = Number(data?.USDBRL?.bid);
        const eur = Number(data?.EURBRL?.bid);
        if (!cancelled && usd > 0 && eur > 0) { setRates({ USD: usd, EUR: eur }); setLiveRate(true); }
      })
      .catch(() => { /* mantém fallback PTAX visível */ });
    return () => { cancelled = true; };
  }, []);

  const priceValue = currency === "BRL" ? BASE_PRICE_BRL : BASE_PRICE_BRL / rates[currency];
  const price = useMemo(
    () => new Intl.NumberFormat(lang, { style: "currency", currency }).format(priceValue),
    [lang, currency, priceValue]
  );
  const waHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(t.waMessage(price))}`;

  const chooseLang = (next) => {
    setLang(next);
    if (next === "en") setCurrency("USD");
    setMenuOpen(false);
  };

  const langButtons = (
    <div className="flex items-center rounded-full border border-white/20 p-1" role="group" aria-label="Language / Idioma">
      {LANGS.map(([code, label]) => (
        <button key={code} type="button" onClick={() => chooseLang(code)} aria-pressed={lang === code}
          className={`rounded-full px-2.5 py-1 text-[11px] font-black transition ${lang === code ? "bg-[#caff21] text-[#061006]" : "text-white/70 hover:text-white"}`}>
          {label}
        </button>
      ))}
    </div>
  );
  const currencyButtons = (
    <div className="flex items-center rounded-full border border-white/20 p-1" role="group" aria-label="Currency / Moeda">
      {CURRENCIES.map((code) => (
        <button key={code} type="button" onClick={() => setCurrency(code)} aria-pressed={currency === code}
          className={`rounded-full px-2.5 py-1 text-[11px] font-black transition ${currency === code ? "bg-white text-[#061006]" : "text-white/70 hover:text-white"}`}>
          {code}
        </button>
      ))}
    </div>
  );

  return (
    <div ref={rootRef} className="min-h-screen overflow-x-clip bg-[#020c08] text-white">
      <style>{`
        @keyframes atr-float{0%,100%{transform:translateY(0) rotateY(-3deg) rotateX(1deg)}50%{transform:translateY(-12px) rotateY(-1deg) rotateX(0deg)}}
        @keyframes atr-marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}
        @keyframes atr-bar{from{height:12%}to{height:var(--h)}}
        @keyframes atr-glow{0%,100%{opacity:.55}50%{opacity:1}}
        @keyframes atr-rise{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}
        .atr-hero-in{animation:atr-rise .9s cubic-bezier(.2,.7,.2,1) both}
        .atr-hero-in-2{animation:atr-rise .9s .15s cubic-bezier(.2,.7,.2,1) both}
        .atr-float{animation:atr-float 7s ease-in-out infinite;transform-style:preserve-3d}
        .atr-marquee-track{animation:atr-marquee 26s linear infinite}
        .atr-bar{animation:atr-bar 1.4s cubic-bezier(.2,.7,.2,1) both}
        .atr-glow-dot{animation:atr-glow 2.4s ease-in-out infinite}
        .atr-reveal{opacity:0;transform:translateY(28px);transition:opacity .8s ease,transform .8s cubic-bezier(.2,.7,.2,1)}
        .atr-reveal.atr-in{opacity:1;transform:none}
        .atr-card{transition:transform .35s ease,border-color .35s ease,box-shadow .35s ease}
        .atr-card:hover{transform:translateY(-6px);box-shadow:0 18px 45px rgba(0,0,0,.45),0 0 0 1px rgba(202,255,33,.25),0 0 34px rgba(140,255,0,.10)}
        @media (prefers-reduced-motion: reduce){
          .atr-hero-in,.atr-hero-in-2,.atr-float,.atr-marquee-track,.atr-bar,.atr-glow-dot{animation:none!important}
          .atr-reveal{opacity:1;transform:none;transition:none}
          .atr-card{transition:none}
        }
      `}</style>
      <ActivationCampaign />
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#021008]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between gap-3 px-4 lg:px-10">
          <a href="#inicio" aria-label="ATR SaaS Pro" className="shrink-0"><AtrLogo compact /></a>
          <nav className="hidden items-center gap-8 text-[13px] font-semibold text-white/85 xl:flex">
            <a href="#solucoes" className="hover:text-[#d1ff12]">{t.nav[0]}</a>
            <a href="#beneficios" className="hover:text-[#d1ff12]">{t.nav[1]}</a>
            <a href="#preco" className="hover:text-[#d1ff12]">{t.nav[2]}</a>
            <Link to="/planos" className="hover:text-[#d1ff12]">{t.plans}</Link>
            <a href="#duvidas" className="hover:text-[#d1ff12]">{t.nav[3]}</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden md:block">{langButtons}</div>
            <Link to="/login" className="hidden rounded-full border border-white/30 px-5 py-2.5 text-sm font-semibold transition hover:border-[#d1ff12] lg:inline-flex">{t.login}</Link>
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#caff21] px-4 py-3 text-xs font-black text-[#061006] shadow-[0_0_25px_rgba(182,255,0,.25)] transition hover:bg-[#deff59] sm:px-6 sm:text-sm">
              {t.want} <ArrowRight size={16} />
            </a>
            <button aria-label={menuOpen ? "Fechar menu" : "Abrir menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)} className="rounded-lg border border-white/20 p-2 xl:hidden">
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav aria-label="Menu" className="grid gap-1 border-t border-white/10 bg-[#021008] p-4 text-sm xl:hidden">
            {[[t.nav[0], "#solucoes"], [t.nav[1], "#beneficios"], [t.nav[2], "#preco"], [t.nav[3], "#duvidas"]].map(([label, href]) => (
              <a key={href} href={href} onClick={() => setMenuOpen(false)} className="rounded-lg p-3 hover:bg-white/10">{label}</a>
            ))}
            <Link to="/planos" onClick={() => setMenuOpen(false)} className="rounded-lg p-3 hover:bg-white/10">{t.plans}</Link>
            <Link to="/login" onClick={() => setMenuOpen(false)} className="rounded-lg p-3 hover:bg-white/10">{t.login}</Link>
            <div className="flex flex-wrap gap-2 p-2">{langButtons}{currencyButtons}</div>
          </nav>
        )}
      </header>

      <main>
        <section id="inicio" className="relative isolate scroll-mt-[88px] overflow-hidden border-b border-[#315c28]/35 bg-[#020a06]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_19%,rgba(166,255,0,.18),transparent_32%),radial-gradient(ellipse_at_56%_65%,rgba(0,168,83,.12),transparent_48%)]" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(115deg,transparent_25%,rgba(177,255,30,.12)_45%,transparent_67%)]" />
          <div className="relative mx-auto grid max-w-[1440px] items-center gap-12 px-5 pb-20 pt-14 lg:min-h-[720px] lg:grid-cols-[.9fr_1.1fr] lg:px-10 lg:py-24">
            <div className="atr-hero-in relative z-10 max-w-[600px]">
              <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.19em] text-white/75">
                <span className="atr-glow-dot inline-block h-2 w-2 rounded-full bg-[#caff21] shadow-[0_0_14px_#caff21]" />{t.eyebrow}
              </p>
              <h1 className="mt-5 text-[clamp(2.6rem,5vw,4.8rem)] font-black leading-[1.025] tracking-[-.06em]">
                {t.h1a} <span className="text-[#caff21] drop-shadow-[0_0_24px_rgba(180,255,0,.35)]">{t.h1b}</span> {t.h1c}
              </h1>
              <p className="mt-6 max-w-[520px] text-[15px] leading-[1.7] text-white/75 sm:text-lg">{t.hero}</p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <div>
                  <p className="text-4xl font-black tracking-tight text-[#caff21]">{price}<span className="text-base font-bold text-white/70">{t.month}</span></p>
                  <p className="mt-1 text-xs font-semibold text-white/65">{t.initialPrice} · {t.loyalty} · {t.free30}</p>
                </div>
                {currencyButtons}
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[52px] items-center justify-center gap-3 rounded-full bg-[#caff21] px-7 py-3 font-black text-[#061006] shadow-[0_0_35px_rgba(187,255,0,.25)] transition hover:bg-[#ddff5b]">
                  <MessageCircle size={18} /> {t.want}
                </a>
                <Link to="/registrar" className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-white/35 px-7 py-3 font-bold transition hover:border-[#caff21]">
                  {t.start} <ArrowRight size={17} />
                </Link>
                <a href="#solucoes" className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-4 py-3 font-bold text-white/80 transition hover:text-[#caff21]">
                  <Play size={16} /> {t.seeFeatures}
                </a>
              </div>
              <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 text-xs font-medium text-white/70">
                {t.checks.map((check) => (
                  <span key={check} className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[#caff21]" />{check}</span>
                ))}
              </div>
            </div>

            <div className="atr-hero-in-2 relative min-w-0 [perspective:1400px]">
              <div aria-hidden="true" className="pointer-events-none absolute left-[8%] top-[4%] h-[80%] w-[82%] rounded-full bg-[radial-gradient(ellipse,rgba(176,255,26,.32),rgba(24,102,46,.13)_45%,transparent_73%)] blur-2xl" />
              <div className="atr-float relative overflow-hidden rounded-[26px] border border-[#caff21]/25 bg-[#04140b]/90 p-5 shadow-[0_40px_90px_rgba(0,0,0,.75),0_0_60px_rgba(140,255,0,.10)] backdrop-blur sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm font-black"><LayoutDashboard size={18} className="text-[#caff21]" />ATR SaaS Pro</p>
                  <span className="rounded-full border border-[#caff21]/40 px-3 py-1 text-[11px] font-black text-[#caff21]">{t.free30}</span>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  {t.kpis.map((label, i) => (
                    <div key={label} className="rounded-2xl border border-white/10 bg-white/[.04] p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">{label}</p>
                      <p className="mt-2 text-2xl font-black text-white">{["R$ 48,2k", "1.284", "92%", "R$ 61,7k"][i]}</p>
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-[#caff21]"><TrendingUp size={13} />+{["18", "12", "9", "21"][i]}%</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-2xl border border-white/10 bg-white/[.03] p-4">
                  <div className="flex h-32 items-end gap-2" aria-hidden="true">
                    {[38, 52, 44, 66, 58, 78, 70, 92, 84, 100].map((h, i) => (
                      <div key={i} className="atr-bar flex-1 rounded-t-md bg-gradient-to-t from-[#1d6b2e] to-[#caff21] shadow-[0_0_16px_rgba(180,255,0,.25)]" style={{ "--h": `${h}%`, animationDelay: `${i * 90}ms` }} />
                    ))}
                  </div>
                </div>
                <p className="mt-4 text-[11px] text-white/40">{t.demo}</p>
              </div>
            </div>
          </div>
          <div className="relative overflow-hidden border-t border-white/10 bg-[#02110a]/80 py-4" aria-hidden="true">
            <div className="atr-marquee-track flex w-max gap-10 whitespace-nowrap text-sm font-black uppercase tracking-[.2em] text-white/55">
              {[...t.marquee, ...t.marquee].map((item, i) => (
                <span key={i} className="flex items-center gap-10">{item}<Sparkles size={15} className="text-[#caff21]" /></span>
              ))}
            </div>
          </div>
        </section>

        <section id="beneficios" className="mx-auto grid max-w-[1440px] scroll-mt-[88px] gap-11 px-5 py-20 lg:grid-cols-[.74fr_1.26fr] lg:items-center lg:gap-16 lg:px-10 lg:py-24">
          <Heading eyebrow={t.whyEyebrow} title={t.whyTitle}>
            <p className="mt-6 max-w-md text-[15px] leading-7 text-white/70">{t.whyText}</p>
            <Link to="/funcionalidades" className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#caff21] px-7 py-3.5 text-sm font-black text-[#061006]">{t.allSolutions} <ArrowRight size={16} /></Link>
          </Heading>
          <div className="grid gap-3 sm:grid-cols-2">
            {t.benefits.map(([title, text], i) => {
              const Icon = BENEFIT_ICONS[i];
              return (
                <div key={title} className="atr-reveal atr-card flex min-h-[124px] gap-4 rounded-xl border border-[#31503a]/60 bg-[#06160e] p-5" style={{ transitionDelay: `${i * 60}ms` }}>
                  <div className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-xl bg-[#15371c] text-[#caff21]"><Icon size={25} strokeWidth={1.7} /></div>
                  <div><h3 className="text-[15px] font-bold">{title}</h3><p className="mt-2 text-[13px] leading-5 text-white/65">{text}</p></div>
                </div>
              );
            })}
          </div>
        </section>

        <section id="solucoes" className="mx-auto max-w-[1440px] scroll-mt-[88px] px-5 pb-24 lg:px-10">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <Heading eyebrow={t.solEyebrow} title={t.solTitle} />
            <Link to="/funcionalidades" className="flex items-center gap-2 text-sm font-bold text-[#caff21]">{t.allFeatures} <ArrowRight size={16} /></Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {t.features.map(([title, text], i) => {
              const Icon = FEATURE_ICONS[i];
              return (
                <article key={title} className="atr-reveal atr-card group relative overflow-hidden rounded-2xl border border-[#31543b]/70 bg-[#05170e] p-6" style={{ transitionDelay: `${i * 50}ms` }}>
                  <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-lime-400/10 blur-2xl transition group-hover:bg-lime-400/20" />
                  <Icon size={34} strokeWidth={1.6} className="relative text-[#caff21]" />
                  <h3 className="relative mt-5 text-lg font-black">{title}</h3>
                  <p className="relative mt-2 text-sm leading-6 text-white/65">{text}</p>
                </article>
              );
            })}
            <article className="atr-reveal atr-card relative overflow-hidden rounded-2xl border border-[#caff21]/50 bg-[linear-gradient(145deg,#123d1c,#04130b)] p-6">
              <p className="text-3xl font-black text-[#caff21]">{price}<span className="text-sm text-white/70">{t.month}</span></p>
              <p className="mt-2 text-sm leading-6 text-white/70">{t.initialPrice} · {t.loyalty} · {t.free30}</p>
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#caff21] px-5 py-3 text-sm font-black text-[#061006]">{t.want} <ArrowRight size={16} /></a>
            </article>
          </div>
        </section>

        <section className="border-y border-white/10 bg-[#03120a]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 lg:px-10">
            <Heading eyebrow={t.howEyebrow} title={t.howTitle} />
            <div className="mt-9 grid gap-4 md:grid-cols-3">
              {t.steps.map(([title, text], i) => {
                const Icon = STEP_ICONS[i];
                return (
                  <article key={title} className="atr-reveal atr-card relative flex min-h-[240px] flex-col overflow-hidden rounded-2xl border border-[#31563a]/65 bg-[linear-gradient(145deg,#0b2615,#04130b)] p-7" style={{ transitionDelay: `${i * 80}ms` }}>
                    <div className="flex items-start justify-between">
                      <div className="grid h-12 w-12 place-items-center rounded-xl border border-[#caff21]/25 bg-[#164122] text-[#caff21]"><Icon size={24} /></div>
                      <span className="text-4xl font-black text-[#caff21]/20">0{i + 1}</span>
                    </div>
                    <h3 className="mt-8 text-xl font-black leading-tight">{title}</h3>
                    <p className="mt-3 text-sm leading-6 text-white/65">{text}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <AgencyOffer surface="landing" />

        <section id="preco" className="mx-auto max-w-[1440px] scroll-mt-[88px] px-5 py-20 lg:px-10">
          <div className="atr-reveal relative isolate overflow-hidden rounded-[28px] border border-[#7da529]/45 bg-[#092316] px-7 py-10 sm:px-10 lg:px-14 lg:py-14">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_40%,rgba(185,255,15,.22),transparent_47%),linear-gradient(110deg,rgba(2,17,9,.92),rgba(7,47,18,.65))]" />
            <div className="relative grid gap-10 lg:grid-cols-[1.1fr_.9fr] lg:items-center">
              <div>
                <p className="text-xs font-bold uppercase tracking-[.2em] text-[#caff21]">{t.priceEyebrow}</p>
                <h2 className="mt-4 text-3xl font-black leading-[1.08] tracking-[-.045em] sm:text-4xl lg:text-5xl">{t.priceTitle}</h2>
                <p className="mt-4 max-w-xl text-sm leading-7 text-white/70 sm:text-base">{t.priceText}</p>
                <ul className="mt-6 grid gap-3 text-sm font-semibold text-white/80 sm:grid-cols-2">
                  {t.priceIncludes.map((item) => (
                    <li key={item} className="flex items-center gap-2"><CheckCircle2 size={17} className="shrink-0 text-[#caff21]" />{item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-3xl border border-[#caff21]/35 bg-black/35 p-7 text-center shadow-[0_0_50px_rgba(140,255,0,.12)] backdrop-blur">
                <div className="flex justify-center">{currencyButtons}</div>
                <p className="mt-6 text-6xl font-black tracking-tight text-[#caff21] drop-shadow-[0_0_28px_rgba(180,255,0,.35)]">{price}</p>
                <p className="mt-1 text-sm font-bold text-white/70">{t.month} · {t.initialPrice}</p>
                <p className="mt-1 text-xs font-semibold text-white/55">{t.loyalty} · {t.free30}</p>
                {currency !== "BRL" && (
                  <p className="mt-3 text-[11px] leading-5 text-white/45">
                    {t.currencyNote} · 1 {currency} = R$ {rates[currency].toFixed(4).replace(".", ",")} · {liveRate ? t.rateLive : t.rateFallback}
                  </p>
                )}
                <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-7 inline-flex min-h-[54px] w-full items-center justify-center gap-3 rounded-full bg-[#caff21] px-8 py-4 text-sm font-black text-[#061006] shadow-[0_0_35px_rgba(187,255,0,.25)] transition hover:bg-[#e0ff61]">
                  <MessageCircle size={18} /> {t.want}
                </a>
                <Link to="/registrar" className="mt-3 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full border border-white/30 px-8 py-3 text-sm font-bold transition hover:border-[#caff21]">
                  {t.start} <ArrowRight size={16} />
                </Link>
                <Link to="/planos" className="mt-4 inline-block text-xs font-bold text-white/60 underline-offset-4 hover:text-[#caff21] hover:underline">{t.plans}</Link>
              </div>
            </div>
          </div>
        </section>

        <section id="duvidas" className="scroll-mt-[88px] border-t border-white/10 py-16">
          <div className="mx-auto grid max-w-[1400px] gap-10 px-5 lg:grid-cols-[.7fr_1.3fr] lg:px-9">
            <Heading eyebrow={t.faqEyebrow} title={t.faqTitle} />
            <div className="space-y-3">
              {t.faq.map(([q, a]) => (
                <details key={q} className="atr-reveal group rounded-xl border border-white/10 bg-[#081710] p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold">{q}<ChevronDown size={18} className="shrink-0 text-[#caff21] transition group-open:rotate-180" /></summary>
                  <p className="mt-4 text-sm leading-6 text-white/65">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1440px] px-5 pb-20 lg:px-10">
          <div className="atr-reveal relative overflow-hidden rounded-[28px] border border-white/10 bg-[#06150e] px-7 py-12 text-center sm:px-10">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(185,255,15,.18),transparent_55%)]" />
            <h2 className="relative mx-auto max-w-3xl text-3xl font-black leading-tight tracking-[-.04em] sm:text-4xl">{t.finalTitle}</h2>
            <p className="relative mx-auto mt-4 max-w-xl text-sm leading-7 text-white/70 sm:text-base">{t.finalText}</p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[52px] items-center gap-3 rounded-full bg-[#caff21] px-8 py-3 font-black text-[#061006] shadow-[0_0_35px_rgba(187,255,0,.25)] transition hover:bg-[#ddff5b]"><MessageCircle size={18} />{t.want}</a>
              <Link to="/registrar" className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-white/35 px-8 py-3 font-bold transition hover:border-[#caff21]">{t.start} <ArrowRight size={17} /></Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#294d32]/60 bg-[#010905]">
        <div className="mx-auto grid max-w-[1440px] gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:gap-14 lg:px-10">
          <div>
            <AtrLogo />
            <p className="mt-5 max-w-xs text-sm leading-6 text-white/55">{t.footerText}</p>
            <a href="https://atrstudio.com.br" target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[#caff21]">{t.meetAtr} <ArrowRight size={14} /></a>
            <a href="https://www.instagram.com/atrstudioof/" target="_blank" rel="noopener noreferrer" className="mt-3 block text-sm font-bold text-white/75 transition hover:text-[#caff21]">@atrstudioof</a>
          </div>
          {t.footerCols.map(([title, links]) => (
            <div key={title}>
              <h3 className="text-sm font-bold text-white">{title}</h3>
              <nav className="mt-5 grid gap-3 text-sm text-white/60">
                {links.map(([label, href]) => (
                  <Link key={href + label} className="hover:text-[#caff21]" to={href}>{label}</Link>
                ))}
              </nav>
            </div>
          ))}
        </div>
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-3 border-t border-white/10 px-5 py-6 text-xs text-white/45 sm:flex-row lg:px-10">
          <span>© {new Date().getFullYear()} ATR Studio · ATR SaaS Pro. {t.rights}</span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link to="/politicas" className="hover:text-[#caff21]">{t.policies}</Link>
            <a href="https://atrstudio.com.br/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-semibold text-white/65 transition hover:text-[#caff21]">{t.developed} <ArrowRight size={13} /></a>
          </div>
        </div>
      </footer>
    </div>
  );
}
