const ownerId="3137dca3-ea84-4ef8-a78e-f8390800a843";
const tenantId="d400a7f3-caa7-49f8-821d-0ead9302612b";
const ownerEmail="tramposshop@gmail.com";
const norm=(s)=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const isOwnerAccount=(ctx)=>ctx?.user?.id===ownerId;
const isAtrAiOwner=(ctx)=>isOwnerAccount(ctx)&&norm(ctx?.user?.email)===ownerEmail&&ctx.tid===tenantId&&ctx.profile?.is_super_admin===true&&ctx.tenant?.status==="active";
const rows=(d,key)=>Array.isArray(d?.[key])?d[key]:[];
function ownerAggregateInput(prompt,d){
 const p=norm(prompt);
 if(p.startsWith("/")||p.includes("cliente")) return null;
 let topic;
 if(/finance|inadimpl|cobran|receber|pagar|caixa/.test(p))topic="financeiro";
 else if(/lead|follow|comercial|pipeline|proposta|venda/.test(p))topic="comercial";
 else if(/projeto|tarefa|opera|prazo|entrega/.test(p))topic="operacao";
 else if(/estoque|compra|reposi|produto/.test(p))topic="estoque";
 else if(/atencao|prioridade|pendencia|risco|p0/.test(p))topic="prioridades";
 else if(/resumo|executivo|empresa|oportunidade|desempenho/.test(p))topic="executivo";
 else return null;
 const counts={};
 const categories={financeiro:["finance"],comercial:["leads","opportunities","proposals"],operacao:["projects","tasks"],estoque:["products","purchases"],prioridades:["finance","opportunities","projects","tasks"],executivo:["finance","leads","opportunities","proposals","projects","tasks","products"]};
 for(const k of categories[topic]) counts[k]=rows(d,k).length;
 return {topic,counts};
}
module.exports={isOwnerAccount,isAtrAiOwner,ownerAggregateInput};
