import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bot, Check, ListChecks, Mic, MicOff, Send, ShieldCheck, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { engajarAccess } from "@/features/engajar/access.mjs";
import { http, requestError } from "@/lib/api";
import { createNeuralVoice } from "@/features/assistant/neural-voice.mjs";
import "./atr-ai-window.css";

// Janela paralela da IA da ATR. Não altera layout, rotas, permissões nem login:
// monta ao lado do SaaS, só para o super admin já reconhecido pelo frontend
// (engajarAccess) e confirmado pelo endpoint privado /ai/mr-atr/access.
// Executa só o que o frontend alcança: navegar módulos, ler a tela visível,
// auditar módulos um a um e conversar pelo /ai/chat já existente.
// Ação de escrita/externa só sai depois de confirmação explícita na janela.

const MODULES = [
  ["Dashboard", "/app"], ["Inteligência", "/app/inteligencia"], ["Assistente IA", "/app/assistente-ia"],
  ["Agenda", "/app/agenda"], ["Cobrança", "/app/cobranca"], ["Contratos", "/app/contratos"],
  ["Saúde das integrações", "/app/saude-integracoes"], ["Integrações", "/app/integracoes"],
  ["Conta Google", "/app/conta-google"], ["Webhooks", "/app/webhooks"], ["Segurança e acessos", "/app/seguranca-acessos"],
  ["CRM", "/app/crm"], ["Gestão da Agência", "/app/gestao-agencia"], ["SEO", "/app/seo"],
  ["Tráfego pago", "/app/trafego-pago"], ["Contas Ads", "/app/contas-ads"], ["Campanhas", "/app/campanhas"],
  ["Follow-up", "/app/follow-up"], ["Propostas", "/app/propostas"], ["Clientes", "/app/clientes"],
  ["Serviços", "/app/servicos"], ["ATR Shop", "/app/atr-shop"], ["Projetos", "/app/projetos"],
  ["Produção", "/app/producao"], ["Tarefas", "/app/tarefas"], ["Capacidade", "/app/capacidade"],
  ["Financeiro", "/app/financeiro"], ["Estoque", "/app/estoque"], ["Atendimento", "/app/atendimento"],
  ["Compras", "/app/compras"], ["Locação", "/app/locacao"], ["WhatsApp", "/app/whatsapp"],
  ["Automação", "/app/automacao"], ["Documentos", "/app/documentos"], ["Relatórios de serviços", "/app/relatorios-servicos"],
  ["Planos", "/app/planos"], ["Equipe", "/app/equipe"], ["Configurações", "/app/configuracoes"],
  ["Super Admin", "/app/super-admin"], ["Caçador de leads", "/app/cacador-leads"], ["Engajar", "/app/engajar"],
  ["Social Studio", "/app/social-studio"], ["Auditor de site", "/app/auditor-site"],
];
const STATE_COLOR = { idle: "#22d3ee", listening: "#34d399", thinking: "#a78bfa", executing: "#fbbf24", confirming: "#fb7185", speaking: "#5b8cff", error: "#f87171" };
const WRITE_RE = /^\s*\/(?:criar|gerar|registrar)\s/i;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const now = () => new Date().toLocaleTimeString("pt-BR", { hour12: false });

function readVisibleScreen() {
  const outside = (el) => !el.closest("[data-atr-ai]");
  const headings = Array.from(document.querySelectorAll("main h1, main h2, h1"))
    .filter(outside).map((el) => el.innerText.trim()).filter(Boolean).slice(0, 6);
  const alerts = Array.from(document.querySelectorAll("[role='alert']"))
    .filter(outside).map((el) => el.innerText.trim()).filter(Boolean).slice(0, 4);
  const main = document.querySelector("main");
  const text = (main ? main.innerText : "").replace(/\s+/g, " ").trim();
  const loading = /carregando/i.test(text.slice(0, 400));
  return { headings, alerts, loading, excerpt: text.slice(0, 600), chars: text.length };
}

