import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Layers, ArrowRight, Users, FolderKanban, CheckSquare, Wallet, Boxes, Headphones,
  ShoppingCart, Truck, Workflow, LayoutDashboard, Check,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { Moon, Sun } from "lucide-react";

const FLOW = ["LEAD", "PROPOSTA", "VENDA", "PROJETO", "TAREFAS", "MATERIAIS", "EXECUÇÃO", "FATURAMENTO", "LUCRO"];

const MODULES = [
  { icon: LayoutDashboard, t: "Dashboard", d: "Faturamento, margem, projetos, tarefas atrasadas e produtividade em uma tela." },
  { icon: Users, t: "CRM", d: "Lead → contato → oportunidade → proposta → venda, com pipeline e follow-ups." },
  { icon: FolderKanban, t: "Projetos", d: "Proposta aprovada gera projeto, checklist, tarefas e cobrança automaticamente." },
  { icon: CheckSquare, t: "Tarefas", d: "Responsável, prazo, prioridade, horas e dependências ligadas ao projeto." },
  { icon: Wallet, t: "Financeiro", d: "Contas a receber e pagar, inadimplência e rentabilidade real por projeto." },
  { icon: Boxes, t: "Estoque", d: "Entradas, saídas e material aplicado no projeto virando custo real." },
  { icon: Headphones, t: "Atendimento", d: "Tickets, SLA, técnicos e base de conhecimento." },
  { icon: ShoppingCart, t: "Compras", d: "Necessidade → cotação → pedido → recebimento → estoque." },
  { icon: Truck, t: "Locação", d: "Equipamentos, reservas, contratos, devolução e manutenção." },
  { icon: Workflow, t: "Automação", d: "QUANDO isso acontecer, FAÇA aquilo. Workflows por segmento." },
];

const SEGMENTS = [
  ["Engenharia", "Projetos + Gantt + medições"],
  ["Indústria", "Produção + estoque + projetos"],
  ["Serviços", "CRM + projetos + atendimento"],
  ["Assistência técnica", "OS + técnicos + estoque"],
  ["Instalação", "Projetos + materiais + equipes"],
  ["Agências", "Clientes + projetos + tarefas"],
  ["Distribuidoras", "Vendas + estoque + financeiro"],
  ["Consultorias", "CRM + propostas + projetos"],
];

