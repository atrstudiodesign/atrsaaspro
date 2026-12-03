import { onboardingProgress, onboardingSteps } from "../shop-orders/model.mjs";
import { shopCatalogRows, shopSelectionsFromResponse } from "../service-catalog/shop-model.mjs";

export function shopAdminAccess(user) {
  const contextAllowed = Boolean(user?.id && user?.tenant_id && user.role !== "client"
    && (user.is_super_admin === true || (!user.demo_active && (!user.subscription_required || user.subscription_active))));
  const has = (key) => contextAllowed && (user.is_super_admin === true || user.effective_permissions?.[key] === true);
  const catalog = has("services.read");
  const portfolio = catalog && has("clients.read");
  const demands = catalog && has("crm.read");
  return { catalog, orders: catalog && has("clients.read"), writable: catalog && has("services.write"),
    demands, demandsWritable: demands && has("crm.write"), portfolio, portfolioWritable: portfolio && has("clients.write") };
}

export function catalogOverview(services, response) {
  if (!Array.isArray(services)) throw new Error("Catálogo não confirmado");
  const groups = shopCatalogRows(services, shopSelectionsFromResponse(response));
  return { active: groups.available.length, paused: groups.paused.length };
}

export function draftOverview(response) {
  if (!Array.isArray(response?.orders)) throw new Error("Pedidos não confirmados");
  return {
    visible: response.orders.length,
    complete: response.orders.filter(row => onboardingProgress(row) === onboardingSteps.length).length,
  };
}
