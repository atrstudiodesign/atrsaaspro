// Small, deterministic acknowledgements never need a server or a paid voice API.
export function localVoiceReply(value) {
 const phrase=String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[!?.,;:]/g," ").replace(/\s+/g," ").trim();
 if(/^(?:oi|ola|opa|bom dia|boa tarde|boa noite)(?: (?:musi|muse|atr|mr atr))?$/.test(phrase))return "Olá, Marcel. Estou ouvindo. O que você precisa no SaaS?";
 if(/^(?:(?:musi|muse|atr|mr atr) )?(?:ta|esta|voce ta|voce esta|voce consegue|consegue) me ouvindo(?: (?:musi|muse|atr))?$/.test(phrase)||/^(?:al[oô]|teste(?: de microfone)?|me ouve|voce me ouve|voce me escuta)$/.test(phrase))return "Sim, Marcel. Recebi sua voz. Pode falar.";
 return null;
}
