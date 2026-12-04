export const areaKinds=Object.freeze({city:"Cidade",neighborhood:"Bairro",region:"Região",state:"Estado"});
const fold=value=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export const areaSlug=value=>fold(value).replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
export function areaPayload(values, flags) {
  const limits={name:160,city:100,region:100,seo_title:160,seo_description:320,seo_intro:2000};
  const data=Object.fromEntries(Object.entries(limits).map(([key,max])=>{
    const value=String(values[key]??"").trim();
    if(value.length>max)throw new Error("Um campo ultrapassou o tamanho permitido.");
    return [key,value];
  }));
  const slug=areaSlug(String(values.slug??"").trim()||data.name),kind=String(values.kind??"");
  const order=String(values.sort_order??"0").trim();
  if(!data.name||!slug||slug.length>160||!Object.hasOwn(areaKinds,kind)||!/^\d{1,4}$/.test(order))
    throw new Error("Confira nome, identificador, tipo e ordem do local.");
  return {...data,slug,kind,sort_order:Number(order),active:flags.active===true,featured:flags.featured===true};
}
export function areaRows(rows,query,status,kind) {
  const q=fold(query).trim();
  return rows.filter(row=>(!q||fold([row.name,row.slug,row.city,row.region].join(" ")).includes(q)) &&
    (status==="all"||(status==="active"&&row.active)||(status==="inactive"&&!row.active)||(status==="featured"&&row.featured)) &&
    (kind==="all"||row.kind===kind));
}
