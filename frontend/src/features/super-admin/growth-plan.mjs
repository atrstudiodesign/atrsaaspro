const clean = value => value.trim().replace(/\*\*/g,"").replace(/^`|`$/g,"");
const sections = (source,prefix) => {
  const lines=source.split(/\r?\n/);
  const start=lines.findIndex(line=>line.startsWith(prefix));
  if(start<0)return [];
  const heading=lines[start].match(/^#+ /)?.[0].length ?? 3;
  const stop=lines.findIndex((line,i)=>i>start&&/^#+ /.test(line)&&(line.match(/^#+ /)?.[0].length ?? 10)<=heading);
  return lines.slice(start+1,stop<0?undefined:stop);
};
const cells=line=>line.slice(1,-1).split("|").map(clean);
const tables=lines=>{
  const blocks=[];
  let current=[];
  for(const raw of lines.concat("")) {
    const line=raw.trim();
    if(line.startsWith("|")&&line.endsWith("|"))current.push(cells(line));
    else if(current.length){
      if(current.length>=3&&current[1].every(v=>/^:?-{2,}:?$/.test(v)))blocks.push({head:current[0],rows:current.slice(2).filter(row=>row.length===current[0].length)});
      current=[];
    }
  }
  return blocks;
};
const bulletLines=lines=>lines.map(line=>line.trim()).filter(line=>/^(?:- |\d+\. )/.test(line)).map(line=>clean(line.replace(/^(?:- |\d+\. )/,"")));
export function parseGrowthPlan(markdown) {
  if(typeof markdown!=="string"||!markdown.trim())return null;
  const regions=[
    {id:"br",label:"Brasil",currency:"BRL",section:"### 4.3",competition:"## 3."},
    {id:"pt",label:"Lisboa",currency:"EUR",section:"### 4.1",competition:"## 1."},
    {id:"ao",label:"Angola",currency:"AOA",section:"### 4.2",competition:"## 2."},
  ].map(region=>{
    const [plan]=tables(sections(markdown,region.section));
    const rows=(plan?.rows??[]).map(([rank,product,niche,angle,price,channel])=>({rank:Number(rank),product,niche,angle,price,channel}))
      .filter(row=>Number.isInteger(row.rank)&&row.rank>0&&row.product&&row.price).sort((a,b)=>a.rank-b.rank);
    const distribution=sections(markdown,"### 5.3").map(line=>line.match(/^- \*\*([^:]*?)\s*\((\d{1,3})%/))
      .find(match=>match?.[1].trim()===region.label);
    const allocation=distribution ? Number(distribution[2]) : null;
    return {...region,rows,allocation:allocation>=0&&allocation<=100?allocation:null,competitors:tables(sections(markdown,region.competition))};
  });
  const [targets]=tables(sections(markdown,"### 5.6"));
  const [calendar]=tables(sections(markdown,"### 5.7"));
  const notes=bulletLines(sections(markdown,"## 6."));
  return regions.some(region=>region.rows.length)?{regions,targets,calendar,notes}:null;
}
const escapeCsv=value=>{
  let safe=String(value??"");
  if (/^\s*[=+\-@\t\r]/.test(safe)) safe="'"+safe;
  return '"'+safe.replace(/"/g,'""')+'"';
};
export function growthCsv(regions){
  return [["Mercado","Moeda de referência","Ordem no plano","Oferta","Nicho","Posicionamento","Preço do relatório","Canal"],
    ...regions.flatMap(({label,currency,rows})=>rows.map(row=>[label,currency,row.rank,row.product,row.niche,row.angle,row.price,row.channel]))]
    .map(row=>row.map(escapeCsv).join(";")).join("\r\n");
}
