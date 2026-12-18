const actions=Object.freeze({
 NO_CLOSE_DATE:Object.freeze({code:"NO_CLOSE_DATE",title:"Defina uma previsão de fechamento",detail:"Revise no pipeline as oportunidades abertas sem data de fechamento. Defina a data com base no próximo passo acordado."}),
 NO_LINKED_CLIENT:Object.freeze({code:"NO_LINKED_CLIENT",title:"Vincule o cadastro de cliente",detail:"Confirme o cadastro correto antes de editar ou preparar uma proposta para a oportunidade."}),
 NO_POSITIVE_VALUE:Object.freeze({code:"NO_POSITIVE_VALUE",title:"Revise os valores do pipeline",detail:"Confirme se houve estimativa de valor. Mantenha o que estiver em negociação separado do que foi recebido."}),
});
const codes=Object.freeze(Object.keys(actions));

const band=n=>n>=15?"ALTA":n>=5?"MEDIA":"BAIXA";
export function auditModelInput(counts){
 if(!counts||typeof counts!=="object"||Array.isArray(counts)||Object.keys(counts).length!==codes.length)return null;
 if(codes.some(code=>!Number.isSafeInteger(counts[code])||counts[code]<0))return null;
 // Exact counts are not transmitted to the model. Positive counts only
 // determine one of three fixed severity bands.
 return codes.filter(code=>counts[code]>0).map(code=>({code,severity:band(counts[code])}));
}

export async function chooseAuditAction({counts,reserve,generate}){
 const input=auditModelInput(counts);
 if(!input)return {status:503,action:null};
 if(!input.length)return {status:200,action:null};
 try{
  const allowed=await reserve();
  if(allowed!==true)return {status:allowed===false?429:503,action:null};
 }catch{return {status:503,action:null};}
 try{
  const selected=await generate(input);
  if(!selected||typeof selected!=="object"||Array.isArray(selected)||Object.keys(selected).length!==1||!input.some(r=>r.code===selected.code)){
   return {status:502,action:null};
  }
  return {status:200,action:actions[selected.code]};
 }catch{return {status:502,action:null};}
}
