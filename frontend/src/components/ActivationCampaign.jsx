import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, X } from "lucide-react";
import { AtrLogo } from "@/components/Brand";

const CAMPAIGN_START = Date.parse("2026-12-11T03:00:00Z");
const CAMPAIGN_END = Date.parse("2026-12-12T03:00:00Z");
const SEEN_KEY = "atr-saas-ativacao-2026-12-11";
const CONTACT = "https://wa.me/5511939026928?text=" + encodeURIComponent(
  "Olá! Quero solicitar a ativação do ATR SaaS Pro na campanha de 11/12: 30 dias grátis e R$ 29,90 no 60º dia. Podem confirmar a disponibilidade?"
);
let shownThisPage = false;

function campaignIsLive(now = Date.now()) {
  return now >= CAMPAIGN_START && now < CAMPAIGN_END;
}

export default function ActivationCampaign() {
  const [open, setOpen] = useState(false);
  const closeRef = useRef(null);
  const previousFocus = useRef(null);

  useEffect(() => {
    if (!campaignIsLive() || shownThisPage) return;
    try {
      if (window.sessionStorage.getItem(SEEN_KEY)) return;
    } catch {
      // In browsers without storage, the module flag still prevents repeats.
    }

    const show = window.setTimeout(() => {
      if (!campaignIsLive() || shownThisPage) return;
      shownThisPage = true;
      try {
        window.sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        // The modal remains usable without storage.
      }
      previousFocus.current = document.activeElement;
      setOpen(true);
    }, 700);
    const expire = window.setTimeout(() => setOpen(false), CAMPAIGN_END - Date.now());
    function closeIfExpired() {
      if (!campaignIsLive()) setOpen(false);
    }
    window.addEventListener("focus", closeIfExpired);
    document.addEventListener("visibilitychange", closeIfExpired);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(expire);
      window.removeEventListener("focus", closeIfExpired);
      document.removeEventListener("visibilitychange", closeIfExpired);
    };
  }, []);

  function guardContact(event) {
    if (!campaignIsLive()) event.preventDefault();
    setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/75" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-[81] max-h-[90dvh] w-[92vw] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[#a5cb38] bg-[#07180e] p-5 text-white shadow-2xl sm:p-8"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            closeRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (previousFocus.current?.isConnected && previousFocus.current !== document.body) {
              previousFocus.current.focus();
            } else {
              document.querySelector('header a[href="#inicio"]')?.focus();
            }
          }}
        >
          <div className="mb-4 pr-14"><AtrLogo /></div>
          <Dialog.Close
            ref={closeRef}
            className="absolute right-3 top-3 inline-grid min-h-11 min-w-11 place-items-center rounded-full border border-white/30 bg-black/40 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#caff21]"
            aria-label="Fechar oferta"
          >
            <X size={22} aria-hidden="true" />
          </Dialog.Close>
          <p className="text-xs font-bold uppercase tracking-[.13em] text-[#caff21]">
            ATR SaaS Pro · Só hoje, 11/12
          </p>
          <Dialog.Title className="mt-3 text-3xl font-black leading-tight sm:text-5xl">
            <span className="text-[#caff21]">30 dias grátis</span> para organizar sua empresa
          </Dialog.Title>
          <Dialog.Description className="mt-4 text-base leading-6 text-white/90">
            Ative hoje. <strong className="text-white">R$ 29,90 no 60º dia*</strong> após a ativação.
            Oferta para os 30 primeiros clientes da campanha, somados entre os sistemas participantes.
          </Dialog.Description>
          <a
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#caff21] px-4 py-3 text-center text-sm font-black text-[#061006] hover:bg-[#deff59] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            href={CONTACT}
            target="_blank"
            rel="noopener noreferrer"
            onClick={guardContact}
          >
            QUERO ATIVAR MEUS 30 DIAS <ArrowRight size={18} aria-hidden="true" />
          </a>
          <p className="mt-3 text-xs leading-5 text-white/75">
            Solicite pelo WhatsApp até 23h59 de Brasília. A equipe confirma a vaga e as condições antes de ativar. Clicar não gera cobrança.
          </p>
          <p className="mt-2 text-xs leading-5 text-white/75">
            *Equivalentes aproximados: € 4,83 · US$ 5,21 (<a className="underline" href="https://dadosabertos.bcb.gov.br/dataset/taxas-de-cambio-todos-os-boletins-diarios" target="_blank" rel="noopener noreferrer">PTAX, 11/12</a>) · Kz 4.774,76 (<a className="underline" href="https://bancosol.ao/?lang=pt" target="_blank" rel="noopener noreferrer">Banco Sol, 08/12</a>). O câmbio varia; não é valor fixo de cobrança.
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