export default function AtrAiWindow() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const owner = engajarAccess(user);
  const [access, setAccess] = useState("checking");
  const [open, setOpen] = useState(false);
  const [state, setState] = useState("idle");
  const [messages, setMessages] = useState([]);
  const [steps, setSteps] = useState([]);
  const [queue, setQueue] = useState([]);
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [auditing, setAuditing] = useState(false);

  const threadId = useRef(null);
  const chain = useRef(Promise.resolve());
  const recognition = useRef(null);
  const neural = useRef(null);
  const neuralBusy = useRef(false);
  const auditCancel = useRef(false);
  const stateRef = useRef("idle");
  const canvasRef = useRef(null);
  const logRef = useRef(null);
  const seq = useRef(0);

  const setPhase = useCallback((next) => { stateRef.current = next; setState(next); }, []);

  useEffect(() => {
    if (!owner) { setAccess("denied"); return undefined; }
    const controller = new AbortController();
    http.get("/ai/mr-atr/access", { signal: controller.signal })
      .then(({ data }) => setAccess(data?.allowed === true && data.tenant_id === user?.tenant_id ? "ready" : "denied"))
      .catch(() => setAccess("error"));
    return () => controller.abort();
  }, [owner, user?.tenant_id]);

  useEffect(() => () => {
    recognition.current?.abort?.();
    neural.current?.close?.();
  }, []);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, steps, open]);

  // Núcleo de partículas: esfera girando, cor e energia pelo estado.
  useEffect(() => {
    if (!open) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    const points = [];
    for (let i = 0; i < 420; i += 1) {
      const y = 1 - (i / 419) * 2;
      const radius = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * 2.399963;
      points.push([Math.cos(theta) * radius, y, Math.sin(theta) * radius]);
    }
    let frame = 0;
    let angle = 0;
    const draw = () => {
      const size = canvas.width;
      const center = size / 2;
      const energy = stateRef.current === "idle" ? 0.006 : 0.02;
      angle += energy;
      ctx.clearRect(0, 0, size, size);
      const color = STATE_COLOR[stateRef.current] || STATE_COLOR.idle;
      const pulse = 1 + Math.sin(Date.now() / 420) * (stateRef.current === "idle" ? 0.02 : 0.07);
      const scale = center * 0.82 * pulse;
      const sorted = points.map(([x, y, z]) => {
        const rx = x * Math.cos(angle) + z * Math.sin(angle);
        const rz = -x * Math.sin(angle) + z * Math.cos(angle);
        return [center + rx * scale, center + y * scale, rz];
      }).sort((a, b) => a[2] - b[2]);
      for (const [px, py, pz] of sorted) {
        ctx.globalAlpha = 0.25 + ((pz + 1) / 2) * 0.75;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, 1 + ((pz + 1) / 2) * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const addMessage = useCallback((role, content) => {
    seq.current += 1;
    setMessages((current) => current.concat({ id: seq.current, role, content }));
  }, []);

  const addStep = useCallback((label) => {
    seq.current += 1;
    const id = seq.current;
    const started = Date.now();
    setSteps((current) => current.concat({ id, label, status: "running", detail: "", time: now(), ms: null }));
    return {
      ok(detail = "") {
        setSteps((current) => current.map((s) => (s.id === id ? { ...s, status: "ok", detail, ms: Date.now() - started } : s)));
      },
      fail(detail) {
        setSteps((current) => current.map((s) => (s.id === id ? { ...s, status: "fail", detail, ms: Date.now() - started } : s)));
      },
    };
  }, []);

  const enqueue = useCallback((label, job) => {
    seq.current += 1;
    const id = seq.current;
    setQueue((current) => current.concat({ id, label, status: "aguardando" }));
    chain.current = chain.current.then(async () => {
      setQueue((current) => current.map((q) => (q.id === id ? { ...q, status: "executando" } : q)));
      try {
        await job();
        setQueue((current) => current.map((q) => (q.id === id ? { ...q, status: "concluído" } : q)));
      } catch (error) {
        setQueue((current) => current.map((q) => (q.id === id ? { ...q, status: "falhou" } : q)));
        addMessage("ai", `Falhou: ${label}. Motivo exato: ${error?.message || "erro desconhecido"}`);
        setPhase("error");
      }
    });
    return chain.current;
  }, [addMessage, setPhase]);

  const speak = useCallback((text) => {
    if (!voiceOn || !neural.current || neuralBusy.current) return;
    try {
      neuralBusy.current = true;
      setPhase("speaking");
      neural.current.speak(String(text).replace(/[*#_]/g, "").slice(0, 1200));
    } catch {
      neuralBusy.current = false;
      setVoiceNote("Voz neural ocupada ou indisponível agora. Resposta ficou em texto.");
      setPhase("idle");
    }
  }, [voiceOn, setPhase]);

  function toggleVoice() {
    if (voiceOn) {
      neural.current?.close?.();
      neural.current = null;
      neuralBusy.current = false;
      setVoiceOn(false);
      setVoiceNote("Voz desligada. Respondo em texto.");
      setPhase("idle");
      return;
    }
    if (!window.confirm("Ativar a voz neural local? No primeiro uso ela baixa cerca de 115 MB do modelo e roda no seu dispositivo, sem voz robótica do navegador.")) return;
    try {
      neural.current = createNeuralVoice({
        onProgress: (percent) => setVoiceNote(percent === null ? "Voz neural pronta." : `Baixando modelo de voz: ${percent}%`),
        onReady: () => setVoiceNote("Voz neural pronta. Falo as respostas."),
        onAudio: () => setPhase("speaking"),
        onEnd: () => { neuralBusy.current = false; setPhase("idle"); },
        onError: (stage) => {
          neuralBusy.current = false;
          setVoiceOn(false);
          setVoiceNote(stage === "download" ? "Modelo de voz não terminou de baixar. Sigo em texto." : "Voz neural falhou. Sigo em texto, sem voz robótica.");
          setPhase("idle");
        },
      });
      setVoiceOn(true);
      setVoiceNote("Preparando voz neural…");
    } catch {
      setVoiceNote("Voz neural indisponível neste navegador. Sigo em texto, sem voz robótica.");
    }
  }

  const goToModule = useCallback(async (name, path) => {
    const step = addStep(`Abrir módulo ${name} (${path})`);
    setPhase("executing");
    navigate(path);
    await wait(1100);
    const screen = readVisibleScreen();
    if (window.location.pathname !== path) {
      step.fail(`Rota não confirmada: navegador está em ${window.location.pathname}.`);
      throw new Error(`não consegui abrir ${name}: rota atual ${window.location.pathname}`);
    }
    step.ok(screen.headings.length ? `Tela: ${screen.headings.join(" · ")}` : "Tela aberta, sem título visível.");
    return screen;
  }, [addStep, navigate, setPhase]);

  const auditAll = useCallback(async () => {
    auditCancel.current = false;
    setAuditing(true);
    const origin = window.location.pathname;
    const results = [];
    addMessage("ai", `Auditoria de ${MODULES.length} módulos começando. Vou abrir um por um, ler a tela visível e registrar cada passo. Nada é alterado.`);
    for (const [name, path] of MODULES) {
      if (auditCancel.current) {
        addMessage("ai", "Auditoria cancelada por você.");
        break;
      }
      const step = addStep(`Auditar ${name}`);
      setPhase("executing");
      try {
        navigate(path);
        await wait(1100);
        const screen = readVisibleScreen();
        if (window.location.pathname !== path) throw new Error(`redirecionou para ${window.location.pathname}`);
        if (screen.alerts.length) throw new Error(screen.alerts.join(" | "));
        if (!screen.headings.length && screen.chars < 40) throw new Error("tela sem título e quase sem conteúdo visível");
        step.ok(screen.headings.slice(0, 3).join(" · ") || `${screen.chars} caracteres visíveis`);
        results.push({ name, ok: true });
      } catch (error) {
        step.fail(error.message);
        results.push({ name, ok: false, error: error.message });
      }
    }
    navigate(origin.startsWith("/app") ? origin : "/app");
    setAuditing(false);
    setPhase("idle");
    const failed = results.filter((r) => !r.ok);
    const summary = `Auditoria terminou: ${results.length - failed.length}/${results.length} módulos abriram e responderam na tela.${failed.length ? ` Falhas: ${failed.map((f) => `${f.name} (${f.error})`).join("; ")}.` : " Nenhuma falha visível."}`;
    addMessage("ai", summary);
    speak(summary);
  }, [addMessage, addStep, navigate, setPhase, speak]);

  const askAi = useCallback(async (text, confirmed) => {
    const step = addStep(confirmed ? "Enviar comando confirmado ao SaaS" : "Consultar IA do SaaS (/ai/chat)");
    setPhase("thinking");
    try {
      const { data } = await http.post("/ai/chat", {
        thread_id: threadId.current,
        message: text,
        mr_atr: true,
        confirmed: Boolean(confirmed),
        use_ai: false,
      }, { timeout: 30000 });
      if (!data?.thread_id || typeof data?.message?.content !== "string") throw new Error("resposta não confirmada pelo SaaS");
      threadId.current = data.thread_id;
      step.ok("Resposta recebida e registrada na conversa.");
      addMessage("ai", data.message.content);
      setPhase("idle");
      speak(data.message.content);
    } catch (error) {
      const detail = error.response ? requestError(error, "Não foi possível consultar a IA do SaaS.") : error.message;
      step.fail(detail);
      throw new Error(detail);
    }
  }, [addMessage, addStep, setPhase, speak]);

  const handleText = useCallback(async (raw) => {
    const text = String(raw || "").trim();
    if (!text) return;
    addMessage("user", text);
    const lower = text.toLowerCase();
    if (/audit(ar|oria)/.test(lower) && /(tudo|módulos|modulos|saas|geral)/.test(lower)) {
      await auditAll();
      return;
    }
    const target = MODULES.find(([name]) => lower.includes(name.toLowerCase()));
    if (target && /(abre|abrir|vai|ir para|navega|mostra|entra)/.test(lower)) {
      const screen = await goToModule(target[0], target[1]);
      const reply = `${target[0]} aberto. ${screen.headings.length ? `Na tela: ${screen.headings.join(" · ")}.` : ""}${screen.alerts.length ? ` Alertas visíveis: ${screen.alerts.join(" | ")}` : ""}`;
      addMessage("ai", reply);
      setPhase("idle");
      speak(reply);
      return;
    }
    if (WRITE_RE.test(text)) {
      setPhase("confirming");
      setPendingConfirm(text);
      addMessage("ai", "Isso grava no SaaS. Confirma antes de eu executar?");
      return;
    }
    await askAi(text, false);
  }, [addMessage, askAi, auditAll, goToModule, setPhase, speak]);

  function submit(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput("");
    enqueue(text.slice(0, 60), () => handleText(text));
  }

  // Microfone: clicar só escuta. Nunca fala por cima, nem no erro.
  function toggleMic() {
    if (listening) {
      recognition.current?.stop?.();
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      addMessage("ai", "Este navegador não oferece reconhecimento de voz. Use o texto ou abra no Chrome/Edge.");
      return;
    }
    neural.current?.close?.();
    if (voiceOn) { neural.current = null; neuralBusy.current = false; setVoiceOn(false); setVoiceNote("Voz pausada para ouvir você. Reative no botão de voz."); }
    try {
      const rec = new Recognition();
      recognition.current = rec;
      rec.lang = "pt-BR";
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const results = Array.from(event.results);
        const interim = results.map((r) => r[0]?.transcript || "").join(" ").trim();
        if (interim) setInput(interim);
        const finalText = results.filter((r) => r.isFinal).map((r) => r[0]?.transcript || "").join(" ").trim();
        if (finalText) {
          setInput("");
          enqueue(finalText.slice(0, 60), () => handleText(finalText));
        }
      };
      rec.onerror = (event) => {
        setListening(false);
        setPhase("idle");
        addMessage("ai", event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "Microfone bloqueado pelo navegador. Permita o microfone nas permissões do site e toque de novo."
          : event.error === "audio-capture"
            ? "Nenhum microfone disponível neste aparelho."
            : "Não consegui ouvir. Toque no microfone e fale de novo, ou use o texto.");
      };
      rec.onend = () => {
        setListening(false);
        if (stateRef.current === "listening") setPhase("idle");
        recognition.current = null;
      };
      rec.start();
      setListening(true);
      setPhase("listening");
    } catch {
      setListening(false);
      setPhase("idle");
      addMessage("ai", "Não consegui abrir o microfone. Confira a permissão do navegador.");
    }
  }

  if (!owner || access !== "ready" || !location.pathname.startsWith("/app")) return null;

  if (!open) {
    return (
      <button type="button" data-atr-ai className="atr-ai-fab" onClick={() => setOpen(true)} aria-label="Abrir IA da ATR">
        <Bot size={20} /> IA da ATR
      </button>
    );
  }

  const phaseLabel = {
    idle: "Pronta. Peça, fale ou audite.",
    listening: "Ouvindo você…",
    thinking: "Pensando…",
    executing: "Executando no SaaS…",
    confirming: "Aguardando seu sim.",
    speaking: "Falando…",
    error: "Algo falhou. Veja o passo em vermelho.",
  }[state];

  return (
    <aside data-atr-ai className="atr-ai-panel" aria-label="IA da ATR, janela paralela">
      <header className="atr-ai-head">
        <div>
          <strong>IA da ATR</strong>
          <small><ShieldCheck size={12} /> Janela paralela · só super admin · nada muda sem seu sim</small>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Fechar IA da ATR"><X size={18} /></button>
      </header>

      <div className="atr-ai-core">
        <canvas ref={canvasRef} width={180} height={180} aria-hidden="true" />
        <p role="status">{phaseLabel}</p>
        <div className="atr-ai-core-actions">
          <button type="button" onClick={toggleMic} className={listening ? "is-live" : ""}>
            {listening ? <MicOff size={16} /> : <Mic size={16} />} {listening ? "Parar de ouvir" : "Falar"}
          </button>
          <button type="button" onClick={toggleVoice}>
            {voiceOn ? <VolumeX size={16} /> : <Volume2 size={16} />} {voiceOn ? "Silenciar" : "Voz neural"}
          </button>
          {auditing
            ? <button type="button" onClick={() => { auditCancel.current = true; }}>Cancelar auditoria</button>
            : <button type="button" onClick={() => enqueue("Auditar tudo", auditAll)}><ListChecks size={16} /> Auditar tudo</button>}
        </div>
        {voiceNote ? <small className="atr-ai-note">{voiceNote}</small> : null}
      </div>

      <div className="atr-ai-quick">
        {["Resumo executivo da empresa", "Analise o financeiro", "Abre o Caçador de leads", "Abre o Engajar", "Abre o SEO"].map((label) => (
          <button key={label} type="button" onClick={() => enqueue(label, () => handleText(label))}>
            <Sparkles size={13} /> {label}
          </button>
        ))}
      </div>

      <div ref={logRef} className="atr-ai-log" role="log" aria-label="Conversa e passos da IA da ATR">
        {messages.length === 0 ? <p className="atr-ai-empty">Ex.: “audita tudo”, “abre o financeiro”, “resumo executivo”, ou dite pelo microfone.</p> : null}
        {messages.map((message) => (
          <div key={message.id} className={`atr-ai-msg ${message.role}`}>
            <small>{message.role === "user" ? "Você" : "IA da ATR"}</small>
            <p>{message.content}</p>
          </div>
        ))}
        {pendingConfirm ? (
          <div className="atr-ai-confirm">
            <p>Confirmar execução?</p>
            <code>{pendingConfirm}</code>
            <div>
              <button type="button" onClick={() => {
                const text = pendingConfirm;
                setPendingConfirm(null);
                enqueue("Comando confirmado", () => askAi(text, true));
              }}><Check size={15} /> Sim, executar</button>
              <button type="button" onClick={() => {
                setPendingConfirm(null);
                setPhase("idle");
                addMessage("ai", "Cancelado. Ficou só como rascunho, nada foi gravado.");
              }}>Não</button>
            </div>
          </div>
        ) : null}
        {steps.length ? (
          <section className="atr-ai-steps" aria-label="Passos executados">
            <h3>Passos reais</h3>
            <ol>
              {steps.slice(-30).map((step) => (
                <li key={step.id} className={step.status}>
                  <span>{step.time}</span>
                  <div>
                    <strong>{step.label}</strong>
                    {step.detail ? <small>{step.detail}</small> : null}
                  </div>
                  <em>{step.status === "running" ? "…" : step.status === "ok" ? `ok${step.ms !== null ? ` · ${step.ms}ms` : ""}` : "falhou"}</em>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
        {queue.length ? (
          <section className="atr-ai-queue" aria-label="Fila de tarefas">
            <h3>Fila</h3>
            <ul>
              {queue.slice(-8).map((item) => <li key={item.id}><span>{item.label}</span><em>{item.status}</em></li>)}
            </ul>
          </section>
        ) : null}
      </div>

      <form className="atr-ai-form" onSubmit={submit}>
        <input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Peça qualquer coisa do SaaS…" aria-label="Pedido para a IA da ATR" />
        <button type="submit" aria-label="Enviar"><Send size={17} /></button>
      </form>
    </aside>
  );
}
