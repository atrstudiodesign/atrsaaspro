/**
 * Keep active client links only, with a positively matched client record.
 * A stored link alone is not enough: active client membership is also required.
 * @param {any[]} links
 * @param {any[]} clientMemberships
 */
export function allowedPortalLinks(links, clientMemberships) {
  const activeTenantIds = new Set(clientMemberships.map((membership) => membership.tenant_id));
  return links.filter((link) => activeTenantIds.has(link.tenant_id)
    && link.clients?.id === link.client_id && link.clients?.tenant_id === link.tenant_id)
    .sort((a, b) => String(a.tenant_id).localeCompare(String(b.tenant_id)));
}
