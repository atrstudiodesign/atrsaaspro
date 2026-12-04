const states = {
  connected: ["Conectado", "ok"],
  configured: ["Configurado", "ok"],
  not_connected: ["Não conectado", "pending"],
  not_configured: ["Não configurado", "pending"],
  disconnected: ["Desconectado", "pending"],
  pending: ["Pendente", "pending"],
  error: ["Com falha", "error"],
  failed: ["Com falha", "error"],
  revoked: ["Acesso revogado", "error"],
  expired: ["Acesso expirado", "error"],
};

export function providerState(value, { loading = false, failed = false } = {}) {
  if (loading) return ["Consultando", "neutral"];
  if (failed) return ["Consulta indisponível", "neutral"];
  return typeof value === "string" && Object.hasOwn(states, value)
    ? states[value]
    : ["Sem status confirmado", "neutral"];
}

export function integrationWorkspaceKey(user) {
  return JSON.stringify([user?.id ?? null, user?.tenant_id ?? null, Boolean(user?.is_super_admin)]);
}
