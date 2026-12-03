export function summarizeCatalog(rows){
 const categories=new Map();
 let active=0,recurring=0,quote=0,suspended=0;
 for(const row of rows){
  if(row.active===false){suspended++; continue}
  active++;
  if(row.recurring===true)recurring++;
  if(!(Number(row.base_price)>0&&Number.isFinite(Number(row.base_price))))quote++;
  const category=String(row.category||"").trim()||"Sem categoria";
  categories.set(category,(categories.get(category)||0)+1);
 }
 return {active,recurring,quote,suspended,categories:[...categories].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"pt-BR"))};
}

export function proposalSeedFromCatalog(rows, requestedId){
 const id=String(requestedId||"").trim();
 if(!id||id.length>128)return null;
 const s=rows.find(x=>String(x.id)===id&&x.active!==false);
 const name=String(s?.name||"").trim();
 if(!s||!name)return null;
 const number=Number(s.base_price);
 const requiresQuote=!(Number.isFinite(number)&&number>0);
 return {title:`Proposta · ${name}`,item:{service_id:s.id,source_key:s.id,description:name,quantity:1,unit_price:requiresQuote?"":number,requiresQuote}};
}
