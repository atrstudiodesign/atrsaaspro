export const VERSION=1;
export const LEVELS=["Não fazemos","Pontual e informal","Processo definido","Processo aplicado","Medimos e melhoramos"];
export const PILLARS=[
 {id:"comercial",label:"Comercial",action:"Defina etapas do funil e revise oportunidades toda semana.",items:["Temos perfil de cliente ideal escrito?","Cada oportunidade tem próxima ação e responsável?","Registramos motivos de ganho e perda?","Medimos conversão por etapa do funil?","Revisamos propostas abertas toda semana?"]},
 {id:"marketing",label:"Marketing",action:"Mapeie origem dos leads e compare os canais pelo custo de aquisição.",items:["Temos metas claras de aquisição por canal?","Registramos a origem dos leads?","Medimos custo por lead qualificado?","Testamos novos criativos com uma hipótese por vez?","Revisamos retorno por campanha com dados confiáveis?"]},
 {id:"operacao",label:"Operação",action:"Documente a entrega mais frequente e meça prazo e retrabalho.",items:["Cada entrega tem escopo e prazo registrados?","As rotinas mais comuns têm checklist?","Acompanhamos pendências e retrabalho?","Medimos capacidade antes de aceitar projetos?","Conferimos a qualidade antes de enviar ao cliente?"]},
 {id:"financeiro",label:"Financeiro",action:"Feche o mês separando entradas de caixa e margem dos serviços.",items:["Separamos previsão de dinheiro já recebido?","Registramos custos por serviço?","Calculamos margem antes de enviar propostas?","Fazemos fechamento mensal de receita e despesas?","Projetamos caixa e compromissos futuros?"]},
 {id:"pessoas",label:"Pessoas",action:"Defina responsáveis e organize uma revisão curta da carga de trabalho.",items:["As responsabilidades da equipe estão claras?","A equipe tem metas ligadas à sua função?","Revisamos carga de trabalho por pessoa?","Existe rotina de feedback e formação?","Cobrimos ausências sem depender de uma só pessoa?"]},
 {id:"retencao",label:"Retenção",action:"Marque revisões de resultado e acompanhe renovações com antecedência.",items:["Temos um roteiro de início para novos clientes?","Acompanhamos sinais de insatisfação?","Revisamos resultados com o cliente regularmente?","Temos responsáveis e datas para as renovações?","Registramos os motivos de cancelamento?"]},
];
export const questionId=(id,index)=>id+"-"+(index+1);
export function assess(answers){
 const metrics=PILLARS.map(p=>{
  const scores=p.items.map((_,i)=>answers?.[questionId(p.id,i)]);
  if(scores.some(x=>!Number.isInteger(x)||x<0||x>4))return null;
  return {id:p.id,label:p.label,score:scores.reduce((a,b)=>a+b,0)*5,action:p.action};
 });
 if(metrics.some(x=>!x))return null;
 const priorities=metrics.filter(p=>p.score<100).sort((a,b)=>a.score-b.score).slice(0,3);
 return {version:VERSION,metrics,priorities};
}
export function radarPoints(metrics,radius=62,center=85){
 return metrics.map((item,i)=>{const a=-Math.PI/2+i*Math.PI/3;const r=radius*item.score/100;return [center+Math.cos(a)*r,center+Math.sin(a)*r].map(x=>x.toFixed(2)).join(",");}).join(" ");
}
export function compareAssessments(latest,previous){
 if(!latest||!previous||latest.version!==previous.version)return null;
 return latest.metrics.map(m=>({id:m.id,delta:m.score-previous.metrics.find(o=>o.id===m.id)?.score}));
}
