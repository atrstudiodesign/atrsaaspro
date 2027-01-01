import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bot, Check, ListChecks, Mic, MicOff, Send, ShieldCheck, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { engajarAccess } from "@/features/engajar/access.mjs";
import { http, requestError } from "@/lib/api";
import { createNeuralVoice } from "@/features/assistant/neural-voice.mjs";
import { localVoiceReply } from "@/features/assistant/voice-turn.mjs";
import { voiceDialogue } from "@/features/assistant/voice-dialogue.mjs";
import { buildCommand, commandTemplates } from "@/features/assistant/mr-atr.mjs";
import RealtimeVoicePanel from "@/features/assistant/RealtimeVoicePanel";
import "./atr-ai-window.css";

// Janela grande da IA da ATR sobre o SaaS, igual ao mockup Núcleo.
// Não altera layout, rotas, permissões nem login:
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
  const [accessError, setAccessError] = useState("");
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [conversation, setConversation] = useState(false);
  const [realtimeActive, setRealtimeActive] = useState(false);
  const [state, setState] = useState("idle");
  const [messages, setMessages] = useState([]);
  const [steps, setSteps] = useState([]);
  const [queue, setQueue] = useState([]);
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [micStatus, setMicStatus] = useState("Toque em Falar e peça a tarefa. Eu ouço, mostro o que entendi e executo.");
  const [voiceOn, setVoiceOn] = useState(false);
  const [localRecognitionOffer, setLocalRecognitionOffer] = useState(false);
  const [localRecognitionLoading, setLocalRecognitionLoading] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [auditing, setAuditing] = useState(false);

  const threadId = useRef(null);
  const chain = useRef(Promise.resolve());
  const recognition = useRef(null);
  const wantListen = useRef(false);
  const finalBuffer = useRef("");
  const interimBuffer = useRef("");
  const restartTimer = useRef(null);
  const recognitionDeadline = useRef(null);
  const micRetries = useRef(0);
  const useLocalRecognition = useRef(false);
  const localRecognitionSeq = useRef(0);
  const voiceMuted = useRef(false);
  const voiceStopped = useRef(false);
  const conversationRef = useRef(false);
  const resumeTurn = useRef(null);
  const closeWindowRef = useRef(null);
  const resumeTimer = useRef(null);
  const draftDialog = useRef(null);
  const highlight = useRef(null);
  const highlightTimer = useRef(null);
  const previousModule = useRef(null);
  const inputRef = useRef(null);
  const neural = useRef(null);
  const neuralBusy = useRef(false);
  const neuralReady = useRef(false);
  const auditCancel = useRef(false);
  const stateRef = useRef("idle");
  const canvasRef = useRef(null);
  const logRef = useRef(null);
  const seq = useRef(0);

  const setPhase = useCallback((next) => { stateRef.current = next; setState(next); }, []);
  const invalidateLocalRecognition = useCallback(() => { localRecognitionSeq.current++; }, []);

  useEffect(() => {
    if (!owner) { setAccess("denied"); return undefined; }
    setAccess("checking");
    const controller = new AbortController();
    http.get("/ai/mr-atr/access", { signal: controller.signal })
      .then(({ data }) => {
        if (data?.allowed === true && data.tenant_id === user?.tenant_id) { setAccess("ready"); return; }
        setAccessError(`Acesso não confirmado: allowed=${String(data?.allowed)}, tenant confere=${String(data?.tenant_id === user?.tenant_id)}.`);
        setAccess("error");
      })
      .catch((error) => {
        setAccessError(`Falha ao confirmar acesso (/ai/mr-atr/access): ${error.response ? requestError(error, `HTTP ${error.response.status}`) : error.message}`);
        setAccess("error");
      });
    return () => {
      controller.abort();
      conversationRef.current = false; wantListen.current = false; invalidateLocalRecognition(); useLocalRecognition.current = false;
      clearTimeout(restartTimer.current); clearTimeout(recognitionDeadline.current); clearTimeout(resumeTimer.current);
      recognition.current?.abort?.(); recognition.current = null;
      neural.current?.close?.(); neural.current = null; neuralBusy.current = false;
      threadId.current = null; draftDialog.current = null; auditCancel.current = true;
      setOpen(false); setCompact(false); setConversation(false); setListening(false); setVoiceOn(false); setPendingConfirm(null); setMessages([]);
    };
  }, [owner, user?.tenant_id, invalidateLocalRecognition]);

  useEffect(() => () => {
    wantListen.current = false;
    invalidateLocalRecognition();
    clearTimeout(restartTimer.current);
    clearTimeout(recognitionDeadline.current);
    clearTimeout(resumeTimer.current);
    clearTimeout(highlightTimer.current);
    highlight.current?.removeAttribute("data-atr-ai-highlight");
    recognition.current?.abort?.();
    neural.current?.close?.();
  }, [invalidateLocalRecognition]);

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
    const id = seq.current;
    setMessages((current) => current.concat({ id, role, content }));
    return id;
  }, []);

  const updateMessage = useCallback((id, content) => {
    setMessages((current) => current.map((m) => (m.id === id ? { ...m, content } : m)));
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

  // Conversa e comandos locais rodam NA HORA, fora da fila: a auditoria
  // (43 módulos) nunca mais segura uma resposta atrás dela.
  const runNow = useCallback((label, job) => {
    seq.current += 1;
    const id = seq.current;
    setQueue((current) => current.concat({ id, label, status: "executando" }));
    Promise.resolve().then(job).then(
      () => setQueue((current) => current.map((q) => (q.id === id ? { ...q, status: "concluído" } : q))),
      (error) => {
        setQueue((current) => current.map((q) => (q.id === id ? { ...q, status: "falhou" } : q)));
        addMessage("ai", `Falhou: ${label}. Motivo exato: ${error?.message || "erro desconhecido"}`);
        setPhase("error");
      },
    );
  }, [addMessage, setPhase]);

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

  const endConversation = useCallback(() => {
    conversationRef.current = false;
    clearTimeout(resumeTimer.current);
    setConversation(false);
  }, []);

  const scheduleResume = useCallback(() => {
    clearTimeout(resumeTimer.current);
    if (conversationRef.current) resumeTimer.current = setTimeout(() => resumeTurn.current?.(), 350);
  }, []);

  const speak = useCallback((text) => {
    if (wantListen.current || voiceStopped.current) return; // microfone aberto ou conversa encerrada
    if (!neural.current || neuralBusy.current) {
      setPhase("idle");
      if (!neural.current) {
        setVoiceNote("Resposta recebida em texto. Para ouvir Alex, toque em Voz neural.");
        scheduleResume();
      }
      return;
    }
    try {
      neuralBusy.current = true;
      setPhase("thinking");
      setMicStatus(neuralReady.current ? "Gerando áudio de resposta…" : "Resposta recebida. Preparando o modelo Alex; o primeiro uso pode demorar.");
      neural.current.speak(String(text).replace(/[*#_]/g, "").slice(0, 1200));
    } catch {
      neuralBusy.current = false;
      setVoiceNote("Voz neural ocupada ou indisponível agora. Resposta ficou em texto.");
      scheduleResume();
      setPhase("idle");
    }
  }, [setPhase, scheduleResume]);

  function toggleVoice() {
    if (neural.current) {
      voiceMuted.current = true;
      endConversation();
      if (wantListen.current) stopListening(false);
      neural.current?.close?.();
      neural.current = null;
      neuralBusy.current = false;
      setVoiceOn(false);
      setVoiceNote("Voz desligada. Respondo em texto.");
      setPhase("idle");
      return;
    }
    voiceMuted.current = false;
    voiceStopped.current = false;
    enableVoice();
  }

  function enableVoice() {
    if (neural.current) return;
    neuralReady.current = false;
    if (!window.confirm("Ativar a voz neural local? No primeiro uso ela baixa cerca de 115 MB do modelo e roda no seu dispositivo. O reconhecimento de fala pode usar o serviço do navegador; não dite senhas.")) { voiceMuted.current = true; return; }
    try {
      neural.current = createNeuralVoice({
        onProgress: (percent) => setVoiceNote(percent === null ? "Voz neural pronta." : `Baixando modelo de voz: ${percent}%`),
        onReady: () => { neuralReady.current = true; setVoiceNote("Voz neural pronta. Falo as respostas."); },
        onAudio: () => { setPhase("speaking"); setMicStatus("Falando. Depois da resposta, o microfone reabre."); },
        onEnd: () => {
          neuralBusy.current = false;
          setPhase("idle");
          scheduleResume();
        },
        onError: (stage) => {
          neuralBusy.current = false;
          neural.current?.close?.();
          neural.current = null;
          neuralReady.current = false;
          setVoiceOn(false);
          setVoiceNote(stage === "download" ? "Alex não carregou o modelo local. Toque em Voz neural para tentar novamente. A escuta continua." : "Alex não conseguiu reproduzir a resposta. Toque em Voz neural para tentar novamente. A escuta continua.");
          if (!wantListen.current) { setPhase("idle"); scheduleResume(); }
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
    if (window.location.pathname !== path) previousModule.current = window.location.pathname;
    navigate(path); // instantâneo: responde já, lê a tela em seguida sem travar
    setCompact(true);
    for (let i = 0; i < 10; i += 1) {
      await wait(150);
      if (window.location.pathname === path && readVisibleScreen().headings.length) break;
    }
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
        for (let i = 0; i < 8; i += 1) {
          await wait(150);
          if (window.location.pathname === path && readVisibleScreen().headings.length) break;
        }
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

  const askAi = useCallback(async (text, confirmed, placeholderId) => {
    const step = addStep(confirmed ? "Enviar comando confirmado ao SaaS" : "Consultar IA do SaaS (/ai/chat)");
    setPhase("thinking");
    const started = Date.now();
    const slowNotice = setTimeout(() => {
      if (placeholderId) updateMessage(placeholderId, "Pensando… o SaaS ainda não respondeu (4s). Sigo aguardando, sem travar a conversa.");
    }, 4000);
    try {
      const { data } = await http.post("/ai/chat", {
        thread_id: threadId.current,
        message: text,
        mr_atr: true,
        confirmed: Boolean(confirmed),
        use_ai: false,
      }, { timeout: 15000 });
      if (!data?.thread_id || typeof data?.message?.content !== "string") throw new Error("resposta não confirmada pelo SaaS (sem thread_id ou sem texto)");
      threadId.current = data.thread_id;
      step.ok(`Resposta recebida em ${Date.now() - started}ms.`);
      if (placeholderId) updateMessage(placeholderId, data.message.content);
      else addMessage("ai", data.message.content);
      setPhase("idle");
      speak(data.message.content); // voz em paralelo: texto já está na tela
    } catch (error) {
      const detail = error.code === "ECONNABORTED"
        ? "tempo esgotado: /ai/chat não respondeu em 15s"
        : error.response
          ? `${requestError(error, "Não foi possível consultar a IA do SaaS.")} (HTTP ${error.response.status})`
          : error.message;
      step.fail(detail);
      if (placeholderId) updateMessage(placeholderId, `Não consegui responder agora. Motivo exato: ${detail}. Toque num comando ou peça de novo.`);
      setPhase("error");
      speak("Não consegui consultar o SaaS agora. Pode tentar novamente.");
    } finally {
      clearTimeout(slowNotice);
    }
  }, [addMessage, addStep, setPhase, speak, updateMessage]);

  const handleText = useCallback(async (raw) => {
    const text = String(raw || "").trim();
    if (!text) return;
    addMessage("user", text);
    const placeholderId = addMessage("ai", "Ouvi. Pensando…");
    const lower = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.!?]+$/, "");
    const reply = (message) => { updateMessage(placeholderId, message); speak(message); };
    const greeting = localVoiceReply(text);
    if (greeting && !draftDialog.current) { setPhase("idle"); reply(greeting); return; }
    if (/^(?:fechar|fecha|feche) (?:a )?(?:janela|assistente|ia)(?: da atr)?$/.test(lower)) {
      endConversation(); closeWindowRef.current?.(); return;
    }
    if (/^(?:voltar|volte|fecha|fechar|feche) (?:a )?(?:tela|modulo)(?: anterior)?$/.test(lower)) {
      const path = previousModule.current || "/app";
      previousModule.current = null;
      const screen = await goToModule("Tela anterior", path); previousModule.current = null;
      reply("Voltei para a tela anterior." + (screen.headings.length ? " Na tela: " + screen.headings.join(" · ") : "")); return;
    }
    const point = lower.match(/^(?:aponte|destaque|localize|mostre onde esta)\s+(?:o |a )?(.+)$/);
    if (point) {
      const norm = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
      const target = Array.from(document.querySelectorAll("main h1, main h2, main h3, main button, main label, main [role=button]")).find(el => !el.closest("[data-atr-ai]") && el.getClientRects().length && norm(el.innerText || el.getAttribute("aria-label")).includes(point[1]));
      if (!target) { reply("Não localizei esse elemento na tela atual."); return; }
      highlight.current?.removeAttribute("data-atr-ai-highlight"); clearTimeout(highlightTimer.current);
      highlight.current = target; target.setAttribute("data-atr-ai-highlight", "true"); target.scrollIntoView({block:"center", behavior:"smooth"}); setCompact(true);
      highlightTimer.current = setTimeout(() => target.removeAttribute("data-atr-ai-highlight"), 8000);
      reply("Destaquei o elemento que encontrei na tela."); return;
    }
    if (draftDialog.current || /^(?:crie|criar|cadastre|cadastrar|gere|gerar|prepare|preparar|registre|registrar|adicione|adicionar)\b/.test(lower)) {
      const next = voiceDialogue(draftDialog.current, text); draftDialog.current = next.state;
      if (next.state?.stage === "confirm") {
        setCompact(false); endConversation(); setPendingConfirm(next.state.command); draftDialog.current = null;
        reply("Preparei os dados do registro. Confira o comando na tela e confirme antes de gravar."); return;
      }
      if (next.kind === "say") { reply(next.text); return; }
    }
    if (/^(desligar|encerrar conversa|tchau|pare de ouvir)$/.test(lower)) { endConversation(); updateMessage(placeholderId, "Conversa encerrada."); return; }
    if (/audit(ar|oria)/.test(lower) && /(tudo|módulos|modulos|saas|geral)/.test(lower)) {
      updateMessage(placeholderId, "Auditoria começando agora — você pode continuar falando comigo enquanto ela roda.");
      enqueue("Auditar tudo", auditAll);
      return;
    }
    if (auditing) auditCancel.current = true; // comando novo manda: auditoria para
    const target = MODULES.filter(([name]) => lower.includes(name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")))
      .sort((a, b) => b[0].length - a[0].length)[0];
    if (target && /(abre|abrir|vai|ir para|navega|mostra|entra)/.test(lower)) {
      const screen = await goToModule(target[0], target[1]);
      const reply = `${target[0]} aberto. ${screen.headings.length ? `Na tela: ${screen.headings.join(" · ")}.` : ""}${screen.alerts.length ? ` Alertas visíveis: ${screen.alerts.join(" | ")}` : ""}`;
      updateMessage(placeholderId, reply);
      setPhase("idle");
      speak(reply);
      return;
    }
    if (WRITE_RE.test(text)) {
      setPhase("confirming");
      endConversation();
      setCompact(false);
      setPendingConfirm(text);
      updateMessage(placeholderId, "Isso grava no SaaS. Confirma antes de eu executar?");
      speak("Isso grava no SaaS. Confirme na tela antes de eu executar.");
      return;
    }
    await askAi(text, false, placeholderId);
  }, [addMessage, askAi, auditAll, auditing, enqueue, goToModule, setPhase, speak, updateMessage, endConversation]);

  function submit(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput("");
    runNow(text.slice(0, 60), () => handleText(text));
  }

  // One recognition turn in pt-BR. Final results dispatch immediately; incomplete results stay in the input for review.
  function micTranscript() {
    return `${finalBuffer.current} ${interimBuffer.current}`.replace(/\s+/g, " ").trim();
  }

  function stopListening(submit) {
    wantListen.current = false;
    clearTimeout(restartTimer.current);
    clearTimeout(recognitionDeadline.current);
    const text = micTranscript();
    const final = finalBuffer.current.trim();
    const rec = recognition.current;
    recognition.current = null;
    if (rec) {
      rec.onresult = rec.onerror = rec.onend = rec.onnomatch = null;
      try { rec.abort(); } catch { /* already ended */ }
    }
    setListening(false);
    if (stateRef.current === "listening") setPhase("idle");
    if (submit && final && !interimBuffer.current.trim()) {
      setLiveTranscript("");
      setInput("");
      finalBuffer.current = "";
      interimBuffer.current = "";
      setMicStatus(`Ouvi: “${final}”. Preparando a resposta…`);
      setPhase("thinking");
      runNow(final.slice(0, 60), () => handleText(final));
    } else if (text) {
      endConversation();
      setInput(text);
      setMicStatus("Confira a transcrição no campo e envie. Não executei uma fala incompleta.");
    } else {
      endConversation();
      setMicStatus("Não recebi uma transcrição. Toque em Falar para tentar novamente.");
    }
  }

  function startRecognition(Recognition) {
    const rec = new Recognition();
    recognition.current = rec;
    const owns = () => wantListen.current && recognition.current === rec;
    const retry = (reason) => {
      if (!owns()) return;
      recognition.current = null;
      rec.onresult = rec.onerror = rec.onend = rec.onnomatch = null;
      try { rec.abort(); } catch {}
      if (++micRetries.current > 2) {
        stopListening(false);
        if (reason === "network" && !useLocalRecognition.current && typeof Recognition.available === "function" && typeof Recognition.install === "function") setLocalRecognitionOffer(true);
        setMicStatus(reason === "network" ? "O serviço de reconhecimento perdeu a conexão. Toque em Falar para tentar novamente." : "Não ouvi sua fala. Confira o microfone e tente novamente.");
        return;
      }
      setMicStatus("Reconectando microfone…");
      restartTimer.current = setTimeout(() => {
        if (!wantListen.current) return;
        try { startRecognition(Recognition); }
        catch { stopListening(false); setMicStatus("Não consegui reiniciar o microfone. Toque em Falar novamente."); }
      }, 350);
    };
    rec.lang = "pt-BR";
    if (useLocalRecognition.current && "processLocally" in rec) rec.processLocally = true;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onaudiostart = () => { if (owns()) setMicStatus("Microfone aberto. Pode falar, Marcel."); };
    rec.onspeechstart = () => { if (owns()) setMicStatus("Ouvindo sua voz…"); };
    rec.onresult = (event) => {
      if (!owns()) return;
      const results = Array.from(event.results || []);
      finalBuffer.current = results.filter(x => x.isFinal).map(x => x[0]?.transcript || "").join(" ").trim();
      interimBuffer.current = results.filter(x => !x.isFinal).map(x => x[0]?.transcript || "").join(" ").trim();
      const text = micTranscript();
      setLiveTranscript(text);
      setInput(text);
      if (finalBuffer.current && !interimBuffer.current) {
        // Final recognition is authoritative; do not wait for Chrome's onend.
        stopListening(true);
        return;
      }
      setMicStatus("Ouvindo você…");
    };
    rec.onerror = (event) => {
      if (!owns()) return;
      if (event.error === "no-speech" || event.error === "aborted" || event.error === "network") {
        if (micTranscript()) { stopListening(false); return; }
        retry(event.error);
        return;
      }
      stopListening(false);
      const detail = event.error === "not-allowed" || event.error === "service-not-allowed"
        ? "Permissão de microfone ou reconhecimento bloqueada. Confira as permissões do navegador."
        : event.error === "audio-capture" ? "Nenhum microfone disponível. Confira o dispositivo de entrada."
        : "O reconhecimento de voz falhou. Tente novamente.";
      setMicStatus(detail);
      addMessage("ai", detail);
      inputRef.current?.focus?.();
    };
    rec.onnomatch = () => { if (owns() && !micTranscript()) retry("silence"); };
    rec.onend = () => {
      if (!owns()) return;
      if (micTranscript()) { stopListening(Boolean(finalBuffer.current && !interimBuffer.current)); return; }
      retry("silence");
    };
    rec.start();
  }

  async function prepareLocalRecognition() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition || typeof Recognition.available !== "function" || typeof Recognition.install !== "function") return;
    if (!window.confirm("Ativar o reconhecimento de português no dispositivo? O navegador pode baixar um pacote de idioma. Não há cobrança de API.")) return;
    const ticket=++localRecognitionSeq.current;
    setLocalRecognitionLoading(true); setMicStatus("Verificando reconhecimento local de português…");
    const options={langs:["pt-BR"],processLocally:true};
    try {
      const availability=await Recognition.available(options);
      if(ticket!==localRecognitionSeq.current)return;
      let ready=availability==="available";
      if(availability==="downloadable"||availability==="downloading"){
        setMicStatus("Preparando pacote de português do navegador…");
        ready=await Recognition.install(options);
      }
      if(ticket!==localRecognitionSeq.current)return;
      if(!ready){setMicStatus("Reconhecimento local de português não disponível neste navegador. Confira Chrome ou Edge e as permissões.");return;}
      useLocalRecognition.current=true;setLocalRecognitionOffer(false);
      setMicStatus("Reconhecimento local pronto. Toque em Falar com a IA.");
    }catch{if(ticket===localRecognitionSeq.current)setMicStatus("Não foi possível ativar o reconhecimento local. Confira as permissões do navegador.");}
    finally{if(ticket===localRecognitionSeq.current)setLocalRecognitionLoading(false);}
  }

  function toggleMic() {
    if (conversationRef.current || wantListen.current) {
      voiceStopped.current = true;
      endConversation();
      if (wantListen.current) stopListening(false);
      if (neuralBusy.current) {
        neural.current?.close?.(); neural.current = null; neuralBusy.current = false;
        neuralReady.current = false; setVoiceOn(false);
      }
      setPhase("idle"); setMicStatus("Conversa encerrada.");
      return;
    }
    if (neuralBusy.current) { setMicStatus("Aguarde a resposta ou toque em Silenciar."); return; }
    voiceStopped.current = false;
    if (!voiceMuted.current && !neural.current) enableVoice();
    conversationRef.current = true;
    setConversation(conversationRef.current);
    startMicTurn();
  }

  function startMicTurn() {
    if (wantListen.current || neuralBusy.current || stateRef.current === "confirming") return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      endConversation();
      setMicStatus("Este navegador não oferece reconhecimento de voz.");
      addMessage("ai", "Este navegador não tem reconhecimento de voz (no iPhone/Safari ele falta). Abra no Chrome/Edge, dite pelo microfone do teclado no campo abaixo ou toque num comando.");
      inputRef.current?.focus?.();
      return;
    }
    finalBuffer.current = "";
    interimBuffer.current = "";
    setLiveTranscript("");
    setInput("");
    micRetries.current = 0;
    wantListen.current = true;
    setListening(true);
    setPhase("listening");
    setMicStatus("Abrindo o microfone… se o navegador pedir, toque em Permitir (uma vez só).");
    try {
      startRecognition(Recognition); // direto no clique, sem espera antes
      recognitionDeadline.current = setTimeout(() => {
        if (wantListen.current) { stopListening(false); setMicStatus("Não recebi uma fala completa em 30 segundos. Confira o microfone e tente novamente."); }
      }, 30000);
    } catch {
      wantListen.current = false;
      endConversation();
      setListening(false);
      setPhase("idle");
      setMicStatus("Não consegui abrir o microfone.");
      addMessage("ai", "Não consegui abrir o microfone agora. Confira a permissão do site no cadeado do navegador e toque em Falar de novo — ou dite pelo teclado.");
    }
  }

  function stopLocalForRealtime() {
    endConversation();
    if (wantListen.current) stopListening(false);
    neural.current?.close?.(); neural.current = null; neuralBusy.current = false; setVoiceOn(false);
    draftDialog.current = null; setPendingConfirm(null); setPhase("idle");
  }

  async function handleRealtimeAction(name,args) {
    if (name === "open_module") {
      const target=MODULES.find(([label])=>label===args.module && label!=="Assistente IA");
      if(!target)return {ok:false,error:"Módulo não permitido."};
      const screen=await goToModule(target[0],target[1]);
      addMessage("ai",target[0]+" aberto.");
      return {ok:true,module:target[0],alerts:screen.alerts.length};
    }
    if(name==="back_to_previous"){
      const path=previousModule.current||"/app";
      if(!MODULES.some(([,p])=>p===path&&p!=="/app/assistente-ia"))return {ok:false,error:"Tela anterior indisponível."};
      await goToModule("Tela anterior",path);previousModule.current=null;return {ok:true};
    }
    if(name==="highlight_control"){
      const norm=value=>String(value||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").trim().toLowerCase();
      const label=norm(args.label).slice(0,100);if(!label)return {ok:false,error:"Informe o elemento."};
      const target=Array.from(document.querySelectorAll("main h1,main h2,main h3,main label,main button,main [role=button]")).find(el=>!el.closest("[data-atr-ai]")&&el.getClientRects().length&&norm(el.innerText||el.getAttribute("aria-label")).includes(label));
      if(!target)return {ok:false,error:"Elemento não localizado."};
      highlight.current?.removeAttribute("data-atr-ai-highlight");clearTimeout(highlightTimer.current);highlight.current=target;target.setAttribute("data-atr-ai-highlight","true");target.scrollIntoView({block:"center",behavior:"smooth"});setCompact(true);highlightTimer.current=setTimeout(()=>target.removeAttribute("data-atr-ai-highlight"),8000);return {ok:true};
    }
    if(name==="aggregate_summary"){
      const {data}=await http.post("/ai/realtime/summary",{topic:args.topic});return data?.aggregate?{ok:true,aggregate:data.aggregate}:{ok:false,error:"Consulta não confirmada."};
    }
    if(name==="prepare_record"){
      const kinds=["tarefa","proposta","lead","recebivel","despesa","projeto"],index=kinds.indexOf(args.kind);
      if(index<0||!Array.isArray(args.fields)||args.fields.some(v=>typeof v!=="string"||v.length>150))return {ok:false,error:"Dados inválidos."};
      const cmd=buildCommand(commandTemplates[index],args.fields);
      if(!cmd)return {ok:false,error:"Campos incompletos ou inválidos."};
      setCompact(false);setPendingConfirm(cmd);setPhase("confirming");addMessage("ai","Rascunho preparado. Confira e confirme na tela.");return {ok:true,draft:true,committed:false,confirmation:"Obrigatória na tela."};
    }
    return {ok:false,error:"Ferramenta não permitida."};
  }

  function closeWindow() {
    localRecognitionSeq.current++; setLocalRecognitionLoading(false);
    voiceStopped.current = true;
    endConversation();
    if (wantListen.current) stopListening(false);
    neural.current?.close?.(); neural.current = null;
    neuralBusy.current = false; setVoiceOn(false);
    draftDialog.current = null; setPendingConfirm(null);
    auditCancel.current = true;
    setCompact(false); setOpen(false); setPhase("idle");
  }

  useEffect(() => { closeWindowRef.current = closeWindow; resumeTurn.current = () => { if (open && conversationRef.current) startMicTurn(); }; });

  if (!owner || !location.pathname.startsWith("/app")) return null;
  if (access !== "ready") {
    return (
      <button type="button" data-atr-ai className="atr-ai-fab" aria-label="IA da ATR indisponível"
        onClick={() => window.alert(access === "checking" ? "Confirmando seu acesso de super admin…" : accessError || "Acesso não confirmado.")}>
        <Bot size={20} /> IA da ATR {access === "checking" ? "…" : "⚠"}
      </button>
    );
  }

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
    <div data-atr-ai className={`atr-ai-overlay${compact ? " atr-ai-compact" : ""}`} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeWindow(); }}>
    <aside data-atr-ai className="atr-ai-panel" aria-label="IA da ATR, janela grande sobre o SaaS">
      <header className="atr-ai-head">
        <div>
          <strong>IA da ATR</strong>
          <small><ShieldCheck size={12} /> Janela grande sobre o SaaS · acesso a todos os módulos · só super admin · nada muda sem seu sim</small>
        </div>
        <div className="atr-ai-window-controls"><button type="button" onClick={() => setCompact(v => !v)} aria-label={compact ? "Expandir IA da ATR" : "Minimizar IA da ATR"}>{compact ? "Expandir" : "Minimizar"}</button><button type="button" onClick={closeWindow} aria-label="Fechar IA da ATR"><X size={20} /></button></div>
      </header>

      <div className="atr-ai-body">
      <section className="atr-ai-core" aria-label="Núcleo da IA da ATR">
        <canvas ref={canvasRef} width={340} height={340} aria-hidden="true" />
        <p role="status">{phaseLabel}</p>
        <button type="button" onClick={toggleMic} disabled={realtimeActive} className={`atr-ai-mic${listening ? " is-live" : ""}`} aria-pressed={conversation || listening}>
          {conversation || listening ? <MicOff size={22} /> : <Mic size={22} />}
          {conversation || listening ? "Encerrar conversa" : "Falar com a IA"}
        </button>
        <p className="atr-ai-mic-status" role="status">{micStatus}</p>
        {localRecognitionOffer && <button type="button" className="atr-ai-local-recognition" disabled={localRecognitionLoading||listening} onClick={prepareLocalRecognition}>{localRecognitionLoading?"Preparando português…":"Tentar reconhecimento local"}</button>}
        {liveTranscript ? <p className="atr-ai-live" aria-live="polite">Ouvi: “{liveTranscript}”</p> : null}
        <div className="atr-ai-core-actions">
          <button type="button" onClick={toggleVoice} disabled={realtimeActive}>
            {voiceOn ? <VolumeX size={16} /> : <Volume2 size={16} />} {voiceOn ? "Silenciar" : "Voz neural"}
          </button>
          {auditing
            ? <button type="button" onClick={() => { auditCancel.current = true; }}>Cancelar auditoria</button>
            : <button type="button" onClick={() => enqueue("Auditar tudo", auditAll)}><ListChecks size={16} /> Auditar tudo</button>}
        </div>
        {voiceNote ? <small className="atr-ai-note">{voiceNote}</small> : null}
        <RealtimeVoicePanel onAction={handleRealtimeAction} onBeforeStart={stopLocalForRealtime} onActiveChange={setRealtimeActive}/>
        <div className="atr-ai-quick">
          {["Resumo executivo da empresa", "Analise o financeiro", "Abre o Caçador de leads", "Abre o Engajar", "Abre o SEO"].map((label) => (
            <button key={label} type="button" onClick={() => runNow(label, () => handleText(label))}>
              <Sparkles size={13} /> {label}
            </button>
          ))}
        </div>
        <div className="atr-ai-modules" aria-label="Acesso a todos os módulos do SaaS">
          <h3>Acesso a tudo · {MODULES.length} módulos</h3>
          <div>
            {MODULES.map(([name, path]) => (
              <button key={path} type="button" onClick={() => runNow(`Abrir ${name}`, () => handleText(`abre o ${name}`))}>{name}</button>
            ))}
          </div>
        </div>
      </section>

      <section className="atr-ai-side" aria-label="Conversa, passos e fila">
      <div ref={logRef} className="atr-ai-log" role="log" aria-label="Conversa e passos da IA da ATR">
        {messages.length === 0 ? <p className="atr-ai-empty">Fale ou escreva: “audita tudo”, “abre o financeiro”, “resumo executivo”. Eu navego, leio a tela, audito módulo por módulo e registro cada passo aqui.</p> : null}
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
                const placeholderId = addMessage("ai", "Executando o comando confirmado…");
                runNow("Comando confirmado", () => askAi(text, true, placeholderId));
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
        <input ref={inputRef} value={input} onChange={(event) => setInput(event.target.value)} placeholder="Peça qualquer coisa do SaaS… (ou dite pelo microfone do teclado)" aria-label="Pedido para a IA da ATR" />
        <button type="submit" aria-label="Enviar"><Send size={17} /></button>
      </form>
      </section>
      </div>
    </aside>
    </div>
  );
}
