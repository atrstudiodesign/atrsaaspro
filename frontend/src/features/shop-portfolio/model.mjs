export const displayRegion=row=>[row.city,row.region,row.country].filter(Boolean).join(" · ");
const norm=value=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function portfolioRows(rows,q,status) {
  const search=norm(q.trim());
  return rows.filter(row=>(status==="all"||(status==="active"?row.active===true:status==="inactive"?row.active===false:row.featured===true))
    &&(!search||[row.name,row.services,row.domain,displayRegion(row)].some(x=>norm(x).includes(search))));
}
export function portfolioPayload(source,active,featured) {
  const clean=key=>String(source[key]??"").trim();
  let order=clean("sort_order");
  if(!/^\d{1,4}$/.test(order))throw new Error("Use uma ordem de 0 a 9999.");
  return {...Object.fromEntries(["name","services","domain","logo_url","city","region","notes"].map(key=>[key,clean(key)])),
    country:clean("country").toUpperCase(),sort_order:Number(order),active,featured};
}
