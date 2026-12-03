export const DAY = 86_400_000;
const iso = (date) => date.toISOString().slice(0, 10);
const time = (date) => Date.parse(date + "T00:00:00Z");
export const moveDay = (date, days) => iso(new Date(time(date) + days * DAY));
export const spToday = () => new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

export function periodFor(today, preset, customStart, customEnd) {
  const [year, month] = today.split("-").map(Number);
  if (preset === "all") return { start:null, end:null, previous:null };
  let start, end;
  if (preset === "month") {
    start = iso(new Date(Date.UTC(year,month-1,1))); end = iso(new Date(Date.UTC(year,month,0)));
    return { start, end, previous:{start:iso(new Date(Date.UTC(year,month-2,1))),end:moveDay(start,-1)} };
  }
  if (preset === "custom") {
    start = customStart; end = customEnd;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start||"") || !/^\d{4}-\d{2}-\d{2}$/.test(end||"") || !Number.isFinite(time(start)) || !Number.isFinite(time(end)) || start > end) return null;
  } else { end=today; start=moveDay(today,-29); }
  const days=(time(end)-time(start))/DAY+1;
  return {start,end,previous:{start:moveDay(start,-days),end:moveDay(start,-1)}};
}

export function partitionFinance(rows, today) {
  const result = {total:0,paid:0,open:0,late:0};
  for (const row of rows) {
    const number=Number(row.amount);
    if (!Number.isFinite(number)) continue;
    const cents=Math.round(number*100);
    result.total+=cents;
    if(row.status==="pago") result.paid+=cents;
    else { result.open+=cents; if(row.due_date&&row.due_date<today) result.late+=cents; }
  }
  return Object.fromEntries(Object.entries(result).map(([key,cents])=>[key,cents/100]));
}

export function inPeriod(row, period) {
  return Boolean(period && (!period.start || (row.due_date && row.due_date >= period.start && row.due_date <= period.end)));
}

export function matchesLedger(row,status,today) {
  if (status==="all") return true;
  if (status==="paid") return row.status==="pago";
  return row.status!=="pago" && (status!=="late" || Boolean(row.due_date && row.due_date<today));
}

export function possibleRepeats(rows) {
  const norm=s=>String(s??"").trim().toLowerCase().replace(/\s+/g," ");
  const groups=new Map();
  for (const row of rows) {
    if (!row.id || !row.tenant_id || !row.due_date || !norm(row.description) || row.amount==null || !Number.isFinite(Number(row.amount))) continue;
    const key=JSON.stringify([row.tenant_id,row.client_id||null,norm(row.client),row.project_id||null,row.kind,norm(row.description),Number(row.amount),row.due_date]);
    if(!groups.has(key)) groups.set(key,new Set());
    groups.get(key).add(row.id);
  }
  const matched=[...groups.values()].filter(ids=>ids.size>1);
  return {groups:matched.length, ids:new Set(matched.flatMap(ids=>[...ids]))};
}

export function receivableWindows(rows,today){
  const next7=moveDay(today,7), next30=moveDay(today,30);
  return [
    ["Vencidos",rows.filter(x=>x.due_date&&x.due_date<today)],
    ["Hoje",rows.filter(x=>x.due_date===today)],
    ["Próximos 7 dias",rows.filter(x=>x.due_date>today&&x.due_date<=next7)],
    ["Do 8º ao 30º dia",rows.filter(x=>x.due_date>next7&&x.due_date<=next30)]
  ];
}
