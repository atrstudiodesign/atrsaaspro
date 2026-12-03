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
  if (!canReadProduction(summary) || result?.tenant_id !== summary.tenant_id || result?.client?.id !== summary.client.id
    || !canReadProduction(result) || !Array.isArray(result.projects) || !Array.isArray(result.tasks)) return null;
  const projects = result.projects.filter(project => project?.id && (!project.tenant_id || project.tenant_id === summary.tenant_id)
    && (!project.client_id || project.client_id === summary.client.id));
  const projectIds = new Set(projects.map(project => project.id));
  const tasks = result.tasks.filter(task => task?.id && projectIds.has(task.project_id)
    && (!task.tenant_id || task.tenant_id === summary.tenant_id));
  return { projects, tasks };
}
