export function portalAccessView({ tenantId, clientId, clients, links, users, memberships }) {
  const client = tenantId && clientId
    ? clients.find(entry => entry.id === clientId && entry.tenant_id === tenantId)
    : undefined;
  if (!client) return { client: null, activeLinks: [], candidates: [] };
  const tenantLinks = links.filter(link => link.tenant_id === tenantId && link.is_active === true);
  const members = new Set(memberships.filter(member => member.tenant_id === tenantId &&
    member.role === "client" && member.is_active === true).map(member => member.user_id));
  const activeLinks = tenantLinks.filter(link => link.client_id === clientId && members.has(link.user_id));
  const assigned = new Set(tenantLinks.map(link => link.user_id));
  const candidates = users.filter(user => members.has(user.id) && !assigned.has(user.id) && user.is_super_admin !== true);
  return { client, activeLinks, candidates };
}
