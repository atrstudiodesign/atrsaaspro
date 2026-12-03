// Public API metric identifiers. The Google response omits value for a dated zero.
export const businessProvider = "google_business_profile";
export const businessScope = "https://www.googleapis.com/auth/business.manage";
export const locationPattern = /^locations\/[0-9]{1,30}$/;
const metricGroups = {
  search_views: ["BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH"],
  maps_views: ["BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_MAPS"],
  website_clicks: ["WEBSITE_CLICKS"],
  call_clicks: ["CALL_CLICKS"],
  directions: ["BUSINESS_DIRECTION_REQUESTS"],
};
const metrics = Object.values(metricGroups).flat();

export function businessMetricsUrl(location, start, end) {
  if (!locationPattern.test(location)) throw new Error("Ficha inválida.");
  const url = new URL("https://businessprofileperformance.googleapis.com/v1/" + location + ":fetchMultiDailyMetricsTimeSeries");
  for (const metric of metrics) url.searchParams.append("dailyMetrics", metric);
  for (const [which, date] of [["start", start], ["end", end]]) {
    const [year, month, day] = date.split("-");
    for (const [field, value] of Object.entries({ year, month, day }))
      url.searchParams.set("dailyRange." + which + "_date." + field, String(Number(value)));
  }
  return url.toString();
}

export function readBusinessMetrics(response, start, end) {
  const rows = new Map();
  for (const group of response?.multiDailyMetricTimeSeries ?? []) {
    for (const item of group.dailyMetricTimeSeries ?? []) {
      if (!metrics.includes(item.dailyMetric) || item.dailySubEntityType) continue;
      for (const observation of item.timeSeries?.datedValues ?? []) {
        const { year, month, day } = observation.date ?? {};
        if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1 || day > 31) continue;
        const date = [year, String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
        if (date < start || date > end) continue;
        const value = observation.value === undefined ? 0 : Number(observation.value);
        if (!Number.isSafeInteger(value) || value < 0 || observation.value === null) continue;
        if (!rows.has(date)) rows.set(date, {});
        rows.get(date)[item.dailyMetric] = value;
      }
    }
  }
  const daily = [...rows].sort(([a], [b]) => a.localeCompare(b)).map(([date, values]) => {
    const row = { date };
    for (const [key, parts] of Object.entries(metricGroups)) {
      if (parts.every(part => Object.hasOwn(values, part))) row[key] = parts.reduce((sum, part) => sum + values[part], 0);
    }
    return row;
  }).filter(row => Object.keys(row).length > 1);
  const totals = {};
  for (const key of Object.keys(metricGroups)) {
    const values = daily.filter(row => Object.hasOwn(row, key));
    if (values.length) totals[key] = values.reduce((sum, row) => sum + row[key], 0);
  }
  return { ...totals, daily };
}

const apiNames={
  accounts:"My Business Account Management API",
  locations:"My Business Business Information API",
  metrics:"Business Profile Performance API",
};
export function businessApiFailure(stage,status,body) {
  const api=apiNames[stage]||"API do Perfil da Empresa";
  const error=body?.error||{};
  const details=Array.isArray(error.details)?error.details:[];
  const reasons=details.map(d=>String(d.reason||""));
  const message=String(error.message||"");
  const statusName=String(error.status||"");
  const quotaZero=details.some(d=>[d.metadata?.quota_limit_value,
    ...(Array.isArray(d.violations)?d.violations.map(v=>v.quotaValue):[])].some(v=>v===0||v==="0"))
    || /(?:quota|limit)[^\n]{0,60}\b(?:limit|value)\s*[:=]?\s*0\b/i.test(message);
  if(reasons.some(r=>["SERVICE_DISABLED","API_DISABLED","SERVICE_NOT_ACTIVATED"].includes(r))||/has not been used|has not been enabled|api is disabled/i.test(message))
    return {code:"api_disabled",stage,message:`${api}: o Google retornou API desativada nesse projeto OAuth. Se acabou de ativar, aguarde alguns minutos e tente novamente.`};
  if((status===429||statusName==="RESOURCE_EXHAUSTED")&&quotaZero)
    return {code:"access_not_approved",stage,message:`${api}: o Google informou limite de cota zero. Solicite acesso básico às APIs do Perfil da Empresa para o projeto OAuth; não é pedido de aumento de cota.`};
  if(status===429||statusName==="RESOURCE_EXHAUSTED")
    return {code:"quota_exceeded",stage,message:`${api}: o Google recusou a consulta por cota (HTTP 429). Confira o limite da API no Google Cloud: zero significa acesso básico ainda não aprovado.`};
  if(status===401||reasons.includes("ACCESS_TOKEN_SCOPE_INSUFFICIENT"))
    return {code:"authorization",stage,message:`${api}: o Google recusou a autorização. Confirme que autorizou com a conta que administra a ficha.`};
  if(status===403)
    return {code:"permission_denied",stage,message:`${api}: o Google recusou acesso (HTTP 403). Confira a aprovação do projeto e se a conta conectada gerencia a ficha.`};
  return {code:"provider_error",stage,message:`${api}: o Google não confirmou a consulta. Tente novamente em instantes.`};
}
