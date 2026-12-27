import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, Menu, X, CheckCircle2, Play, ShieldCheck, LayoutDashboard,
  Users, FolderKanban, Boxes, ShoppingCart, Wallet, BarChart3, Building2,
  ChevronDown, Globe2, MessageCircle, Sparkles, TrendingUp, ClipboardList,
  Store, Truck, BriefcaseBusiness, Factory, Wrench, Star,
} from "lucide-react";
import { AtrLogo } from "@/components/Brand";
import ActivationCampaign from "@/components/ActivationCampaign";
import AgencyOffer from "@/components/AgencyOffer";
import { FX_CURRENCIES, displayPrice } from "@/lib/fx-rates.mjs";
import { useFxQuote } from "@/lib/use-fx-quote";
import { PUBLIC_PLAN_PRICES_BRL } from "@/lib/commercial-pricing.mjs";

/*
 * Landing pública do ATR SaaS Pro.
 * Escopo intencional: somente esta página pública do frontend.
 * Nenhuma rota, autenticação, permissão, admin ou backend é alterado aqui;
 * os links existentes de login/cadastro/planos são apenas preservados.
 */

const BASE_PRICE_BRL = PUBLIC_PLAN_PRICES_BRL.starter;
const PLAN_PRICES_BRL = [PUBLIC_PLAN_PRICES_BRL.starter,PUBLIC_PLAN_PRICES_BRL.pro,PUBLIC_PLAN_PRICES_BRL.business];
const WHATSAPP_NUMBER = "5511939026928";
const REEL_URL = "https://www.instagram.com/reel/Dg2ngrJOx8-/";

