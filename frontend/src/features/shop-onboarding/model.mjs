import { onboardingProgress, onboardingSteps } from "../shop-orders/model.mjs";

export const stages = [
  ["pending", "A iniciar"],
  ["progress", "Em preparação"],
  ["complete", "Preparação concluída"],
];

export function summarizePreparation(payload, stage = "", query = "") {
  if (!Array.isArray(payload?.orders) || payload.orders.some(row =>
    !row || typeof row.id !== "string" || !row.id ||
    onboardingSteps.some(([key]) => typeof row[`onboarding_${key}`] !== "boolean")
  )) throw new Error("Fila de preparação não confirmada");
  const counts = { pending: 0, progress: 0, complete: 0 };
  const normalize = value => String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const term = normalize(query).trim();
  const rows = [];
  for (const order of payload.orders) {
    const done = onboardingProgress(order);
    const status = done === 0 ? "pending" : done === onboardingSteps.length ? "complete" : "progress";
    counts[status]++;
    if ((!stage || stage === status) && (!term || [order.id, order.clients?.name].some(value => normalize(value).includes(term)))) {
      rows.push({ order, status, done });
    }
  }
  return { counts, rows };
}
