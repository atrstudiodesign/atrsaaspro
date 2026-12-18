const supported=new Set(["BRL","EUR","USD"]);
const open=new Set(["lead","contato","oportunidade","proposta"]);
const num=x=>x!==null&&x!==undefined&&String(x).trim()!==""&&Number.isFinite(Number(x))?Number(x):null;
export const validCurrency=x=>supported.has(x);
export function quote({hours,hourCost,thirdParty,allocated,fee,margin}){
 const values=[hours,hourCost,thirdParty,allocated,fee,margin].map(num);
 if(values.some(x=>x===null||x<0))return null;
 const [h,r,t,a,f,m]=values;
 if(f+m>=100)return null;
 const cost=Math.round((h*r+t+a)*100);
 if(!Number.isSafeInteger(cost)||cost<=0)return null;
 const minimum=Math.ceil((cost*100)/(100-f))/100;
 const price=Math.ceil((cost*100)/(100-f-m))/100;
 if(!Number.isFinite(price)||!Number.isSafeInteger(Math.round(price*100)))return null;
 return {cost:cost/100,minimum,price,profit:Math.round((price*(1-f/100)-cost/100)*100)/100};
}
export function scenarioOffset(mode,value){
 if(mode==="base")return 0;
 if(!["conservative","optimistic"].includes(mode))return null;
 const n=num(value);
 if(!Number.isInteger(n)||Math.abs(n)>100|| (mode==="conservative"?n>0:n<0))return null;
 return n;
}
export function forecast(rows,definitions={},offset=0){
 const cells=new Map(); const excluded=[];
 for(const row of rows){
  if(!open.has(row.stage)&&row.stage!=="venda")continue;
  const choice=definitions[row.id]??{};
  const cur=choice.currency||row.currency;
  const amount=num(row.value);
  const month=String(row.expected_close??"").slice(0,7);
  const p=num(choice.probability);
  if(!validCurrency(cur)||amount===null||amount<0||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||(row.stage!=="venda"&&(p===null||p<0||p>100))){excluded.push(row.id);continue;}
  const key=month+" "+cur, cell=cells.get(key)||{month,currency:cur,forecastCents:0,wonCents:0};
  if(row.stage==="venda")cell.wonCents+=Math.round(amount*100);
  else cell.forecastCents+=Math.round(amount*Math.max(0,Math.min(100,p+offset)));
  cells.set(key,cell);
 }
 return {cells:[...cells.values()].sort((a,b)=>a.month.localeCompare(b.month)||a.currency.localeCompare(b.currency)),excluded};
}
export function proposalSeed(row,client,input){
 const {currency,price,cycle,installments}=input||{};
 if(!row?.id||!String(row.title||"").trim()||!client||!String(client.name||client.company||"").trim()||!validCurrency(currency)||!["unique","monthly"].includes(cycle)||!Number.isInteger(installments)||installments<1||installments>36||!Number.isFinite(price)||price<=0)return null;
 return {form:{title:row.title,client_id:client.id,client_name:client.name||client.company,opportunity_id:row.id,currency,installments,payment_terms:cycle==="monthly"?"Serviço mensal. As parcelas referem-se a um ciclo mensal.":"Serviço de pagamento único."},item:{description:row.title,quantity:1,unit_price:price}};
}
