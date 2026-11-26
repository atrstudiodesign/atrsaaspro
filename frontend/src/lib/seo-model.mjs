export const validAudit = (site) => site.technical_audit?.version === 1 && site.technical_audit?.status === 'complete' ? site.technical_audit : null;
export function seoSummary(items) {
 const active=items.filter(x=>x.status==='active'),audited=active.map(validAudit).filter(Boolean);
 return {sites:active.length,audited:audited.length,score:audited.length?Math.round(audited.reduce((s,x)=>s+x.score,0)/audited.length):null,issues:audited.length?audited.reduce((s,x)=>s+(x.issues?.length||0),0):null,inspected:active.filter(x=>x.google_data?.sources?.indexation?.status==='ok').length};
}
export function sourceLabel(source) {
 if(!source)return 'Não consultado';
 if(source.status==='ok')return 'Consulta realizada';
 if(source.status==='error')return 'Falha na consulta';
 if(source.status==='needs_connection')return 'Reconectar Google';
 return 'Selecionar propriedade';
}
export function indexLabel(source){
 if(source?.status!=='ok')return 'Não verificada';
 return source.verdict==='PASS'?'URL indexada':source.coverage||'URL não confirmada no índice';
}
export function safeSiteHref(domain){try{const u=new URL(/^https?:\/\//i.test(domain)?domain:'https://'+domain);return ['http:','https:'].includes(u.protocol)?u.href:null;}catch{return null;}}
