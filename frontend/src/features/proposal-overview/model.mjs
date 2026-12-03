export const PROPOSAL_STATES=[
 {id:"draft",label:"Rascunho"},{id:"sent",label:"Enviado"},{id:"accepted",label:"Aprovado ou assinado"},
 {id:"closed",label:"Encerrado"},{id:"unknown",label:"Não informado"},
];

export function proposalState(row){
 if(row.signed_at||["approved","signed"].includes(row.status)) return "accepted";
 if(["rejected","cancelled","canceled","expired"].includes(row.status)) return "closed";
 return ["draft","sent"].includes(row.status)?row.status:"unknown";
}

export function summarizeProposals(rows){
 const stats=Object.fromEntries(PROPOSAL_STATES.map(({id})=>[id,{count:0,cents:0,known:true}]));
 for(const row of rows){
   const bucket=stats[proposalState(row)];
   bucket.count++;
   if(row.total==null||row.total===""||!Number.isFinite(Number(row.total))) bucket.known=false;
   else bucket.cents+=Math.round(Number(row.total)*100);
 }
 return stats;
}
