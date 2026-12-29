import {buildCommand,commandTemplates,naturalTask} from "./mr-atr.mjs";
const normalize=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[.!?,]+$/,"");
const fieldPrompts=[
 ["Qual é o título da tarefa?","Quem é o responsável? Diga pular se não quiser informar.","Qual é o prazo? Diga a data completa ou pular.","Quantas horas? Diga pular se não quiser informar."],
 ["Qual é o nome do cliente?","Qual é o título da proposta?","Qual é o valor em reais?","Qual é a validade? Diga a data completa ou pular."],
 ["Qual é o nome do lead?","Qual é a empresa? Ou diga pular.","Qual é o e-mail? Ou diga pular.","Qual é o telefone? Ou diga pular.","Qual é a origem? Ou diga pular."],
 ["Qual é o nome do cliente?","Qual é a descrição do recebível?","Qual é o valor em reais?","Qual é a data de vencimento completa?","Qual é a categoria? Ou diga pular."],
 ["Qual é a descrição da despesa?","Qual é o valor em reais?","Qual é a data de vencimento completa?","Qual é a categoria? Ou diga pular."],
 ["Qual é o nome do projeto?","Qual é o cliente?","Qual é o orçamento em reais? Diga pular se não quiser informar.","Qual é a data de início completa? Ou diga pular.","Qual é a data final completa? Ou diga pular."],
];
function validDate(value){
 const clean=normalize(value),months=["janeiro","fevereiro","marco","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
 let y,m,d;
 let a=clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
 if(a){[,y,m,d]=a;}
 else if((a=clean.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/))){[,d,m,y]=a;}
 else if((a=clean.match(/^(\d{1,2}) de (\w+) de (\d{4})$/))){d=a[1];m=months.indexOf(a[2])+1;y=a[3];}
 else return null;
 const date=new Date(Date.UTC(Number(y),Number(m)-1,Number(d)));
 if(date.getUTCFullYear()!==Number(y)||date.getUTCMonth()+1!==Number(m)||date.getUTCDate()!==Number(d)||Number(y)<2000||Number(y)>2100)return null;
 return date.toISOString().slice(0,10);
}
function fieldValue(template,index,raw){
 const s=String(raw||"").trim(),p=normalize(s),label=template.fields[index];
 if(p==="pular"||p==="sem informacao")return index<template.required?null:"";
 if(!s||s.length>150||/[|\r\n]/.test(s))return null;
 if(label.includes("AAAA-MM-DD"))return validDate(s);
 if(label.includes("(R$)")){
  const v=s.replace(/R\$\s*|\s*reais?\s*$/gi,"").trim();
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(v))return null;
  const n=Number(v.replace(/\./g,"").replace(",","."));
  return Number.isFinite(n)&&n>=0&&n<=1e9&&(index>=template.required||n>0)?n.toFixed(2).replace(".",","):null;
 }
 if(/Horas/.test(label))return /^\d+(?:,\d{1,2})?$/.test(s)&&Number(s.replace(",","."))<=10000?s.replace(",","."):null;
 if(/E-mail/.test(label))return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)?s:null;
 if(/Telefone/.test(label))return /^[+0-9\s()-]{7,30}$/.test(s)&&s.replace(/\D/g,"").length>=7?s:null;
 return s;
}
function confirmation(index,values){
 const template=commandTemplates[index],command=buildCommand(template,values);
 if(!command)return {kind:"say",state:null,text:"Não consegui preparar esse registro. Nada foi gravado."};
 const description=template.fields.map((name,i)=>values[i]?name.replace(/\(opcional\)|AAAA-MM-DD/g,"").trim()+": "+values[i]:null).filter(Boolean).join(". ");
 return {kind:"say",state:{stage:"confirm",index,command},text:template.label+". "+description+". Diga exatamente confirmo a ação para gravar, ou cancelar."};
}
export function voiceDialogue(state,phrase){
 const text=String(phrase||"").trim().slice(0,4000),p=normalize(text);
 if(/^(?:desligar|desligue|encerrar chamada|tchau)$/.test(p))return {kind:"end",state:null};
 if(!p)return {kind:"say",state,text:"Não ouvi. Pode repetir?"};
 if(/^(?:cancelar|cancele|cancelar a acao)$/.test(p))return {kind:"say",state:null,text:"Cancelado. Nenhum novo registro foi criado."};
 if(state?.stage==="confirm"){
  if(p==="confirmo a acao")return {kind:"command",state:null,text:state.command};
  return {kind:"say",state,text:"Nada foi gravado. Diga confirmo a ação, ou cancelar."};
 }
 if(state?.stage==="fields"){
  const template=commandTemplates[state.index],value=fieldValue(template,state.values.length,text);
  if(value===null)return {kind:"say",state,text:"Não consegui validar esse dado. "+fieldPrompts[state.index][state.values.length]};
  const values=[...state.values,value];
  if(values.length===template.fields.length)return confirmation(state.index,values);
  return {kind:"say",state:{...state,values},text:fieldPrompts[state.index][values.length]};
 }
 // No spoken slash command can bypass the guided readback.
 if(p.startsWith("/"))return {kind:"say",state:null,text:"Vamos preparar a ação por voz. Diga criar tarefa, gerar proposta, cadastrar lead, registrar recebível, registrar despesa ou criar projeto."};
 const task=naturalTask(text);
 if(task){const title=task.slice("/criar tarefa ".length).split("|")[0].trim();if(title&&title.length<=150)return confirmation(0,[title,"","",""]);}
 const intent=p.replace(/^mr atr[, ]+|^por favor[, ]+/,"");
 const patterns=[/^(?:crie|criar|cadastre|cadastrar|adicione|adicionar) (?:uma )?tarefa\b/,/^(?:gere|gerar|crie|criar|prepare|preparar) (?:uma )?proposta\b/,/^(?:cadastre|cadastrar|crie|criar|adicione|adicionar) (?:um )?lead\b/,/^(?:registre|registrar|crie|criar) (?:um |uma )?(?:recebivel|cobranca)\b/,/^(?:registre|registrar|crie|criar) (?:uma )?despesa\b/,/^(?:crie|criar|cadastre|cadastrar) (?:um )?projeto\b/];
 const index=patterns.findIndex(reg=>reg.test(intent));
 if(index>=0)return {kind:"say",state:{stage:"fields",index,values:[]},text:fieldPrompts[index][0]};
 if(/^(?:exclu|apag|remov|suspend|edit|alter|envi|pag|public|cadastr|crie|criar|registre|registrar)/.test(intent))return {kind:"say",state:null,text:"Essa alteração ainda não está disponível por voz. Posso consultar dados ou preparar uma das seis ações seguras."};
 return {kind:"query",state:null,text};
}
