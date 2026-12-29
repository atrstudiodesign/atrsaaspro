// No provider, microphone permission, or server connection is opened by this module.
export const commandTemplates = [
  {label:"Criar tarefa",prefix:"/criar tarefa",fields:["Título","Responsável (opcional)","Prazo AAAA-MM-DD (opcional)","Horas (opcional)"],required:1},
  {label:"Gerar proposta",prefix:"/gerar proposta",fields:["Cliente","Título","Valor (R$)","Validade AAAA-MM-DD"],required:3},
  {label:"Cadastrar lead",prefix:"/criar lead",fields:["Nome","Empresa","E-mail","Telefone","Origem"],required:1},
  {label:"Registrar recebível",prefix:"/criar cobrança",fields:["Cliente","Descrição","Valor (R$)","Vencimento AAAA-MM-DD","Categoria"],required:4},
  {label:"Registrar despesa",prefix:"/registrar despesa",fields:["Descrição","Valor (R$)","Vencimento AAAA-MM-DD","Categoria"],required:3},
  {label:"Criar projeto",prefix:"/criar projeto",fields:["Nome","Cliente","Orçamento (R$)","Início AAAA-MM-DD","Fim AAAA-MM-DD"],required:2},
];
export function buildCommand(template, fields){
  if(!template||!commandTemplates.includes(template)||!Array.isArray(fields)||fields.length!==template.fields.length)return null;
  const values=fields.map(v=>String(v||"").trim());
  if(values.slice(0,template.required).some(v=>!v)||values.some(v=>/[|\r\n]/.test(v)))return null;
  return template.prefix+" "+values.join(" | ");
}
export function naturalTask(text){
  // Only a clear imperative and a nonempty title. Never execute without reviewing.
  const match=String(text||"").trim().match(/^(?:mr atr[, ]+)?(?:crie|criar|cadastre|adicione)\s+(?:uma\s+)?tarefa\s+(?:chamada\s+|com o t[ií]tulo\s+)?(.+)$/i);
  if(!match||/[|\r\n]/.test(match[1]))return null;
  return "/criar tarefa "+match[1].trim()+" |  |  | ";
}
export function localPortugueseVoices(voices){
  return Array.from(voices||[]).filter(v=>v.localService===true&&/^pt(?:-|$)/i.test(v.lang)).sort((a,b)=>{
    const rank=v=>(/pt-br/i.test(v.lang)?8:0)+(/natural|neural|enhanced|premium/i.test(v.name)?4:0)+(v.default?1:0);
    return rank(b)-rank(a);
  });
}
