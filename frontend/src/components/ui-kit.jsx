import { useEffect, useState } from "react";

export function Modal({ open, onClose, title, children, onSubmit, submitLabel = "Salvar", testId, size = "wide" }) {
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => { if (event.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;
  const widths = {
    compact: "sm:max-w-xl",
    normal: "sm:max-w-3xl",
    wide: "sm:max-w-5xl",
    full: "sm:max-w-[min(96vw,1480px)]",
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-end overflow-hidden bg-black/75 p-0 backdrop-blur-sm sm:place-items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <form
        data-testid={testId}
        onSubmit={onSubmit}
        className={`rise flex h-[100dvh] w-full min-w-0 flex-col overflow-hidden border border-border bg-card shadow-2xl sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl ${widths[size] || widths.wide}`}
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border bg-card/98 px-4 py-3.5 backdrop-blur sm:px-6 sm:py-4">
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-bold tracking-tight sm:text-xl">{title}</p>
            <p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">Preencha os dados e salve sem sair da tela atual.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border text-lg text-muted-foreground hover:bg-secondary hover:text-foreground">×</button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          <div className="grid gap-3 sm:grid-cols-2">{children}</div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-card/98 px-4 py-3 backdrop-blur sm:px-6 sm:py-4">
          <button type="button" onClick={onClose} data-testid="modal-cancel"
            className="min-w-[108px] rounded-md border border-border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-secondary">
            Cancelar
          </button>
          <button type="submit" data-testid="modal-submit"
            className="min-w-[128px] rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

export function Field({ label, span, children }) {
  return (
    <label className={`block min-w-0 ${span ? "sm:col-span-2" : ""}`}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "mt-1.5 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2.5 text-base outline-none transition-colors focus:border-primary sm:text-sm";

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-1.5 max-w-5xl text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
      </div>
      {action ? <div className="w-full min-w-0 sm:w-auto">{action}</div> : null}
    </div>
  );
}

export function useForm(initial) {
  const [form, setForm] = useState(initial);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return { form, setForm, set, reset: () => setForm(initial) };
}