const COPY = {
  "pt-BR": {
    nav: ["Soluções", "Recursos", "Plataforma", "Na prática", "Preço", "Dúvidas"],
    login: "Entrar", start: "Começar agora", plansLabel: "Planos",
    eyebrow: "ATR SAAS PRO · GESTÃO EMPRESARIAL",
    h1a: "Sua empresa inteira.", h1b: "Um sistema", h1c: "só.",
    hero: "CRM, vendas, estoque, financeiro, projetos, compras e multiempresa. Tudo em um só lugar para você focar no crescimento do seu negócio.",
    seeFeatures: "Ver recursos", free30: "30 dias grátis",
    initialPrice: "preço inicial para novos clientes", loyalty: "oferta de fidelidade de 12 meses, a confirmar",
    month: "/mês", want: "EU QUERO",
    checks: ["Gestão integrada", "Acesso pelo navegador", "Perfis e permissões"],
    socialProof: ["+150 empresas atendidas", "5,0 no Google"],
    navPreview: ["Módulos", "Como funciona", "Preço", "Dúvidas"], eyebrowPreview: "ATR SAAS PRO · 30 DIAS GRÁTIS", heroPreview: "CRM, vendas, estoque, financeiro, projetos, compras e multiempresa trabalhando juntos no ATR SaaS Pro — sem planilha solta, sem retrabalho, sem perder o controle do negócio.", wantTest: "EU QUERO TESTAR GRÁTIS", proofBy: "pela ATR Studio",
    videoEyebrow: "Veja o sistema em ação", videoTitle: "Um minuto para ver como funciona.",
    videoText: "Assista ao vídeo curto do ATR SaaS Pro no Instagram e veja a plataforma funcionando antes de testar.",
    videoCta: "Assistir no Instagram", videoHandle: "@atrstudioof · ATR SaaS Pro",
    waSticky: "Falar no WhatsApp",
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
    rateSource: "Banco Central do Brasil · fechamento", fxLoading: "Consultando cotação; valor em BRL", fxUnavailable: "Cotação indisponível; valor em BRL", fxTerms: "Estimativa sem taxas; preço e checkout em BRL. Pagamentos internacionais sujeitos à confirmação.",
    faqEyebrow: "Perguntas frequentes", faqTitle: "Dúvidas sobre a plataforma?",
    faq: [
      ["Preciso instalar alguma coisa?", "Não. O sistema pode ser acessado pelo navegador em dispositivos compatíveis."],
      ["Posso usar no celular?", "Sim. A interface web se adapta a diferentes tamanhos de tela."],
      ["Como funciona o preço inicial?", "Oferta inicial do Essencial para novos clientes: R$29,90/mês com fidelidade de 12 meses, sujeita à confirmação expressa antes do aceite. Teste grátis de 30 dias sem cobrança automática nem adesão à fidelidade. Valores em EUR, USD e AOA são estimativas do preço em BRL."],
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
      ["Suporte e acesso", [["FAQ detalhado", "/faq"], ["Dúvidas frequentes", "#duvidas"], ["Área do cliente", "/login"], ["Criar conta", "/registrar"]]],
    ],
    platformEyebrow: "Plataforma completa", platformTitle: "Da oportunidade ao resultado financeiro.",
    platformText: "Centralize dados, processos e decisões em módulos conectados, mantendo permissões adequadas para cada equipe.",
    modules: ["Dashboard executivo", "CRM e oportunidades", "Propostas e contratos", "Projetos e tarefas", "Produção e kanban", "Estoque e movimentações", "Compras e aprovações", "Financeiro e rentabilidade", "Documentos", "Clientes e portal", "Equipe e permissões", "Automações e WhatsApp"],
    startNow: "Comece agora",
    segmentsTitle: "Empresas de diferentes segmentos",
    segments: ["Varejo", "Distribuição", "Serviços", "Indústria", "E-commerce", "Assistência técnica", "Consultorias"],
    fromPrice: "a partir de",
    plansEyebrow: "Planos e preços", plansTitle: "Planos para cada etapa da sua empresa.",
    plansText: "Oferta inicial do Essencial com fidelidade de 12 meses sujeita à confirmação expressa antes do aceite. O cadastro direto oferece 30 dias de teste sem cobrança automática; outros planos seguem as condições da contratação.",
    plans: [
      ["Essencial", ["CRM e relacionamento", "Projetos e tarefas", "Financeiro", "Atendimento"], "Até 2 usuários e 1 empresa*"],
      ["Profissional", ["Tudo do Essencial", "Compras e estoque", "WhatsApp integrado quando configurado", "Automações quando habilitadas"], "Até 5 usuários e 3 empresas*"],
      ["Completo", ["Módulos do nicho habilitados", "Automação avançada", "Portal do cliente quando disponível", "Atendimento prioritário conforme contratação"], "Até 10 usuários e 10 empresas*"],
    ],
    planConditions: ["Cobrança mensal via Asaas.", "A liberação depende de confirmação, nicho e permissões.", "Terceiros, WhatsApp e personalizações podem exigir contratação adicional.", "* Limites conforme o catálogo de planos."],
    seePlans: "Ver detalhes em Planos", createAccount: "Criar conta",
    techTitle: "Tecnologias identificadas no projeto", asaasLabel: "Asaas · Cobranças",
    techNotes: ["As marcas pertencem aos respectivos titulares. A menção identifica tecnologias utilizadas no projeto e não implica endosso, certificação ou garantia das empresas citadas.", "Configurações e fornecedores podem variar."],
    rights: "Todos os direitos reservados.", policies: "Políticas e transparência",
    developed: "Desenvolvido por ATR Studio",
    waMessage: (price) => `EU QUERO conhecer a oferta inicial do ATR SaaS Pro de ${price}/mês em BRL, confirmar fidelidade e testar 30 dias grátis`,
  },
  en: {
    nav: ["Solutions", "Features", "Platform", "In practice", "Pricing", "FAQ"],
    login: "Sign in", start: "Start now", plansLabel: "Plans",
    eyebrow: "ATR SAAS PRO · BUSINESS MANAGEMENT",
    h1a: "Your entire company.", h1b: "One single", h1c: "system.",
    hero: "CRM, sales, inventory, finance, projects, purchasing and multi-company management. Everything in one place so you can focus on growing your business.",
    seeFeatures: "See features", free30: "30 days free",
    initialPrice: "introductory price for new customers", loyalty: "12-month commitment offer, subject to confirmation",
    month: "/month", want: "I WANT IT",
    checks: ["Integrated management", "Browser access", "Profiles and permissions"],
    socialProof: ["150+ businesses served", "5.0 on Google"],
    navPreview: ["Modules", "How it works", "Pricing", "FAQ"], eyebrowPreview: "ATR SAAS PRO · 30 DAYS FREE", heroPreview: "CRM, sales, inventory, finance, projects, purchasing and multi-company working together in ATR SaaS Pro — no loose spreadsheets, no rework, no losing control of the business.", wantTest: "I WANT MY FREE TRIAL", proofBy: "by ATR Studio",
    videoEyebrow: "See the system in action", videoTitle: "One minute to see how it works.",
    videoText: "Watch the short ATR SaaS Pro video on Instagram and see the platform working before you try it.",
    videoCta: "Watch on Instagram", videoHandle: "@atrstudioof · ATR SaaS Pro",
    waSticky: "Chat on WhatsApp",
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
    rateSource: "Central Bank of Brazil · closing rate", fxLoading: "Fetching rates; price shown in BRL", fxUnavailable: "Exchange rate unavailable; price shown in BRL", fxTerms: "Estimate before fees; price and checkout in BRL. International payment options subject to confirmation.",
    faqEyebrow: "Frequently asked questions", faqTitle: "Questions about the platform?",
    faq: [
      ["Do I need to install anything?", "No. The system runs in your browser on compatible devices."],
      ["Can I use it on my phone?", "Yes. The web interface adapts to different screen sizes."],
      ["How does the introductory price work?", "Essential introductory offer for new customers: BRL 29.90/month with a 12-month commitment, subject to explicit confirmation before acceptance. The 30-day free trial has no automatic charge or commitment. EUR, USD and AOA are estimates of the BRL price."],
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
      ["Support & access", [["Detailed FAQ", "/faq"], ["Frequent questions", "#duvidas"], ["Customer area", "/login"], ["Create account", "/registrar"]]],
    ],
    platformEyebrow: "Complete platform", platformTitle: "From opportunity to financial results.",
    platformText: "Centralize data, processes and decisions in connected modules, with the right permissions for every team.",
    modules: ["Executive dashboard", "CRM & opportunities", "Proposals & contracts", "Projects & tasks", "Production & kanban", "Inventory & movements", "Purchasing & approvals", "Finance & profitability", "Documents", "Customers & portal", "Team & permissions", "Automations & WhatsApp"],
    startNow: "Start now",
    segmentsTitle: "Companies from different segments",
    segments: ["Retail", "Distribution", "Services", "Industry", "E-commerce", "Technical assistance", "Consultancies"],
    fromPrice: "from",
    plansEyebrow: "Plans & pricing", plansTitle: "Plans for every stage of your company.",
    plansText: "The Essential introductory offer includes a 12-month commitment subject to explicit confirmation before acceptance. Direct registration offers a 30-day trial with no automatic charge; other plans follow their own terms.",
    plans: [
      ["Essential", ["CRM & relationships", "Projects & tasks", "Finance", "Customer support"], "Up to 2 users and 1 company*"],
      ["Professional", ["Everything in Essential", "Purchasing & inventory", "Integrated WhatsApp when configured", "Automations when enabled"], "Up to 5 users and 3 companies*"],
      ["Complete", ["Enabled niche modules", "Advanced automation", "Customer portal when available", "Priority support as contracted"], "Up to 10 users and 10 companies*"],
    ],
    planConditions: ["Monthly billing via Asaas.", "Activation depends on confirmation, niche and permissions.", "Third parties, WhatsApp and customizations may require additional contracting.", "* Limits per the plan catalog."],
    seePlans: "See details on Plans", createAccount: "Create account",
    techTitle: "Technologies identified in the project", asaasLabel: "Asaas · Billing",
    techNotes: ["Trademarks belong to their respective owners. Mentioning them identifies technologies used in the project and does not imply endorsement, certification or warranty by the companies named.", "Configurations and providers may vary."],
    rights: "All rights reserved.", policies: "Policies & transparency",
    developed: "Developed by ATR Studio",
    waMessage: (price) => `I WANT to learn about the ATR SaaS Pro introductory offer of ${price}/month in BRL, confirm its terms and try 30 days free`,
  },
  es: {
    nav: ["Soluciones", "Recursos", "Plataforma", "En la práctica", "Precio", "Dudas"],
    login: "Entrar", start: "Empezar ahora", plansLabel: "Planes",
    eyebrow: "ATR SAAS PRO · GESTIÓN EMPRESARIAL",
    h1a: "Toda tu empresa.", h1b: "Un solo", h1c: "sistema.",
    hero: "CRM, ventas, inventario, finanzas, proyectos, compras y multiempresa. Todo en un solo lugar para que te concentres en hacer crecer tu negocio.",
    seeFeatures: "Ver recursos", free30: "30 días gratis",
    initialPrice: "precio inicial para nuevos clientes", loyalty: "oferta de compromiso de 12 meses, por confirmar",
    month: "/mes", want: "LO QUIERO",
    checks: ["Gestión integrada", "Acceso desde el navegador", "Perfiles y permisos"],
    socialProof: ["+150 empresas atendidas", "5,0 en Google"],
    navPreview: ["Módulos", "Cómo funciona", "Precio", "Dudas"], eyebrowPreview: "ATR SAAS PRO · 30 DÍAS GRATIS", heroPreview: "CRM, ventas, stock, finanzas, proyectos, compras y multiempresa trabajando juntos en ATR SaaS Pro — sin planillas sueltas, sin retrabajo, sin perder el control del negocio.", wantTest: "QUIERO MI PRUEBA GRATIS", proofBy: "por ATR Studio",
    videoEyebrow: "Mira el sistema en acción", videoTitle: "Un minuto para ver cómo funciona.",
    videoText: "Mira el video corto de ATR SaaS Pro en Instagram y ve la plataforma funcionando antes de probarla.",
    videoCta: "Ver en Instagram", videoHandle: "@atrstudioof · ATR SaaS Pro",
    waSticky: "Hablar por WhatsApp",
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
    rateSource: "Banco Central de Brasil · cierre", fxLoading: "Consultando cotización; precio en BRL", fxUnavailable: "Cotización no disponible; precio en BRL", fxTerms: "Estimación sin comisiones; precio y pago en BRL. Métodos internacionales sujetos a confirmación.",
    faqEyebrow: "Preguntas frecuentes", faqTitle: "¿Dudas sobre la plataforma?",
    faq: [
      ["¿Necesito instalar algo?", "No. El sistema se usa desde el navegador en dispositivos compatibles."],
      ["¿Puedo usarlo en el celular?", "Sí. La interfaz web se adapta a diferentes tamaños de pantalla."],
      ["¿Cómo funciona el precio inicial?", "Oferta inicial Esencial para nuevos clientes: BRL 29,90/mes con compromiso de 12 meses sujeto a confirmación expresa. La prueba de 30 días no tiene cobro automático ni compromiso. EUR, USD y AOA son estimaciones del precio en BRL."],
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
      ["Soporte y acceso", [["FAQ detallado", "/faq"], ["Preguntas frecuentes", "#duvidas"], ["Área del cliente", "/login"], ["Crear cuenta", "/registrar"]]],
    ],
    platformEyebrow: "Plataforma completa", platformTitle: "De la oportunidad al resultado financiero.",
    platformText: "Centraliza datos, procesos y decisiones en módulos conectados, manteniendo los permisos adecuados para cada equipo.",
    modules: ["Panel ejecutivo", "CRM y oportunidades", "Propuestas y contratos", "Proyectos y tareas", "Producción y kanban", "Inventario y movimientos", "Compras y aprobaciones", "Finanzas y rentabilidad", "Documentos", "Clientes y portal", "Equipo y permisos", "Automatizaciones y WhatsApp"],
    startNow: "Empezar ahora",
    segmentsTitle: "Empresas de diferentes segmentos",
    segments: ["Comercio minorista", "Distribución", "Servicios", "Industria", "E-commerce", "Asistencia técnica", "Consultorías"],
    fromPrice: "desde",
    plansEyebrow: "Planes y precios", plansTitle: "Planes para cada etapa de tu empresa.",
    plansText: "La oferta inicial Esencial incluye compromiso de 12 meses sujeto a confirmación expresa. El registro directo ofrece una prueba de 30 días sin cobro automático; los demás planes siguen sus condiciones.",
    plans: [
      ["Esencial", ["CRM y relacionamiento", "Proyectos y tareas", "Finanzas", "Atención"], "Hasta 2 usuarios y 1 empresa*"],
      ["Profesional", ["Todo lo del Esencial", "Compras e inventario", "WhatsApp integrado cuando esté configurado", "Automatizaciones cuando estén habilitadas"], "Hasta 5 usuarios y 3 empresas*"],
      ["Completo", ["Módulos del nicho habilitados", "Automatización avanzada", "Portal del cliente cuando esté disponible", "Atención prioritaria según contratación"], "Hasta 10 usuarios y 10 empresas*"],
    ],
    planConditions: ["Cobro mensual vía Asaas.", "La activación depende de confirmación, nicho y permisos.", "Terceros, WhatsApp y personalizaciones pueden requerir contratación adicional.", "* Límites según el catálogo de planes."],
    seePlans: "Ver detalles en Planes", createAccount: "Crear cuenta",
    techTitle: "Tecnologías identificadas en el proyecto", asaasLabel: "Asaas · Cobros",
    techNotes: ["Las marcas pertenecen a sus respectivos titulares. Su mención identifica tecnologías utilizadas en el proyecto y no implica respaldo, certificación ni garantía de las empresas citadas.", "Las configuraciones y los proveedores pueden variar."],
    rights: "Todos los derechos reservados.", policies: "Políticas y transparencia",
    developed: "Desarrollado por ATR Studio",
    waMessage: (price) => `LO QUIERO: conocer la oferta inicial ATR SaaS Pro de ${price}/mes en BRL, confirmar condiciones y probar 30 días gratis`,
  },
};

