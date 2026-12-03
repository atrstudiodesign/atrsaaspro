const apiRoot="https://googleads.googleapis.com/v26";
export const validAdsId=id=>typeof id==="string"&&/^\d{10}$/.test(id);

export function adsErrorMessage(payload,status) {
  const error=payload?.error||{};
  const codes=(error.details||[]).flatMap(d=>(d.errors||[]).flatMap(x=>Object.values(x.errorCode||{})));
  const text=[error.message,error.status,...codes].join(" ");
  if(/CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION|ACTION_NOT_PERMITTED|DEVELOPER_TOKEN_NOT_APPROVED|not approved for production/i.test(text))return "O projeto OAuth da ATR não tem acesso de produção ao Google Ads. Confira o nível de acesso da API no Google Cloud.";
  if(/SERVICE_DISABLED|API has not been used|not enabled/i.test(text))return "A API Google Ads precisa ser ativada no mesmo projeto Google Cloud que emitiu o OAuth.";
  if(/USER_PERMISSION_DENIED|CUSTOMER_NOT_ENABLED|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(text)||status===401||status===403)return "O Google não autorizou a consulta de Ads com esta conta. Confira a conta selecionada e o acesso dela no Google.";
  return "O Google Ads não confirmou a consulta. Tente novamente após verificar o acesso à API.";
}

async function adsRequest(path,access,options={}) {
  const response=await fetch(apiRoot+path,{...options,headers:{Authorization:"Bearer "+access,...options.headers},signal:AbortSignal.timeout(20000)});
  const body=await response.json().catch(()=>null);
  if(!response.ok||body===null)throw new Error(adsErrorMessage(body,response.status));
  return body;
}

export async function discoverAds(access) {
  const response=await adsRequest("/customers:listAccessibleCustomers",access);
  return [...new Set((response.resourceNames||[]).map(name=>String(name).replace(/^customers\//,"")).filter(validAdsId))].sort();
}

export function parseAdsDaily(response, start, end) {
  const batches=Array.isArray(response)?response:[response];
  const byDate=new Map();
  const currencies=new Set();
  for(const row of batches.flatMap(b=>b.results||[])){
    const date=String(row.segments?.date||"");
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<start||date>end)continue;
    const currency=String(row.customer?.currencyCode||"");
    if(/^[A-Z]{3}$/.test(currency))currencies.add(currency);
    const value=byDate.get(date)||{date,clicks:0,impressions:0,cost:0,conversions:0};
    for(const [key,raw] of Object.entries({clicks:row.metrics?.clicks,impressions:row.metrics?.impressions,cost:row.metrics?.costMicros,conversions:row.metrics?.conversions})){
      const amount=Number(raw??0);
      if(Number.isFinite(amount))value[key]+=key==="cost"?amount/1000000:amount;
    }
    byDate.set(date,value);
  }
  if(currencies.size>1)throw new Error("A consulta retornou mais de uma moeda para a conta.");
  const daily=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
  const totals=Object.fromEntries(["clicks","impressions","cost","conversions"].map(key=>[key,daily.reduce((n,row)=>n+row[key],0)]));
  return {daily,...totals,currency:[...currencies][0]||null};
}

export async function collectAds(access,id,start,end) {
  if(!validAdsId(id)||![start,end].every(date=>/^\d{4}-\d{2}-\d{2}$/.test(date)))throw new Error("Conta ou período do Google Ads inválido.");
  const query="SELECT customer.currency_code, segments.date, metrics.clicks, metrics.impressions, metrics.cost_micros, metrics.conversions FROM customer WHERE segments.date BETWEEN '"+start+"' AND '"+end+"'";
  const data=await adsRequest("/customers/"+id+"/googleAds:searchStream",access,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query})});
  return {status:"ok",customer_id:id,...parseAdsDaily(data,start,end)};
}
