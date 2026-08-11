import { useState } from "react";

export function Modal({ open, onClose, title, children, onSubmit, submitLabel = "Salvar", testId }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 py-10">
      <form
        data-testid={testId}
        onSubmit={onSubmit}
        className="rise w-full max-w-lg rounded-xl border border-border bg-card p-6"
      >
        <p className="font-display text-lg font-bold tracking-tight">{title}</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">{children}</div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} data-testid="modal-cancel"
            className="rounded-md border border-border px-4 py-2 text-sm transition-colors hover:bg-secondary">
            Cancelar
          </button>
          <button type="submit" data-testid="modal-submit"
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

export function Field({ label, span, children }) {
  return (
    <label className={`block ${span ? "sm:col-span-2" : ""}`}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-primary";

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

export function useForm(initial) {
  const [form, setForm] = useState(initial);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return { form, setForm, set, reset: () => setForm(initial) };
}