export default function Landing() {
  const { theme, toggle } = useTheme();
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border glass">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-primary text-primary-foreground">
            <Layers size={17} />
          </div>
          <span className="font-display text-sm font-bold tracking-tight">ATR SAAS</span>
          <nav className="ml-8 hidden gap-6 text-sm text-muted-foreground md:flex">
            <a href="#fluxo" className="transition-colors hover:text-foreground" data-testid="nav-link-fluxo">Fluxo</a>
            <a href="#modulos" className="transition-colors hover:text-foreground" data-testid="nav-link-modulos">Módulos</a>
            <a href="#segmentos" className="transition-colors hover:text-foreground" data-testid="nav-link-segmentos">Segmentos</a>
          </nav>
          <button onClick={toggle} data-testid="landing-theme-toggle"
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:text-foreground">
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link to="/login" data-testid="landing-login-link"
            className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground sm:block">
            Entrar
          </Link>
          <Link to="/registrar" data-testid="landing-cta-header"
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
            Começar agora
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden border-b border-border grid-bg">
        <div className="mx-auto grid max-w-6xl gap-14 px-5 py-20 md:py-28 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              Plataforma de Operações Empresariais
            </span>
            <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Sua empresa inteira.
              <br />
              <span className="text-primary">Um único fluxo de trabalho.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base text-muted-foreground">
              CRM, projetos, tarefas, vendas, estoque, atendimento e financeiro conectados em uma única plataforma.
              Sem planilhas, sistemas desconectados e retrabalho.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/registrar" data-testid="hero-cta-primary"
                className="group inline-flex items-center gap-2 rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
                Começar agora
                <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <a href="#modulos" data-testid="hero-cta-secondary"
                className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-6 py-3 text-sm font-semibold transition-colors hover:bg-secondary">
                Conhecer a plataforma
              </a>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-2 text-xs text-muted-foreground">
              {["Multi-empresa", "Desktop e mobile", "Rentabilidade por projeto"].map((x) => (
                <span key={x} className="inline-flex items-center gap-1.5">
                  <Check size={13} className="text-primary" /> {x}
                </span>
              ))}
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7, delay: 0.15 }}
            className="rounded-xl border border-border bg-card p-6 shadow-sm">
            <p className="font-display text-sm font-semibold tracking-tight">Do primeiro contato ao resultado financeiro</p>
            <div className="mt-5 space-y-1.5">
              {FLOW.map((step, i) => (
                <motion.div key={step} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3 + i * 0.07 }}
                  className="flex items-center gap-3 rounded-md border border-border/60 bg-background px-3 py-2">
                  <span className="font-mono text-[10px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                  <span className="text-xs font-semibold tracking-wide">{step}</span>
                  <span className={`ml-auto h-1.5 w-1.5 rounded-full ${i === FLOW.length - 1 ? "bg-emerald-500" : "bg-primary/60"}`} />
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      <section id="fluxo" className="border-b border-border">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            A promessa não é "+30 ferramentas".
          </h2>
          <p className="mt-3 max-w-2xl text-base text-muted-foreground">
            É um fluxo único: a venda aprovada cria o projeto, o projeto gera as tarefas, as tarefas consomem
            materiais, e o financeiro devolve o lucro real de cada operação.
          </p>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              ["Rentabilidade real", "Venda menos materiais, mão de obra e despesas. O lucro de cada projeto, não só o faturamento."],
              ["Automação de workflow", "Quando a proposta for aprovada: criar projeto, checklist, tarefas e cobrança."],
              ["Operação sem retrabalho", "Um dado é lançado uma única vez e percorre todos os módulos."],
            ].map(([t, d], i) => (
              <motion.div key={t} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="rounded-lg border border-border bg-card p-6 transition-transform hover:-translate-y-0.5">
                <p className="font-display text-base font-semibold tracking-tight">{t}</p>
                <p className="mt-2 text-sm text-muted-foreground">{d}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section id="modulos" className="border-b border-border bg-secondary/30">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">10 áreas, um só sistema</h2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map(({ icon: Icon, t, d }, i) => (
              <motion.div key={t} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ delay: (i % 3) * 0.08 }} data-testid={`module-card-${t.toLowerCase()}`}
                className="rounded-lg border border-border bg-card p-5 transition-transform hover:-translate-y-0.5">
                <Icon size={18} className="text-primary" />
                <p className="mt-4 font-display text-base font-semibold tracking-tight">{t}</p>
                <p className="mt-1.5 text-sm text-muted-foreground">{d}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section id="segmentos" className="border-b border-border">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Feito para operações reais</h2>
          <div className="mt-10 divide-y divide-border border-y border-border">
            {SEGMENTS.map(([seg, uso]) => (
              <div key={seg} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-display text-sm font-semibold tracking-tight">{seg}</p>
                <p className="text-sm text-muted-foreground">{uso}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="rounded-2xl border border-border bg-card p-10 md:p-14">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Comece com a operação inteira conectada.
          </h2>
          <p className="mt-4 max-w-xl text-base text-muted-foreground">
            Crie o ambiente da sua empresa em segundos e veja o fluxo do lead ao lucro funcionando.
          </p>
          <Link to="/registrar" data-testid="footer-cta"
            className="mt-8 inline-flex items-center gap-2 rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
            Começar agora <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <footer className="border-t border-border py-8">
        <div className="mx-auto max-w-6xl px-5 text-xs text-muted-foreground">
          © {new Date().getFullYear()} ATR SAAS — Plataforma de Operações Empresariais.
        </div>
      </footer>
    </div>
  );
}
