import { useState } from "react";

export function Modal({ open, onClose, title, children, onSubmit, submitLabel = "Salvar", testId }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/60 p-0 sm:items-start sm:p-4 sm:py-10">
      <form
        data-testid={testId}
        onSubmit={onSubmit}
        className="rise max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-border bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-lg sm:rounded-xl sm:p-6"
      >
        <div className="sticky top-0 z-10 -mx-4 -mt-4 border-b border-border bg-card/95 px-4 py-4 backdrop-blur sm:static sm:m-0 sm:border-0 sm:bg-transparent sm:p-0">
          <p className="font-display text-lg font-bold tracking-tight">{title}</p>
        </div>
        <div className="mt-4 grid gap-3 sm:mt-5 sm:grid-cols-2">{children}</div>
        <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex gap-2 border-t border-border bg-card/95 px-4 pb-1 pt-3 backdrop-blur sm:static sm:m-0 sm:mt-6 sm:justify-end sm:border-0 sm:bg-transparent sm:p-0">
          <button type="button" onClick={onClose} data-testid="modal-cancel"
            className="flex-1 rounded-md border border-border px-4 py-2 text-sm transition-colors hover:bg-secondary sm:flex-none">
            Cancelar
          </button>
          <button type="submit" data-testid="modal-submit"
            className="flex-1 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 sm:flex-none">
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
        <p className="mt-1.5 max-w-4xl text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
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
