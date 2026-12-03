const priorities = new Set(["baixa", "media", "alta", "urgente"]);

export function quickTaskInput(form) {
  const title = String(form.get("title") ?? "").trim();
  if (!title || title.length > 150) return { error: "Informe um título de até 150 caracteres." };
  const priority = String(form.get("priority") ?? "");
  if (!priorities.has(priority)) return { error: "Selecione uma prioridade válida." };
  const due_date = String(form.get("due") ?? "") || null;
  if (due_date) {
    const date = new Date(due_date + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due_date) || Number.isNaN(date.getTime()) || date.toISOString().slice(0,10) !== due_date) {
      return { error: "Informe um prazo válido." };
    }
  }
  return { payload: { title, priority, status: "todo", project_id: null, due_date, hours: 0, niche_data: {} } };
}
