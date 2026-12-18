export const DIMENSIONS = { hook:"Gancho", angle:"Ângulo", pacing:"Ritmo", format:"Formato" };
export const CREATIVE_MIN = { views: 1000, conversions: 20 };
const clean = value => String(value ?? "").trim().toLocaleLowerCase("pt-BR");
const whole = value => clean(value) !== "" && Number.isSafeInteger(Number(value)) && Number(value) >= 0;
const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value).toJSON()?.slice(0,10) === value;
const interval = (k,n) => {
  const p=k/n,z=1.96,s=1+z*z/n;
  const c=(p+z*z/(2*n))/s,m=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/s;
  return [c-m,c+m];
};
export function compareCreative(a,b) {
  const context=["channel","objective","audience","placement","event","from","to"];
  if(context.some(k=>!clean(a[k])||!clean(b[k])) ||
    [a,b].some(x=>!date(x.from)||!date(x.to)||x.from>x.to)) return {status:"missing"};
  if(context.some(k=>clean(a[k])!==clean(b[k]))) return {status:"incomparable"};
  const dims=Object.keys(DIMENSIONS);
  if(dims.some(k=>!clean(a[k])||!clean(b[k]))) return {status:"missing"};
  const changed=dims.filter(k=>clean(a[k])!==clean(b[k]));
  if(changed.length!==1) return {status:"multiple",changed};
  if([a,b].some(x=>!whole(x.views)||!whole(x.conversions)||Number(x.conversions)>Number(x.views))) return {status:"invalid"};
  if([a,b].some(x=>Number(x.views)<CREATIVE_MIN.views||Number(x.conversions)<CREATIVE_MIN.conversions)) return {status:"insufficient"};
  const stats=[a,b].map(x=>({rate:Number(x.conversions)/Number(x.views),band:interval(Number(x.conversions),Number(x.views))}));
  const [l,r]=stats;
  const lead=l.band[0]>r.band[1]?"A":r.band[0]>l.band[1]?"B":null;
  return {status:"compared",stats,lead,dimension:changed[0]};
}
export const COURSES=[
 {id:"prospeccao",pillars:["Comercial","Marketing"],title:"Vendas e prospecção",lesson:"Antes de abrir contato, documente um fato público que explique a oportunidade. Uma boa primeira mensagem apresenta esse fato, uma entrega específica e uma pergunta fácil de responder.",steps:["Defina segmento, região e sinal de compra verificável.","Registre empresa, canal comercial público e a origem do sinal.","Escreva o próximo passo com data e acompanhe respostas e reuniões qualificadas."],columns:["Empresa","Segmento","Sinal e fonte","Canal comercial","Próximo passo","Data","Status"]},
 {id:"operacao",pillars:["Operação","Pessoas","Retenção"],title:"Operação e processos",lesson:"Padronize a passagem comercial → execução. Cada entrega precisa de responsável, prazo, insumos e critério de aceite. Separe bloqueio por falta de material de atraso interno.",steps:["Transforme o escopo aprovado em entregas verificáveis.","Confirme arquivos e acessos antes de iniciar a contagem do prazo.","Registre evidência, revisão e aceite; encaminhe pedidos extras para nova proposta."],columns:["Entrega","Responsável","Insumo","Prazo","Critério de aceite","Evidência","Status"]},
 {id:"preco",pillars:["Financeiro"],title:"Precificação",lesson:"Meça o custo de executar antes de prometer um preço. Separe tempo da equipe, terceiros, rateio e taxas. Registre moeda e se o valor corresponde a uma entrega ou a um ciclo mensal.",steps:["Estime horas por etapa e multiplique pelo custo por hora.","Acrescente custos de terceiros e rateio uma única vez.","Valide margem, prazo e parcelas no editor da proposta sem lançar recebido."],columns:["Serviço","Moeda","Ciclo","Horas","Custo por hora","Terceiros","Rateio","Taxa (%)","Margem-alvo (%)","Preço aprovado"]}
];
export const courseForPillar = name => COURSES.find(x=>x.pillars.some(p=>clean(p)===clean(name)))?.id ?? null;
export const courseCSV = course => "\uFEFF"+course.columns.join(";")+"\r\n";
