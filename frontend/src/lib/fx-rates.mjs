const SOURCE_ROOT = "https://www4.bcb.gov.br/Download/fechamento/";
export const FX_CURRENCIES = ["BRL", "EUR", "USD", "AOA"];
export const FX_SOURCE = "Banco Central do Brasil · câmbio de fechamento";
const MAX_AGE_DAYS = 7;
const dayMs = 86400000;
export function saoPauloDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const by = Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return by.year+"-"+by.month+"-"+by.day;
}
function validDay(value) {
  return typeof value==="string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value+"T00:00:00Z")) && new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;
}
function dayAge(day,now) {
  return (Date.parse(saoPauloDay(now)+"T00:00:00Z")-Date.parse(day+"T00:00:00Z"))/dayMs;
}
export function fxSourceUrl(day) {
  if (!validDay(day)) throw Error("Data inválida");
  return SOURCE_ROOT+day.replaceAll("-","")+".csv";
}
export function candidateDays(now = new Date()) {
  const anchor = Date.parse(saoPauloDay(now)+"T00:00:00Z");
  const dates=[];
  for (let offset=0;offset<=MAX_AGE_DAYS;offset++) {
    const d=new Date(anchor-offset*dayMs);
    if (d.getUTCDay()!==0&&d.getUTCDay()!==6) dates.push(d.toISOString().slice(0,10));
  }
  return dates;
}
function positiveDecimal(value) {
  if(typeof value!=="string"||!/^\d+,\d+$/.test(value))return null;
  const n=Number(value.replace(",","."));
  return Number.isFinite(n)&&n>0?n:null;
}
export function parseBcbClosingCsv(csv,day,now = new Date()) {
  if (!validDay(day)||dayAge(day,now)<0||dayAge(day,now)>MAX_AGE_DAYS||typeof csv!=="string"||csv.length>100000) throw Error("Boletim inválido");
  const dd=day.split("-").reverse().join("/");
  const keys={USD:["220","A"],EUR:["978","B"],AOA:["635","A"]};
  const rates={BRL:1};
  for (const line of csv.split(/\r?\n/)) {
    const c=line.trim().split(";").map(v=>v.trim());
    const code=c[3];
    if(!Object.hasOwn(keys,code))continue;
    if(Object.hasOwn(rates,code)||c.length!==8||c[0]!==dd||c[1]!==keys[code][0]||c[2]!==keys[code][1])throw Error("Cotação inconsistente");
    const buy=positiveDecimal(c[4]),sell=positiveDecimal(c[5]);
    if(buy===null||sell===null||buy>sell||sell/buy>1.5)throw Error("Taxa inválida");
    // BCB publishes BRL per foreign currency unit, including AOA. Use the midpoint.
    const perBrl=2/(buy+sell);
    if(!Number.isFinite(perBrl)||perBrl<=0||perBrl>1000000)throw Error("Taxa inválida");
    rates[code]=perBrl;
  }
  if(!FX_CURRENCIES.every(c=>Object.hasOwn(rates,c)))throw Error("Boletim incompleto");
  return Object.freeze({base:"BRL",kind:"indicative_midpoint",asOf:day,source:FX_SOURCE,sourceUrl:fxSourceUrl(day),rates:Object.freeze(rates)});
}
export function validateFxQuote(quote,now = new Date()) {
  if(quote?.base!=="BRL"||quote?.kind!=="indicative_midpoint"||quote?.source!==FX_SOURCE||!validDay(quote?.asOf)||quote.sourceUrl!==fxSourceUrl(quote.asOf))return false;
  if(dayAge(quote.asOf,now)<0||dayAge(quote.asOf,now)>MAX_AGE_DAYS)return false;
  return quote.rates?.BRL===1&&FX_CURRENCIES.every(c=>typeof quote.rates?.[c]==="number"&&Number.isFinite(quote.rates[c])&&quote.rates[c]>0&&quote.rates[c]<=1000000);
}
export function convertedPrice(brl,code,quote,now = new Date()) {
  if(typeof brl!=="number"||!Number.isFinite(brl)||brl<0||!FX_CURRENCIES.includes(code))return null;
  if(code==="BRL")return brl;
  if(!validateFxQuote(quote,now))return null;
  return brl*quote.rates[code];
}
export function displayPrice(brl,code,quote,locale = "pt-BR") {
  const value=convertedPrice(brl,code,quote);
  return value===null?null:new Intl.NumberFormat(locale,{style:"currency",currency:code, ...(code==="AOA"?{maximumFractionDigits:0,minimumFractionDigits:0}:{})}).format(value);
}
