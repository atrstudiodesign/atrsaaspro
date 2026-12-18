export const PROSPECTING_ROUTE="/app/prospeccao";
export function prospectingAllowed(user, config = {}) {
  const enabled = config.enabled ?? process.env.REACT_APP_PROSPECTING_PILOT;
  const tenantId = config.tenantId ?? process.env.REACT_APP_PROSPECTING_PILOT_TENANT_ID;
  return enabled === "true" && Boolean(tenantId && user?.id && user?.tenant_id === tenantId &&
    user.role !== "client" && !user.demo_active &&
    (user.is_super_admin === true || user.effective_permissions?.["crm.read"] === true));
}
export const prospectingCanWrite = user =>
  prospectingAllowed(user) && (user.is_super_admin === true || user.effective_permissions?.["crm.write"] === true);
export const prospectingCanSeed = user =>
  prospectingCanWrite(user) && (user.is_super_admin === true || user.role === "owner");
