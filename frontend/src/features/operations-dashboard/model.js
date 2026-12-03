export const providers = [
  { id: "ads", name: "Google Ads", caption: "Campanhas, anúncios e orçamentos", link: "/app/campanhas", action: "Acessar Google Ads", tone: "#40e79d", stats: [["cost", "Investimento"], ["conversions", "Conversões"]] },
  { id: "business_profile", name: "Perfil da Empresa", caption: "Unidades, avaliações e publicações", link: "/app/conta-google", action: "Gerenciar conexão", tone: "#f1e743", stats: [["rating", "Nota média"], ["interactions", "Interações"]] },
  { id: "search_console", name: "Search Console", caption: "SEO, cliques e indexação", link: "/app/seo", action: "Ver desempenho", tone: "#009dff", stats: [["clicks", "Cliques"], ["impressions", "Impressões"]] },
  { id: "analytics", name: "Analytics 4", caption: "Visitantes, eventos e conversões", link: "/app/conta-google", action: "Acessar GA4", tone: "#75ed68", stats: [["sessions", "Sessões"], ["views", "Visualizações"]] },
];
export const localDate = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
export const periodDays = (days, now = new Date()) => {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate()-1);
  const start = new Date(end.getFullYear(),end.getMonth(),end.getDate()-days+1);
  return {start:localDate(start),end:localDate(end)};
};
export const inPeriod = (value, period) => {
  const date = String(value ?? "").slice(0,10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= period.start && date <= period.end;
};
export const dailyDate = value => /^\d{8}$/.test(value ?? "") ? value.replace(/^(\d{4})(\d\d)(\d\d)$/,"$1-$2-$3") : value;
export function findSnapshot(history, id, period, propertyId) {
  if (!propertyId) return null;
  return history.find(s => s.source === id && String(s.property_id) === String(propertyId) && s.period_start === period.start && s.period_end === period.end && s.metrics?.status === "ok") ??
    history.find(s => s.source === id && String(s.property_id) === String(propertyId) && s.period_start <= period.start && s.period_end >= period.end && s.metrics?.status === "ok" && Array.isArray(s.metrics.daily)) ?? null;
}
export function snapshotMetrics(record, period) {
  if (!record) return null;
  if (record.period_start === period.start && record.period_end === period.end) return record.metrics;
  const daily = record.metrics.daily.map(row=>({...row,date:dailyDate(row.date)})).filter(row=>inPeriod(row.date,period));
  const sums = {};
  const hasRows = daily.length > 0;
  for (const key of ["clicks","impressions","sessions","views","conversions","cost"]) {
    if (hasRows && daily.every(row=>typeof row[key] === "number" && Number.isFinite(row[key]))) sums[key]=daily.reduce((n,row)=>n+row[key],0);
  }
  return {...sums,daily};
}
export const amount = (x, currency) => typeof x !== "number" || !Number.isFinite(x) ? "—" :
  currency && /^[A-Z]{3}$/.test(currency) ? new Intl.NumberFormat("pt-BR",{style:"currency",currency,maximumFractionDigits:0}).format(x) :
  new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1}).format(x);

export function meanDailyActiveUsers(daily) {
 const byDate=new Map((daily??[]).filter(row=>row.date&&typeof row.users==="number"&&Number.isFinite(row.users)&&row.users>=0).map(row=>[dailyDate(row.date),row.users]));
 return byDate.size?{mean:[...byDate.values()].reduce((sum,n)=>sum+n,0)/byDate.size,days:byDate.size}:{mean:null,days:0};
}
