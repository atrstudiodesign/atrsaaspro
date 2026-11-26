import {productDetails,validSlot} from './products.ts';
const assert=(v:unknown)=>{if(!v)throw Error('Assertion failed');};
function fails(body:Record<string,unknown>){let failed=false;try{productDetails(body);}catch{failed=true;}assert(failed);}
Deno.test('accept decimal comma and point, preserve zero and normalize storage',()=>{
 for(const price of ['49,90','49.90','0','0,00','599']){const p=productDetails({model:' Mala ',price,weight:'0,750',tenant_id:'foreign'});assert(p.model==='Mala');assert(p.price===price.replace(',','.'));assert(p.weight==='0.750');assert(!('tenant_id' in p));}
});
Deno.test('reject negative malformed and overprecision amounts and missing model',()=>{
 for(const price of ['-1','NaN','1.2.3','1e3','12,999','€ 20','\\d'])fails({model:'Mala',price});
 for(const weight of ['-1','0,1234','1kg'])fails({model:'Mala',weight});
 fails({model:' '});fails({model:'x'.repeat(151)});fails({model:42});
});
Deno.test('partial edits preserve fields; slot must be a positive integer',()=>{
 const p=productDetails({price:'55,00'},{model:'Mala',description:'Original',sku:'DJ-01',weight:'1.25'});assert(p.model==='Mala');assert(p.sku==='DJ-01');assert(p.description==='Original');assert(p.price==='55.00');
 for(const s of [0,-1,1.5,'1',null,2147483648])assert(!validSlot(s));assert(validSlot(11));
});
