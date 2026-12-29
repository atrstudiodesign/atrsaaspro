const {createHash}=require("node:crypto");
const CALLS="https://api.openai.com/v1/realtime/calls";
const TOPICS=["executivo","financeiro","comercial","operacao","estoque","prioridades"];
const MODULES=["Dashboard","Inteligência","Agenda","Cobrança","Contratos","Saúde das integrações","Integrações","Conta Google","Webhooks","Segurança e acessos","CRM","Gestão da Agência","SEO","Tráfego pago","Contas Ads","Campanhas","Follow-up","Propostas","Clientes","Serviços","ATR Shop","Projetos","Produção","Tarefas","Capacidade","Financeiro","Estoque","Atendimento","Compras","Locação","WhatsApp","Automação","Documentos","Relatórios de serviços","Planos","Equipe","Configurações","Super Admin","Caçador de leads","Engajar","Social Studio","Auditor de site"];
const tool=(name,description,properties,required=Object.keys(properties))=>({type:"function",name,description,parameters:{type:"object",properties,required,additionalProperties:false}});
const TOOLS=[
 tool("open_module","Abrir módulo real do SaaS.",{module:{type:"string",enum:MODULES}}),
 tool("back_to_previous","Voltar à tela anterior.",{}),
 tool("highlight_control","Destacar um título, botão ou rótulo visível na tela atual, sem clicar.",{label:{type:"string",maxLength:100}}),
 tool("aggregate_summary","Consultar apenas contagens agregadas autorizadas da empresa. Não identifica clientes.",{topic:{type:"string",enum:TOPICS}}),
 tool("prepare_record","Preparar rascunho, sem gravar. Pergunte os campos faltantes; o usuário confirma na tela. Campos na ordem descrita.",{kind:{type:"string",enum:["tarefa","proposta","lead","recebivel","despesa","projeto"]},fields:{type:"array",maxItems:5,items:{type:"string",maxLength:150}}}),
 tool("end_call","Encerrar a conversa quando o usuário solicitar.",{})
];
function config(env=process.env){
 const key=String(env.ATR_REALTIME_API_KEY||"").trim(), model=String(env.ATR_REALTIME_MODEL||"").trim(), limit=Number(env.ATR_REALTIME_MAX_DAILY_CALLS);
 const enabled=env.ATR_REALTIME_ENABLED==="true"&&Boolean(key)&&["gpt-realtime-2.1","gpt-realtime","gpt-realtime-mini"].includes(model)&&Number.isInteger(limit)&&limit>=1&&limit<=3;
 return {enabled,key,model,limit};
}
function session(model){
 return {type:"realtime",model,audio:{input:{turn_detection:{type:"server_vad",create_response:true,interrupt_response:true}},output:{voice:"marin"}},tools:TOOLS,tool_choice:"auto",instructions:"Você é Músi, assistente operacional da ATR Studio. Converse em português brasileiro, natural, direta e sem enrolar. Permita interrupções. Use ferramentas quando pedirem ações reais; nunca diga que executou sem retorno confirmado. Só consultas agregadas, navegação e rascunhos são permitidos. Para rascunhos, tarefa: título, responsável opcional, prazo AAAA-MM-DD opcional, horas opcional; proposta: cliente, título, valor R$, validade; lead: nome, empresa, e-mail, telefone, origem; recebível: cliente, descrição, valor R$, vencimento AAAA-MM-DD, categoria; despesa: descrição, valor R$, vencimento, categoria; projeto: nome, cliente, orçamento, início e fim. Campos opcionais vazios. Nunca grave, envie, exclua, cobre ou revele dados privados. Peça confirmação na tela. Se ferramenta falhar, informe. Não solicite senhas nem tokens."};
}
function validOffer(sdp){return typeof sdp==="string"&&sdp.length>=10&&sdp.length<=65536&&/^v=0\r?\n/.test(sdp)&&/\nm=audio /.test(sdp);}
async function startCall({cfg,sdp,userId,fetcher=fetch}){
 if(!cfg.enabled||!validOffer(sdp))throw new Error("disabled_or_invalid_offer");
 const form=new FormData();form.set("sdp",sdp);form.set("session",JSON.stringify(session(cfg.model)));
 const r=await fetcher(CALLS,{method:"POST",headers:{Authorization:"Bearer "+cfg.key,"OpenAI-Safety-Identifier":createHash("sha256").update("atr-realtime:"+userId).digest("hex")},body:form,redirect:"error",signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw new Error("provider_error");
 const location=r.headers.get("location")||"",id=location.split("/").pop();
 if(!/^rtc_[A-Za-z0-9_-]{1,128}$/.test(id)&&!/^call_[A-Za-z0-9_-]{1,128}$/.test(id))throw new Error("missing_call_id");
 const answer=await r.text();
 if(!validOffer(answer)){await hangup(cfg.key,id,fetcher).catch(()=>{});throw new Error("invalid_answer");}
 return {id,answer};
}
async function hangup(key,id,fetcher=fetch){
 if(!key||! /^(?:rtc|call)_[A-Za-z0-9_-]{1,128}$/.test(id))throw new Error("invalid_call");
 const r=await fetcher(CALLS+"/"+encodeURIComponent(id)+"/hangup",{method:"POST",headers:{Authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!r.ok&&r.status!==404)throw new Error("hangup_failed");
}
module.exports={config,session,validOffer,startCall,hangup,TOPICS,MODULES};
