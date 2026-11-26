export const productFields=['model','description','category','colors','sizes','weight','price','sku'];
export function productDetails(body:Record<string,unknown>,previous:Record<string,unknown>={}){
 const details:Record<string,string>={};
 for(const key of productFields){const value=Object.prototype.hasOwnProperty.call(body,key)?body[key]:previous[key];if(value!==undefined){const max=key==='description'?2000:key==='model'?150:300;if(typeof value!=='string'||value.length>max)throw new Error('Campo inválido: '+key);details[key]=value.trim();}}
 if(!details.model)throw new Error('Informe o nome ou modelo do produto.');
 for(const [key,places,label] of [['price',2,'Preço'],['weight',3,'Peso']] as const){
  const value=details[key]||'';
  if(value&&!new RegExp('^\\d{1,9}(?:[.,]\\d{1,'+places+'})?$').test(value))throw new Error(label+' inválido. Use números positivos, com vírgula ou ponto decimal.');
  if(value)details[key]=value.replace(',','.');
 }
 return details;
}
export function validSlot(slot:unknown):slot is number{return Number.isInteger(slot)&&Number(slot)>=1&&Number(slot)<=2147483647;}
