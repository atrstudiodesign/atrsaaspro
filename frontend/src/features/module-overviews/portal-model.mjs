export const canUse = (summary, permission) => summary?.capabilities?.[permission] === true;
export const canReadProduction = (summary) => ["portal.projects.read", "portal.tasks.read", "portal.production.read"].every((key) => canUse(summary, key));
export function acceptPortalSummary(summary, tenantHint) {
  if (!summary?.client) return { client: null };
  const { tenant_id, client } = summary;
  if (!client.id || !tenant_id || client.tenant_id !== tenant_id || (tenantHint && tenantHint !== tenant_id)) {
    throw new Error("O servidor não confirmou o vínculo deste cadastro.");
  }
  return summary;
}
export function acceptPortalProduction(summary, result) {
  return canReadProduction(summary) && result?.tenant_id === summary.tenant_id && result?.client?.id === summary.client.id
    ? { projects: Array.isArray(result.projects) ? result.projects : [], tasks: Array.isArray(result.tasks) ? result.tasks : [] }
    : null;
}
