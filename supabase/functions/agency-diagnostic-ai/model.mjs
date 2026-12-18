const plans = [
 ["comercial",["agenda","Defina dono e próxima ação das oportunidades abertas."],["revision","Faça uma revisão semanal das propostas sem retorno."]],
 ["marketing",["origem","Registre o canal de origem dos novos leads."],["hipotese","Teste um gancho com hipótese e métrica definidas antes da publicação."]],
 ["operacao",["checklist","Crie um checklist de entrega para o serviço mais frequente."],["capacidade","Compare capacidade disponível e horas vendidas da próxima quinzena."]],
 ["financeiro",["margem","Calcule a margem das próximas propostas antes de enviar."],["fechamento","Feche o mês separando competência e recebimentos."]],
 ["pessoas",["papel","Atribua um responsável e um substituto às rotinas críticas."],["carga","Revise a carga de trabalho em uma reunião semanal curta."]],
 ["retencao",["inicio","Padronize o início de cada contrato com roteiro e responsáveis."],["renovacao","Agende revisões antes das próximas datas de renovação."]]
];
export function buildModelInput(version,scores){
 if(version!==1||!Array.isArray(scores)||scores.length!==6||scores.some(x=>!Number.isInteger(x)||x<0||x>100||x%5!==0))return null;
 const priorities=plans.map(([id],i)=>({id,score:scores[i],i})).filter(x=>x.score<100).sort((a,b)=>a.score-b.score||a.i-b.i).slice(0,3).map(({i,...p})=>p);
 if(!priorities.length)return null;
 return {version,pillars:plans.map(([id],i)=>({id,score:scores[i]})),options:priorities.map(({id})=>({pillar:id,options:plans.find(p=>p[0]===id).slice(1).map(([code,action])=>({code,action}))}))};
}
export function knownRecommendations(input,output){
 const picks=output?.choices;
 if(!Array.isArray(picks)||picks.length!==input.options.length)return null;
 if(new Set(picks.map(x=>x?.pillar)).size!==picks.length)return null;
 const actions=input.options.map(({pillar,options})=>options.find(x=>x.code===picks.find(p=>p?.pillar===pillar)?.code)?.action);
 return actions.every(Boolean)?actions:null;
}
export async function recommend({input,reserve,generate}){
 if(!input)return {status:400};
 let reserved;
 try{reserved=await reserve()}catch{return {status:503}}
 if(reserved!==true)return {status:reserved===false?429:503};
 try{
  const actions=knownRecommendations(input,await generate(input));
  return actions?{status:200,actions}:{status:502};
 }catch{return {status:502}}
}
