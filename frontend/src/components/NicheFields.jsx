import { useEffect, useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { http } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Field, inputCls } from "@/components/ui-kit";

export function useNicheFields(section) {
  const { user } = useAuth();
  const [niches, setNiches] = useState([]);
  const nicheCode = user?.tenant?.niche_code || "servicos";

  useEffect(() => {
    let active = true;
    http.get("/niches")
      .then(({ data }) => { if (active) setNiches(Array.isArray(data) ? data : []); })
      .catch(() => { if (active) setNiches([]); });
    return () => { active = false; };
  }, []);

  return useMemo(() => {
    const niche = niches.find((item) => item.code === nicheCode);
    return {
      nicheCode,
      nicheName: niche?.name || nicheCode,
      fields: Array.isArray(niche?.field_schema?.[section]) ? niche.field_schema[section] : [],
    };
  }, [nicheCode, niches, section]);
}

function DynamicInput({ field, value, onChange, testId }) {
  if (field.type === "textarea") {
    return <textarea rows="3" value={value ?? ""} onChange={onChange} className={inputCls} data-testid={testId} />;
  }
  if (field.type === "select") {
    return (
      <select value={value ?? ""} onChange={onChange} className={inputCls} data-testid={testId}>
        <option value="">Selecione…</option>
        {(field.options || []).map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    );
  }
  const type = field.type === "currency" || field.type === "number" ? "number" : field.type === "url" ? "url" : field.type === "date" ? "date" : "text";
  return <input type={type} min={field.type === "currency" || field.type === "number" ? "0" : undefined} step={field.type === "currency" ? "0.01" : undefined} value={value ?? ""} onChange={onChange} className={inputCls} data-testid={testId} />;
}

export function NicheFieldGroup({ fields, nicheName, values = {}, onChange, prefix = "niche" }) {
  if (!fields?.length) return null;
  return (
    <>
      <div className="sm:col-span-2 mt-2 flex items-center gap-2 border-t border-border pt-4">
        <SlidersHorizontal size={14} className="text-primary" />
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Campos do nicho</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{nicheName}</p>
        </div>
      </div>
      {fields.map((field) => (
        <Field key={field.key} label={field.label} span={field.type === "textarea"}>
          <DynamicInput
            field={field}
            value={values?.[field.key]}
            onChange={(event) => onChange(field.key, event.target.value)}
            testId={`${prefix}-${field.key}`}
          />
        </Field>
      ))}
    </>
  );
}
