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

const SCRIPTS = {
  prospeccao: [
    ["0:00–0:20", "Mostre a hipótese", "Prospectar não começa mandando mensagem. Começa escolhendo um segmento e encontrando um sinal público de que uma entrega sua pode resolver algo."],
    ["0:20–0:50", "Mostre o modelo", "Registre a empresa, a fonte do sinal e a data. Escreva uma mensagem que ligue esse fato a uma entrega. Termine com uma pergunta curta: faz sentido eu enviar um esboço?"],
    ["0:50–1:10", "Prática", "Preencha uma linha para cada oportunidade real. Depois marque o próximo passo, em vez de tratar uma mensagem enviada como reunião confirmada."]
  ],
  operacao: [
    ["0:00–0:20", "Abra com um escopo", "Um projeto não começa só com o aceite. Começa quando uma entrega tem responsável, os insumos foram confirmados e todos sabem como bater o martelo."],
    ["0:20–0:50", "Demonstre a passagem", "Pegue uma entrega do escopo. Registre o insumo que falta, o responsável e um critério observável. Por exemplo: formulário testado e confirmação recebida."],
    ["0:50–1:10", "Prática", "Preencha uma linha por entrega e deixe o que não pertence ao escopo em uma lista de novos pedidos. Registre o aceite e a evidência juntos."]
  ],
  preco: [
    ["0:00–0:20", "Abra com o custo", "Antes de negociar, calcule o custo. Some horas da equipe, terceiros e rateio, sem contar o mesmo custo duas vezes."],
    ["0:20–0:55", "Mostre o cálculo", "Em um exemplo de custo 390, taxa de 5% e margem-alvo de 30% sobre o preço, divida 390 por 0,65. O preço é 600; sobram 180 após custo e taxa."],
    ["0:55–1:15", "Prática", "Simule um serviço seu. Registre moeda e ciclo. Se parcelar um ciclo, não multiplique a receita pela quantidade de parcelas. Revise antes de salvar o rascunho."]
  ]
};
export const recordingScript = course => SCRIPTS[course?.id] ?? [];
const html = value => String(value).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function courseHandout(course) {
  const script = recordingScript(course);
  if (!script.length) return "";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${html(course.title)} | Academia ATR</title><style>
  @page{size:A4;margin:16mm}body{font:14px/1.5 system-ui,sans-serif;color:#142920;max-width:700px;margin:2rem auto;padding:0 1rem}h1,h2{line-height:1.2}h1{margin-top:.3rem}h2{font-size:16px;margin-top:1.4rem}li{margin-bottom:.45rem}.brand{color:#275a46;font-weight:bold;letter-spacing:.1em}.line{height:1.3rem;border-bottom:1px solid #a1b3aa}@media print{body{max-width:none;margin:0;padding:0}section{break-inside:avoid}}</style></head><body>
  <p class="brand">ACADEMIA ATR · GUIA PRÁTICO</p><h1>${html(course.title)}</h1><p>${html(course.lesson)}</p>
  <section><h2>Antes de executar</h2><ol>${course.steps.map(x=>"<li>□ "+html(x)+"</li>").join("")}</ol></section>
  <section><h2>Preencha para um caso de teste</h2><p>Use o modelo CSV do curso para estruturar: ${course.columns.map(html).join(" · ")}.</p><p>Entregável, responsável e próximo passo:</p><div class="line"></div><div class="line"></div></section>
  <section><h2>Roteiro para futura gravação</h2><ol>${script.map(([time,title,voice])=>"<li><strong>"+html(time+" · "+title)+"</strong><br>"+html(voice)+"</li>").join("")}</ol></section></body></html>`;
}
