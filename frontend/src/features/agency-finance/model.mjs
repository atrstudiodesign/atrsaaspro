const MAX=1e10;
function number(value,{min=0,max=MAX,integer=false}={}){
 const raw=String(value??"").trim();
 if(!/^\d+(?:\.\d+)?$/.test(raw))return null;
 const n=Number(raw);
 return Number.isFinite(n)&&n>=min&&n<=max&&(!integer||Number.isInteger(n))?n:null;
}
const amount=value=>{const n=number(value);return n===null?null:Math.round(n*100)};
const units=x=>x/100;
const quantity=(x,integer=true)=>number(x,{integer});
const percent=x=>{const n=number(x,{max:100});return n===null?null:n/100};
const complete=(xs)=>xs.every(n=>n!==null);
export const validScenario=(f)=>["BRL","EUR","USD"].includes(f.currency)&&/^\d{4}-(?:0[1-9]|1[0-2])$/.test(f.month||"");

export function clientEconomics(f){
 if(!validScenario(f)||!String(f.client||"").trim())return null;
 const [gross,refund,direct,allocation,acquisition]=[f.revenue,f.refunds,f.direct,f.allocated,f.acquisition].map(amount);
 const customers=quantity(f.customers);
 const financial=complete([gross,refund,direct,allocation]);
 const net=financial?gross-refund:null;
 const profit=financial?net-direct-allocation:null;
 const cac=acquisition!==null&&customers>0?units(acquisition)/customers:null;
 return {cac,net:net===null?null:units(net),profit:profit===null?null:units(profit),margin:net>0?profit/net:null};
}
export function monthlyDre(f){
 if(!validScenario(f))return null;
 const side=prefix=>{const [gross,refund,cost,expense]=["Revenue","Refunds","Costs","Expenses"].map(k=>amount(f[prefix+k]));if(!complete([gross,refund,cost,expense]))return null;return {net:units(gross-refund),cost:units(cost),expense:units(expense),profit:units(gross-refund-cost-expense)};};
 const budget=side("budget"),actual=side("actual");
 return {budget,actual,delta:budget&&actual?Math.round((actual.profit-budget.profit)*100)/100:null};
}
export function marketing(f){
 if(!validScenario(f))return null;
 const [media,extra,ticket]=[f.media,f.extra,f.ticket].map(amount);
 const [leads,conversion,newShare,margin]=[quantity(f.leads),percent(f.conversion),percent(f.newShare),percent(f.margin)];
 if(!complete([media,extra,ticket,leads,conversion,newShare,margin]))return null;
 const sales=leads*conversion,newCustomers=sales*newShare;
 const revenue=Math.round(sales*ticket), contribution=Math.round(revenue*margin);
 return {sales,newCustomers,revenue:units(revenue),roas:media>0?revenue/media:null,cac:newCustomers>0?units(media+extra)/newCustomers:null,contribution:units(contribution-media-extra)};
}
export function ote(f){
 if(!validScenario(f))return null;
 const [fixed,target,attained]=[f.fixed,f.target,f.attained].map(amount);
 const [below,at,above]=[f.below,f.at,f.above].map(percent);
 if(!complete([fixed,target,attained,below,at,above])||target===0||below>at||at>above)return null;
 const threshold=Math.round(target*0.8);
 const commission=actual=>Math.round(Math.min(actual,threshold)*below+Math.max(0,Math.min(actual,target)-threshold)*at+Math.max(0,actual-target)*above);
 return {goal:units(fixed+commission(target)),simulated:units(fixed+commission(attained)),variable:units(commission(attained)),achievement:attained/target};
}