// Staging-only domain rules. No routes, writes, provider calls or price defaults.
const SKU = "agency_management";
const ACTIVE = new Set(["RECEIVED"]);
const BLOCKED = new Set([
  "REFUNDED", "REFUND_IN_PROGRESS", "PARTIALLY_REFUNDED", "CHARGEBACK_REQUESTED",
  "CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL", "DELETED"
]);
const HOLD = new Set(["PENDING", "OVERDUE", "CONFIRMED", "AUTHORIZED",
  "AWAITING_RISK_ANALYSIS", "RECEIVED_IN_CASH", "REFUND_REQUESTED"]);
const validEnvironment = value => value === "sandbox" || value === "production";
const nonempty = value => typeof value === "string" && value.length > 0 && value.length <= 128;
const validClock = value => Number.isSafeInteger(value) && value > 0;
const validAmount = value => Number.isSafeInteger(value) && value > 0;

// order: persisted by verified tenant billing permission, one immutable amount per period.
// payment: normalized from a fresh server-side GET using the matching Asaas account;
// never from the browser, success redirect, or webhook payload. Mapping follows
// Asaas PAYMENT_RECEIVED, not PAYMENT_CONFIRMED (not yet settled).
export function resolveAgencyAddonPeriod(order, payment, now) {
  if (!validClock(now) || !order || order.sku !== SKU || !nonempty(order.id) ||
      !nonempty(order.tenantId) || !nonempty(order.providerAccountId) ||
      !nonempty(order.providerCustomerId) || !nonempty(order.providerPaymentId) ||
      !validEnvironment(order.environment) || order.currency !== "BRL" ||
      !validAmount(order.amountCents) || !validClock(order.periodStart) ||
      !validClock(order.periodEnd) || order.periodEnd <= order.periodStart) {
    return { outcome:"reject", reason:"invalid-order" };
  }
  if (!payment || payment.provider !== "asaas" ||
      payment.accountId !== order.providerAccountId ||
      payment.environment !== order.environment || payment.id !== order.providerPaymentId ||
      payment.customerId !== order.providerCustomerId ||
      payment.externalReference !== "atrsaas-agency-addon:" + order.id) {
    return { outcome:"reject", reason:"unlinked-payment" };
  }
  if (BLOCKED.has(payment.status) || payment.deleted === true || payment.hasRefundOrDispute === true) {
    return { outcome:"revoke-period", orderId:order.id, tenantId:order.tenantId };
  }
  if (payment.currency !== order.currency || !validAmount(payment.amountCents) ||
      payment.amountCents !== order.amountCents) {
    return { outcome:"hold", reason:"payment-mismatch" };
  }
  if (HOLD.has(payment.status)) return { outcome:"hold", reason:"not-settled" };
  if (!ACTIVE.has(payment.status) || payment.billingType === "RECEIVED_IN_CASH" ||
      !["PIX","CREDIT_CARD","BOLETO"].includes(payment.billingType) ||
      payment.hasRefundOrDispute !== false || payment.deleted !== false) {
    return { outcome:"hold", reason:"review-required" };
  }
  if (now >= order.periodEnd) return { outcome:"hold", reason:"period-ended" };
  return { outcome:"settled-period", orderId:order.id, tenantId:order.tenantId,
    validFrom:order.periodStart, expiresAt:order.periodEnd };
}

// Policy helper for tests: project only the verified, unrevoked period for the
// active tenant. A replay cannot extend the stored period. Provider ordering,
// event idempotency, row locks and grant projection belong to the DB adapter.
export function agencyPaidPeriodIsCurrent(period, activeTenantId, now) {
  return validClock(now) && period?.outcome === "settled-period" &&
    nonempty(activeTenantId) && period.tenantId === activeTenantId &&
    period.validFrom <= now && now < period.expiresAt;
}
