import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { ActionDialog } from "@/features/google-actions/ActionDialog";

const defaults = { enabled: true, performance: true, blur: 8, opacity: 86, glow: 18 };
const key = "atr-workspace-effects-v1";
function readPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "{}");
    return {
      performance: value.performance !== false,
      enabled: typeof value.enabled === "boolean" ? value.enabled : true,
      blur: Math.max(0, Math.min(12, Number(value.blur ?? defaults.blur) || 0)),
      opacity: Math.max(75, Math.min(100, Number(value.opacity ?? defaults.opacity) || 86)),
      glow: Math.max(0, Math.min(35, Number(value.glow ?? defaults.glow) || 0)),
    };
  } catch { return defaults; }
}
export default function WorkspaceEffects() {
  const [settings, setSettings] = useState(readPreferences);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const workspace = document.querySelector("[data-atr-workspace]");
    if (!workspace) return;
    workspace.dataset.frosted = String(settings.enabled);
    workspace.dataset.effectsPerformance = String(settings.performance);
    workspace.style.setProperty("--glass-blur", settings.blur + "px");
    workspace.style.setProperty("--glass-opacity", settings.opacity + "%");
    workspace.style.setProperty("--glass-glow", settings.glow + "%");
    try { localStorage.setItem(key, JSON.stringify(settings)); } catch { /* Keep controls usable when storage is unavailable. */ }
  }, [settings]);
  return <>
    <button type="button" aria-label="Efeitos visuais" title="Efeitos visuais" onClick={() => setOpen(true)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-foreground">
      <SlidersHorizontal size={17} aria-hidden="true"/>
    </button>
    {open && <ActionDialog title="Efeitos visuais" description="Preferências salvas neste navegador." onDismiss={() => setOpen(false)}>
      <div className="space-y-5">
        <label className="flex items-center justify-between gap-4 text-sm">Vidro fosco
          <input type="checkbox" checked={settings.enabled} onChange={event => setSettings({...settings, enabled:event.target.checked})}/>
        </label>
        <label className="flex items-center justify-between gap-4 text-sm">Modo leve (recomendado)
          <input type="checkbox" checked={settings.performance} onChange={event => setSettings({...settings, performance:event.target.checked})}/>
        </label>
        <p className="text-xs text-muted-foreground">O modo leve usa transparência e bordas sem desfoque. Com ele desativado, o desfoque fica restrito ao menu lateral no computador.</p>
        {[
          ["blur", "Desfoque do menu", 0, 12, "px"],
          ["opacity", "Opacidade dos painéis", 75, 100, "%"],
          ["glow", "Brilho das bordas", 0, 35, "%"],
        ].map(([id,label,min,max,unit]) => <label key={id} className="block text-sm">
          <span className="flex justify-between gap-3"><span>{label}</span><output>{settings[id]}{unit}</output></span>
          <input className="mt-3 w-full accent-primary disabled:opacity-40" type="range" aria-label={label} min={min} max={max} step={1} disabled={!settings.enabled || (id === "blur" && settings.performance)}
            value={settings[id]} onChange={event => setSettings({...settings,[id]:Number(event.target.value)})}/>
        </label>)}
        <button type="button" className="rounded-md border border-border px-3 py-2 text-sm" onClick={() => setSettings({...defaults})}>Restaurar padrão</button>
      </div>
    </ActionDialog>}
  </>;
}