const FEATURE_ICONS = [Users, Boxes, Wallet, FolderKanban, ShoppingCart, Building2, BarChart3];
const BENEFIT_ICONS = [LayoutDashboard, Globe2, ShieldCheck, CheckCircle2, TrendingUp, MessageCircle];
const STEP_ICONS = [Users, ClipboardList, BarChart3];
const SEGMENT_ICONS = [Store, Truck, BriefcaseBusiness, Factory, ShoppingCart, Wrench, Building2];
const LANGS = [["pt-BR", "PT-BR"], ["en", "EN"], ["es", "ES"]];
const CURRENCIES = FX_CURRENCIES;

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
  const {quote,status:fxStatus} = useFxQuote(currency !== "BRL");
  const rootRef = useReveal();
  const videoRef = useRef(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const t = COPY[lang];

  useEffect(() => {
    try {
      window.localStorage.setItem("atr-saas-lang", lang);
      window.localStorage.setItem("atr-saas-currency", currency);
    } catch { /* armazenamento indisponível: a página continua funcional */ }
    document.documentElement.lang = lang;
  }, [lang, currency]);

  const price = displayPrice(BASE_PRICE_BRL,currency,quote,lang)||displayPrice(BASE_PRICE_BRL,"BRL",null,lang);
  const formatPrice = (brl) => displayPrice(brl,currency,quote,lang)||displayPrice(brl,"BRL",null,lang);
  // CTA never makes a foreign estimate into a payment or contract amount.
  const waHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(t.waMessage(displayPrice(BASE_PRICE_BRL,"BRL",null,lang)))}`;
  const fxNotice = currency==="BRL"?null:quote
    ? <>{t.currencyNote} · 1 BRL = {quote.rates[currency].toLocaleString(lang,{maximumFractionDigits:6})} {currency} · <a className="underline" href={quote.sourceUrl} target="_blank" rel="noreferrer">{t.rateSource} · {quote.asOf}</a> · {t.fxTerms}</>
    : <>{fxStatus==="loading"?t.fxLoading:t.fxUnavailable} · {t.fxTerms}</>;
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
    <div ref={rootRef} className="min-h-screen overflow-x-clip bg-[#020c08] pb-20 text-white md:pb-0">
      <style>{`
        @keyframes atr-float{0%,100%{transform:translateY(0) rotateY(-3deg) rotateX(1deg)}50%{transform:translateY(-12px) rotateY(-1deg) rotateX(0deg)}}
        @keyframes atr-marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}
        @keyframes atr-bar{from{height:12%}to{height:var(--h)}}
        @keyframes atr-glow{0%,100%{opacity:.55}50%{opacity:1}}
        @keyframes atr-rise{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}
        .atr-hero-in{animation:atr-rise .9s cubic-bezier(.2,.7,.2,1) both}
        .atr-hero-in-2{animation:atr-rise .9s .15s cubic-bezier(.2,.7,.2,1) both}
        .atr-float{animation:atr-float 7s ease-in-out infinite;transform-style:preserve-3d}
        .atr-marquee-track{display:flex;width:max-content;flex-wrap:nowrap;white-space:nowrap;animation:atr-marquee 28s linear infinite;will-change:transform}.atr-marquee:hover .atr-marquee-track{animation-play-state:paused}.atr-marquee-item{display:inline-flex;align-items:center;gap:2.5rem;padding-right:2.5rem;flex:0 0 auto}
        .atr-bar{animation:atr-bar 1.4s cubic-bezier(.2,.7,.2,1) both}
        .atr-glow-dot{animation:atr-glow 2.4s ease-in-out infinite}
        .atr-reveal{opacity:0;transform:translateY(28px);transition:opacity .8s ease,transform .8s cubic-bezier(.2,.7,.2,1)}
        .atr-reveal.atr-in{opacity:1;transform:none}
        .atr-card{transition:transform .35s ease,border-color .35s ease,box-shadow .35s ease}
        .atr-logo-plain,.atr-logo-plain img{background:transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important;outline:none!important}
        .atr-logo-plain img{mix-blend-mode:screen}
        .atr-card:hover{transform:translateY(-6px);box-shadow:0 18px 45px rgba(0,0,0,.45),0 0 0 1px rgba(202,255,33,.25),0 0 34px rgba(140,255,0,.10)}

        /* Hero/header fiéis à prévia aprovada, sem depender de breakpoints utilitários */
        /* Header autossuficiente: nenhum conteúdo além de logo/nav/idiomas/Entrar/EU QUERO,
           sem depender de classes utilitárias e sem transbordo em nenhuma largura. */
        .atr-header{position:sticky;top:0;z-index:50;background:rgba(2,16,8,.95);border-bottom:1px solid rgba(255,255,255,.1)}
        .atr-header-inner{display:flex;align-items:center;gap:14px;width:100%;max-width:1440px;height:76px;margin:0 auto;padding:0 16px;box-sizing:border-box;overflow:hidden}
        .atr-header-inner>*{min-width:0}
        .atr-header-logo{flex:0 1 auto;min-width:0}
        .atr-header-logo img{max-width:132px;height:44px;object-fit:contain;object-position:left}
        .atr-nav-desktop{display:none;align-items:center;gap:22px;flex:0 1 auto;min-width:0;white-space:nowrap;font-size:13px;font-weight:600}
        .atr-header-actions{margin-left:auto;display:flex;align-items:center;gap:10px;flex:0 0 auto;white-space:nowrap}
        .atr-lang-desktop{display:none;flex:0 0 auto}
        .atr-login-desktop{display:none;flex:0 0 auto;white-space:nowrap}
        .atr-cta-header{flex:0 0 auto;white-space:nowrap}
        .atr-menu-btn{flex:0 0 auto}
        @media(min-width:768px){.atr-lang-desktop{display:block}.atr-header-inner{padding:0 24px}}
        @media(min-width:1024px){.atr-login-desktop{display:inline-flex}.atr-header-inner{padding:0 32px}}
        @media(min-width:1600px){.atr-nav-desktop{display:flex}.atr-menu-btn{display:none}}
        @media(max-width:480px){.atr-header-logo img{max-width:104px}.atr-cta-header{padding-left:14px!important;padding-right:14px!important}}
        /* Planos: só na seção de preços, grade e listas com quebra normal,
           nunca em linha única nem sobre o topo. */
        .atr-plans-section{position:static;clear:both}
        .atr-plans-grid{display:grid;grid-template-columns:1fr;gap:16px;margin-top:40px}
        @media(min-width:1024px){.atr-plans-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
        .atr-plan-card{position:relative;display:flex;flex-direction:column;min-width:0;overflow:hidden;overflow-wrap:break-word}
        .atr-plan-card ul{list-style:none;margin:24px 0 0;padding:0;display:grid;gap:12px;flex:1}
        .atr-plan-card li{display:flex;align-items:flex-start;gap:8px;min-width:0;white-space:normal;line-height:1.45}
        .atr-hero-grid{position:relative;display:grid;width:100%;grid-template-columns:1fr}
        .atr-hero-video{position:relative;width:100%;height:68vh;min-height:480px;overflow:hidden}
        .atr-hero-video video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 30%}
        @media(min-width:1024px){
          .atr-hero-grid{grid-template-columns:1fr 1fr;min-height:760px}
          .atr-hero-video{height:auto;min-height:100%}
        }
        
        .atr-pv-header{position:sticky;top:0;z-index:60;background:#020c08;border-bottom:1px solid rgba(255,255,255,.08);overflow:hidden}
        .atr-pv-header-in{display:flex;align-items:center;justify-content:space-between;gap:20px;max-width:1440px;height:76px;margin:0 auto;padding:0 20px;box-sizing:border-box}
        .atr-pv-logo{flex:0 1 auto;min-width:0;text-decoration:none}
        .atr-pv-logo img{max-width:150px;height:46px;object-fit:contain;object-position:left;display:block}
        .atr-pv-nav{display:none;align-items:center;gap:30px;margin-left:auto;white-space:nowrap}
        .atr-pv-nav a{color:rgba(255,255,255,.78);text-decoration:none;font-size:14.5px;font-weight:600}
        .atr-pv-nav a:hover{color:#caff21}
        .atr-pv-actions{display:flex;align-items:center;gap:14px;margin-left:auto;flex:0 0 auto}
        .atr-pv-lang{display:none;align-items:center;border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:4px}
        .atr-pv-lang button{border:0;background:transparent;color:rgba(255,255,255,.75);font-size:11.5px;font-weight:900;padding:6px 12px;border-radius:999px;cursor:pointer}
        .atr-pv-lang button[aria-pressed="true"]{background:#caff21;color:#061006}
        .atr-pv-cta{display:inline-flex;align-items:center;background:linear-gradient(90deg,#caff21,#2ee59d);color:#061006;font-weight:900;font-size:14px;padding:13px 24px;border-radius:999px;text-decoration:none;white-space:nowrap}
        .atr-pv-menu{display:inline-flex;background:transparent;border:1px solid rgba(255,255,255,.25);color:#fff;border-radius:10px;padding:8px;cursor:pointer}
        .atr-pv-mobile{display:grid;gap:4px;padding:14px 20px;border-top:1px solid rgba(255,255,255,.1);background:#020c08}
        .atr-pv-mobile a{color:#fff;text-decoration:none;padding:10px;border-radius:10px;font-weight:600}
        @media(min-width:640px){.atr-pv-lang{display:flex}}
        @media(min-width:1024px){.atr-pv-nav{display:flex}.atr-pv-actions{margin-left:0}.atr-pv-menu{display:none}.atr-pv-header-in{padding:0 36px}}
        .atr-pv-hero{display:grid;grid-template-columns:1fr;width:100%}
        .atr-pv-left{position:relative;z-index:2;padding:52px 22px 56px;max-width:720px;box-sizing:border-box}
        .atr-pv-eyebrow{display:inline-flex;align-items:center;gap:9px;border:1px solid rgba(202,255,33,.4);border-radius:999px;padding:8px 16px;color:#caff21;font-size:11px;font-weight:800;letter-spacing:.18em}
        .atr-pv-eyebrow i{width:7px;height:7px;border-radius:50%;background:#caff21;box-shadow:0 0 12px #caff21}
        .atr-pv-h1{margin:26px 0 0;font-size:clamp(2.7rem,5.4vw,4.9rem);font-weight:900;line-height:1.03;letter-spacing:-.035em;color:#fff}
        .atr-pv-h1 .g{color:#5ee83b}
        .atr-pv-sub{margin:26px 0 0;max-width:560px;font-size:17.5px;line-height:1.65;color:rgba(255,255,255,.72)}
        .atr-pv-proof{margin-top:34px;border:1px solid rgba(202,255,33,.35);border-radius:16px;padding:20px 22px;background:rgba(202,255,33,.04);max-width:560px;box-sizing:border-box}
        .atr-pv-proof .n{color:#5ee83b;font-size:21px;font-weight:900}
        .atr-pv-proof .l{color:rgba(255,255,255,.75);font-size:14.5px;margin-left:8px}
        .atr-pv-proof hr{border:0;border-top:1px solid rgba(255,255,255,.12);margin:14px 0}
        .atr-pv-proof a{color:#fff;text-decoration:none;font-weight:800;font-size:15px}
        .atr-pv-proof .stars{color:#f5c518;letter-spacing:3px;margin-right:10px}
        .atr-pv-proof .by{color:rgba(255,255,255,.55);font-weight:600;margin-left:12px}
        .atr-pv-bigcta{display:inline-flex;align-items:center;gap:12px;margin-top:30px;background:linear-gradient(90deg,#caff21,#2ee59d);color:#061006;font-weight:900;font-size:15px;letter-spacing:.02em;padding:19px 32px;border-radius:999px;text-decoration:none;box-shadow:0 0 38px rgba(140,255,0,.28)}
        .atr-pv-video{position:relative;overflow:hidden;height:68vh;min-height:480px;margin:0;background:#020a06}
        .atr-pv-video video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 28%;z-index:0}
        /* Degrade full: funde o video no fundo preto/verde a esquerda, no topo e na base.
           Fica acima do video (z-index) e nao bloqueia play/controles. */
        .atr-pv-video .atr-pv-fade{position:absolute;inset:0;z-index:2;pointer-events:none;background:linear-gradient(to right,#020a06 0%,rgba(2,10,6,.96) 10%,rgba(2,10,6,.78) 26%,rgba(2,10,6,.38) 46%,rgba(2,10,6,0) 68%),linear-gradient(to top,#020a06 0%,rgba(2,10,6,.72) 14%,rgba(2,10,6,0) 42%),linear-gradient(to bottom,#020a06 0%,rgba(2,10,6,.62) 12%,rgba(2,10,6,0) 34%),linear-gradient(to left,rgba(2,10,6,.45) 0%,rgba(2,10,6,0) 18%)}
        .atr-pv-play{pointer-events:auto;position:absolute;right:16%;bottom:22%;width:104px;height:104px;border-radius:50%;border:0;background:linear-gradient(145deg,#caff21,#2ee59d);color:#061006;display:grid;place-items:center;cursor:pointer;box-shadow:0 0 0 16px rgba(94,232,59,.18),0 18px 45px rgba(0,0,0,.5);z-index:3}
        @media(min-width:1024px){
          .atr-pv-hero{grid-template-columns:1.04fr .96fr;min-height:calc(100vh - 76px)}
          .atr-pv-left{margin-left:auto;width:100%;padding:64px 44px 64px 36px;align-self:center}
          .atr-pv-video{height:auto;min-height:100%}
        }
        @media (prefers-reduced-motion: reduce){
          .atr-hero-in,.atr-hero-in-2,.atr-float,.atr-marquee-track,.atr-bar,.atr-glow-dot{animation:none!important}
          .atr-reveal{opacity:1;transform:none;transition:none}
          .atr-card{transition:none}
        }
      `}</style>
      <ActivationCampaign />
      <header className="atr-pv-header">
        <div className="atr-pv-header-in">
          <a href="#inicio" aria-label="ATR SaaS Pro" className="atr-logo-plain atr-pv-logo"><AtrLogo compact /></a>
          <nav className="atr-pv-nav" aria-label="Principal">
            <a href="#plataforma">{t.navPreview[0]}</a>
            <a href="#depoimentos">{t.navPreview[1]}</a>
            <a href="#preco">{t.navPreview[2]}</a>
            <a href="#duvidas">{t.navPreview[3]}</a>
          </nav>
          <div className="atr-pv-actions">
            <div className="atr-pv-lang" role="group" aria-label="Language / Idioma">
              {LANGS.map(([code, label]) => (
                <button key={code} type="button" onClick={() => chooseLang(code)} aria-pressed={lang === code}>{label}</button>
              ))}
            </div>
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="atr-pv-cta">{t.want}</a>
            <button aria-label={menuOpen ? "Fechar menu" : "Abrir menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)} className="atr-pv-menu">
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav id="atr-saas-mobile-nav" aria-label="Menu" className="atr-pv-mobile">
            <a href="#plataforma" onClick={() => setMenuOpen(false)}>{t.navPreview[0]}</a>
            <a href="#depoimentos" onClick={() => setMenuOpen(false)}>{t.navPreview[1]}</a>
            <a href="#preco" onClick={() => setMenuOpen(false)}>{t.navPreview[2]}</a>
            <a href="#duvidas" onClick={() => setMenuOpen(false)}>{t.navPreview[3]}</a>
            <Link to="/planos" onClick={() => setMenuOpen(false)}>{t.plansLabel}</Link>
            <Link to="/login" onClick={() => setMenuOpen(false)}>{t.login}</Link>
            <Link to="/registrar" onClick={() => setMenuOpen(false)}>{t.start}</Link>
          </nav>
        )}
      </header>

      <main>
        <section id="inicio" className="relative isolate scroll-mt-[88px] overflow-hidden border-b border-[#315c28]/35 bg-[#020a06]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_19%,rgba(166,255,0,.18),transparent_32%),radial-gradient(ellipse_at_56%_65%,rgba(0,168,83,.12),transparent_48%)]" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(115deg,transparent_25%,rgba(177,255,30,.12)_45%,transparent_67%)]" />
          <div className="atr-pv-hero">
            <div className="atr-pv-left">
              <span className="atr-pv-eyebrow"><i />{t.eyebrowPreview}</span>
              <h1 className="atr-pv-h1">{t.h1a} <span className="g">{t.h1b} {t.h1c}</span></h1>
              <p className="atr-pv-sub">{t.heroPreview}</p>
              <div className="atr-pv-proof">
                <div><span className="n">+150</span><span className="l">{t.socialProof[0].replace("+150 ", "")}</span></div>
                <hr />
                <a href="https://share.google/Zl4h9sNGft4JbGT8c" target="_blank" rel="noopener noreferrer">
                  <span className="stars" aria-hidden="true">★★★★★</span>{t.socialProof[1]}<span className="by">{t.proofBy}</span>
                </a>
              </div>
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="atr-pv-bigcta">{t.wantTest} <ArrowRight size={18} /></a>
            </div>
            <figure className="atr-pv-video">
              <video ref={videoRef} src="/videos/avatar-saas.mp4" poster="/videos/Capa%20do%20avatar.jfif" title={t.videoTitle} controls={videoPlaying} playsInline preload="none"
                onPlay={() => setVideoPlaying(true)} onPause={() => setVideoPlaying(false)} onEnded={() => setVideoPlaying(false)} />
              <div aria-hidden="true" className="atr-pv-fade" />
              {!videoPlaying && (
                <button type="button" aria-label={t.videoTitle} className="atr-pv-play" onClick={() => videoRef.current && videoRef.current.play()}>
                  <Play size={40} fill="currentColor" />
                </button>
              )}
            </figure>
          </div>
          <div className="atr-marquee relative overflow-hidden border-t border-white/10 bg-[#02110a]/80 py-4" aria-hidden="true">
            <div className="atr-marquee-track text-sm font-black uppercase tracking-[.2em] text-white/55">
              {[0,1].map(copy => (
                <span key={copy} className="flex flex-nowrap" aria-hidden={copy===1}>
                  {t.marquee.map((item, i) => (
                    <span key={i} className="atr-marquee-item">{item}<Sparkles size={15} className="text-[#caff21]" /></span>
                  ))}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="border-b border-[#2b5535]/45 bg-[#02110a]">
          <div className="mx-auto grid max-w-[1440px] gap-6 px-5 py-8 lg:grid-cols-[210px_1fr] lg:items-center lg:px-10">
            <p className="text-[11px] font-semibold uppercase leading-5 tracking-[.17em] text-white/75">{t.segmentsTitle}</p>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7 lg:gap-3">
              {t.segments.map((label, i) => {
                const Icon = SEGMENT_ICONS[i];
                return (
                  <div key={label} className="atr-reveal flex min-h-[60px] flex-col items-center justify-center gap-2 text-center text-xs text-white/80" style={{ transitionDelay: `${i * 50}ms` }}>
                    <Icon size={24} strokeWidth={1.5} className="text-white/90" /><span>{label}</span>
                  </div>
                );
              })}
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
              <p className="mt-2 text-sm leading-6 text-white/70">{t.initialPrice} · {t.loyalty} · {t.free30}</p>{fxNotice&&<p className="mt-2 text-xs text-white/70" role="status">{fxNotice}</p>}
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#caff21] px-5 py-3 text-sm font-black text-[#061006]">{t.want} <ArrowRight size={16} /></a>
            </article>
          </div>
        </section>

        <section id="plataforma" className="mx-auto max-w-[1440px] scroll-mt-[88px] px-5 pb-24 lg:px-10">
          <Heading eyebrow={t.platformEyebrow} title={t.platformTitle}>
            <p className="mt-5 max-w-2xl text-[15px] leading-7 text-white/70">{t.platformText}</p>
          </Heading>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {t.modules.map((label, i) => (
              <article key={label} className="atr-reveal atr-card relative overflow-hidden rounded-2xl border border-white/10 bg-[#0a0d0b] p-6" style={{ transitionDelay: `${(i % 3) * 70}ms` }}>
                <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-lime-400/10 blur-2xl" />
                <p className="relative text-sm font-black text-[#7ee787]">{String(i + 1).padStart(2, "0")}</p>
                <h3 className="relative mt-3 text-lg font-black">{label}</h3>
              </article>
            ))}
          </div>
          <Link to="/registrar" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#2ee59d] px-7 py-3.5 text-sm font-black text-[#04150c] transition hover:bg-[#5ff0b8]">
            {t.startNow} <ArrowRight size={16} />
          </Link>
        </section>

        <section id="depoimentos" className="scroll-mt-[88px] border-y border-white/10 bg-[#03120a]">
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

        <section id="preco" className="atr-plans-section mx-auto max-w-[1440px] scroll-mt-[88px] px-5 py-20 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Heading eyebrow={t.plansEyebrow} title={t.plansTitle}>
              <p className="mt-5 max-w-2xl text-[15px] leading-7 text-white/70">{t.plansText}</p>
            </Heading>
            <div className="flex flex-col items-start gap-3 sm:items-end">
              {currencyButtons}
              {currency !== "BRL" && (
                <p className="text-[11px] leading-5 text-white/45">
                  {fxNotice}
                </p>
              )}
            </div>
          </div>
          <div className="atr-plans-grid mt-10 grid gap-4 lg:grid-cols-3">
            {t.plans.map(([name, items, limits], i) => (
              <article key={name} className={`atr-plan-card atr-reveal atr-card relative flex flex-col overflow-hidden rounded-[24px] border p-7 ${i === 0 ? "border-[#caff21]/60 bg-[linear-gradient(150deg,#123d1c,#04130b)] shadow-[0_0_50px_rgba(140,255,0,.12)]" : "border-white/12 bg-[#05170e]"}`} style={{ transitionDelay: `${i * 80}ms` }}>
                <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-lime-400/10 blur-3xl" />
                <h3 className="relative text-lg font-black">{name}</h3>
                <p className="relative mt-4 text-5xl font-black tracking-tight text-[#caff21]">
                  {i === 0 && <span className="mr-2 align-middle text-xs font-bold uppercase tracking-wider text-white/60">{t.fromPrice}</span>}
                  {formatPrice(PLAN_PRICES_BRL[i])}<span className="text-sm font-bold text-white/70">{t.month}</span>
                </p>
                {i === 0 && <p className="relative mt-2 text-xs font-semibold text-white/65">{t.initialPrice} · {t.loyalty} · {t.free30}</p>}
                <ul className="relative mt-6 grid flex-1 gap-3 text-sm font-medium text-white/80">
                  {items.map((item) => (
                    <li key={item} className="flex items-start gap-2"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#caff21]" />{item}</li>
                  ))}
                  <li className="flex items-start gap-2"><Users size={17} className="mt-0.5 shrink-0 text-[#caff21]" />{limits}</li>
                </ul>
                <Link to="/registrar" className={`relative mt-7 inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-black transition ${i === 0 ? "bg-[#caff21] text-[#061006] hover:bg-[#ddff5b]" : "border border-white/30 text-white hover:border-[#caff21]"}`}>
                  {t.createAccount} <ArrowRight size={16} />
                </Link>
              </article>
            ))}
          </div>
          <div className="atr-reveal mt-6 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-white/10 bg-[#06150e] p-6">
            <ul className="grid gap-1.5 text-xs leading-5 text-white/55">
              {t.planConditions.map((c) => <li key={c}>{c}</li>)}
            </ul>
            <div className="flex flex-wrap gap-3">
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[50px] items-center gap-2 rounded-full bg-[#caff21] px-6 py-3 text-sm font-black text-[#061006] shadow-[0_0_30px_rgba(187,255,0,.22)] transition hover:bg-[#ddff5b]">
                <MessageCircle size={17} /> {t.want}
              </a>
              <Link to="/planos" className="inline-flex min-h-[50px] items-center gap-2 rounded-full border border-white/30 px-6 py-3 text-sm font-bold transition hover:border-[#caff21]">
                {t.seePlans} <ArrowRight size={16} />
              </Link>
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
            <div className="atr-logo-plain rounded-none border-0 bg-transparent shadow-none ring-0"><AtrLogo /></div>
            <p className="mt-5 max-w-xs text-sm leading-6 text-white/55">{t.footerText}</p>
            <a href="https://atrstudio.com.br" target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[#caff21]">{t.meetAtr} <ArrowRight size={14} /></a>
            <a href="https://www.instagram.com/atrstudioof/" target="_blank" rel="noopener noreferrer" className="mt-3 block text-sm font-bold text-white/75 transition hover:text-[#caff21]">@atrstudioof</a>
          </div>
          {t.footerCols.map(([title, links]) => (
            <div key={title}>
              <h3 className="text-sm font-bold text-white">{title}</h3>
              <nav className="mt-5 grid gap-3 text-sm text-white/60">
                {links.map(([label, href]) => href.startsWith("#") ? (
                  <a key={href + label} className="hover:text-[#caff21]" href={href}>{label}</a>
                ) : (
                  <Link key={href + label} className="hover:text-[#caff21]" to={href}>{label}</Link>
                ))}
              </nav>
            </div>
          ))}
        </div>
        <div className="mx-auto max-w-[1440px] border-t border-white/10 px-5 py-7 lg:px-10">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-[#caff21]">{t.techTitle}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {[["React", "https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/react/react-original.svg"], ["Supabase", "https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/supabase/supabase-original.svg"], ["Vercel", "https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/vercel/vercel-original.svg"]].map(([name, url]) => (
              <div key={name} className="inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-4 py-2.5">
                <img loading="lazy" src={url} alt="" className="h-5 w-5 object-contain" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                <span className="text-xs font-bold text-white/75">{name}</span>
              </div>
            ))}
            <div className="inline-flex min-h-[42px] shrink-0 items-center whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-white/75">{t.asaasLabel}</div>
          </div>
          {t.techNotes.map((note) => (
            <p key={note} className="mt-3 max-w-4xl text-[11px] leading-5 text-white/45">{note}</p>
          ))}
        </div>
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-3 border-t border-white/10 px-5 py-6 text-xs text-white/45 sm:flex-row lg:px-10">
          <span>© {new Date().getFullYear()} ATR Studio · ATR SaaS Pro. {t.rights}</span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link to="/politicas" className="hover:text-[#caff21]">{t.policies}</Link>
            <a href="https://atrstudio.com.br/" target="_blank" rel="noopener noreferrer" aria-label={`${t.developed} — atrstudio.com.br`} className="inline-flex items-center gap-2 font-semibold text-white/65 transition hover:text-[#caff21]"><img src="https://atrstudio.com.br/favicon.ico" alt="" loading="lazy" width="20" height="20" className="h-5 w-5 rounded object-contain" onError={(e) => { e.currentTarget.style.display = "none"; }} /><span>{t.developed}</span> <ArrowRight size={13} /></a>
          </div>
        </div>
      </footer>
      <a href={waHref} target="_blank" rel="noopener noreferrer" aria-label={t.waSticky}
        className="fixed bottom-4 right-4 z-40 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#caff21] px-5 py-3 text-sm font-black text-[#061006] shadow-[0_12px_35px_rgba(0,0,0,.55),0_0_30px_rgba(187,255,0,.35)] transition hover:bg-[#ddff5b] md:hidden"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
        <MessageCircle size={19} />{t.waSticky}
      </a>
    </div>
  );
}
