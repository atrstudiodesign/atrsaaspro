// HTTP input contract; actual data and credentials are never embedded in this module.
export const KINDS = Object.freeze(["baseline","goals","leads","posts","schedules","tasks","scripts","sprint","metrics","products"]);
export const STAGES = Object.freeze(["a_contatar","dm_enviada","respondeu","eu_quero","whatsapp","proposta","fechado","sem_interesse"]);
const SCHEDULE_STATUS = ["agendado","publicado","cancelar_no_app","cancelado"];
const SYNC_KINDS = new Set(["tasks","posts","metrics"]);
const TEXT = /^[-\w:.]{1,120}$/;
const D = /^\d{4}-\d{2}-\d{2}$/;
const T = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const formats = ["feed","reel","story"];
const fields = {
 baseline:["followers","following","views30","followerShare","date","instagram","notes","recentReelsMin","recentReelsMax","historicPlaysMin","historicPlaysMax","reelViewsMin","reelViewsMax","olderReelViewsMin","olderReelViewsMax","whatsapp"],
 goals:["from","to","leads","followers","combined","notes","mode"],
 leads:["name","instagram","niche","product","stage","nextAction","date","notes"],
 posts:["title","url","date","views","likes","comments","viewsMin","viewsMax","approximate","approx","niche","product","format","notes"],
 schedules:["date","time","niche","product","caption","status","format","title","notes","url"],
 tasks:["date","time","type","description","status","url","notes"],
 scripts:["niche","title","message"],
 sprint:["date","title","done","notes","niche","tasks","items"],
 metrics:["date","followers","views","comments","dmSent","dmReplied","euQuero","leads","notes"],
 products:["name","price","url","notes","trial","trialDays","conditions","description","benefits"],
};
const numberFields = new Set(["followers","following","views30","followerShare","leads","combined","views","likes","comments","viewsMin","viewsMax","dmSent","dmReplied","euQuero","recentReelsMin","recentReelsMax","historicPlaysMin","historicPlaysMax","reelViewsMin","reelViewsMax","olderReelViewsMin","olderReelViewsMax","trialDays"]);
const isObject = v=>v !== null && typeof v==="object" && !Array.isArray(v);
export class Invalid extends Error {}
const reject=message=>{throw new Invalid(message);};
export const blank=()=>Object.fromEntries(KINDS.map(k=>[k,[]]));
export const canSeed=(membership,superRegistered)=>membership?.role==="owner"||superRegistered===true;
export const authContextAllowed=(membership,superRegistered)=>membership?.role!=="client" && (membership?.is_active===true || superRegistered===true);
function date(value){
 if(typeof value!=="string"||!D.test(value)||value.slice(0,4)<"1000")return false;
 const d=new Date(value+"T00:00:00Z");
 return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===value;
}
function url(value){
 if(typeof value!=="string"||value.length>2048)return false;
 try {const u=new URL(value); return u.protocol==="https:"&&!u.username&&!u.password&&!!u.hostname;} catch{return false;}
}
function handle(value){
 if(typeof value!=="string"||value.length>150)return false;
 if(/^@?[a-zA-Z0-9_.]{1,30}$/.test(value))return true;
 if(!url(value))return false;
 const u=new URL(value);
 return ["instagram.com","www.instagram.com"].includes(u.hostname)&&/^\/[a-zA-Z0-9_.]{1,30}\/?$/.test(u.pathname);
}
function numeric(value,key){
 if(typeof value!=="number" || !Number.isFinite(value) || value<0 || value>1e12)return false;
 return key==="followerShare"?value<=100:Number.isSafeInteger(value);
}
function required(record,key,label){
 if(typeof record[key]!=="string" || !record[key].trim())reject("Informe "+label+".");
}
function permalink(value){
 if(!url(value))return null;const u=new URL(value);
 if(!["instagram.com","www.instagram.com"].includes(u.hostname))return null;
 const m=u.pathname.match(/^\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)\/?$/);
 return m?"instagram:"+m[1]:null;
}
async function digest(value){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
async function adapt(kind,input,source) {
 if(!KINDS.includes(kind)||!isObject(input))reject("Coleção ou registro inválido.");
 const record={};
 for(const field of fields[kind]){
  const value=input[field]; if(value===undefined)continue;
  if(value===null||value===""){record[field]=value;continue;}
  if(numberFields.has(field)){
   if(!numeric(value,field))reject("Número inválido em "+field+".");
  } else if(["date","from","to"].includes(field)){
   if(!date(value))reject("Data inválida em "+field+".");
  } else if(field==="time"){
   if(typeof value!=="string"||!T.test(value))reject("Horário inválido.");
  } else if(field==="url"){
   if(!url(value))reject("Use um link HTTPS válido.");
  } else if(field==="instagram"){
   if(!handle(value))reject("Perfil do Instagram inválido.");
  } else if(field==="done"||field==="approximate"||field==="approx"){
   if(typeof value!=="boolean")reject("Opção inválida em "+field+".");
  } else if(field==="price"){
   if(!((typeof value==="string"&&value.length<=300)||(typeof value==="number"&&Number.isFinite(value)&&value>=0)))reject("Preço inválido.");
  } else if(field==="benefits"&&Array.isArray(value)){
   if(value.length>20||value.some(item=>typeof item!=="string"||item.length>300))reject("Benefícios inválidos.");
  } else if((field==="tasks"||field==="items")&&kind==="sprint"){
   if(!Array.isArray(value)||value.length>40||value.some(item=>typeof item!=="string"||item.length>300))reject("Lista do sprint inválida.");
  } else if(typeof value!=="string"||value.length>4000){
   reject("Texto inválido em "+field+".");
  }
  record[field]=typeof value==="string"?value.trim():value;
 }
 if(kind==="leads"){required(record,"name","o nome do lead");if(!STAGES.includes(record.stage))reject("Etapa do lead inválida.");}
 if(kind==="posts"){required(record,"title","o título do post");if(record.viewsMin!=null&&record.viewsMin!==""&&record.viewsMax!=null&&record.viewsMax!==""&&record.viewsMin>record.viewsMax)reject("Intervalo de Views inválido.");}
 if(kind==="schedules"){
  required(record,"date","a data do agendamento");required(record,"time","o horário do agendamento");
  if(!SCHEDULE_STATUS.includes(record.status)||!formats.includes(record.format))reject("Status ou formato do agendamento inválido.");
 }
 if(kind==="tasks"){required(record,"date","a data da tarefa");required(record,"description","a descrição da tarefa");}
 if(kind==="scripts"){required(record,"niche","o nicho");required(record,"message","a mensagem");}
 if(kind==="sprint"){required(record,"date","a data do sprint");required(record,"title","a atividade");}
 if(kind==="baseline"||kind==="metrics"){required(record,"date","a data de medição");}
 if(kind==="goals"){
  required(record,"from","o início da meta");required(record,"to","o fim da meta");
  if(record.from>record.to)reject("Período da meta inválido.");
 }
 if(kind==="products")required(record,"name","o nome do produto");
 let id=input.id, natural=null;
 if(kind==="metrics")id="metric-"+record.date;
 if(kind==="posts")natural=permalink(record.url);
 if(source&&kind!=="metrics"){
  const ext=input.externalId;
  if(!natural&&(typeof ext!=="string"||!ext.trim()||ext.length>250))reject("Informe externalId estável para o registro importado.");
  id="ext-"+(await digest(natural||source+":"+ext.trim())).slice(0,48);
 }
 if(typeof id!=="string"||!TEXT.test(id))reject("Identificador inválido.");
 // The caller cannot control tenant, author, deletion markers, revision or provenance.
 if(JSON.stringify(record).length>6500)reject("O registro excedeu o tamanho permitido.");
 return {kind,id,natural,record};
}
async function batch(data,source) {
 if(!isObject(data))return reject("Envie registros agrupados por coleção.");
 const result=[], seen=new Set();
 for(const [kind,records] of Object.entries(data)){
  if(!KINDS.includes(kind)||(source&&!SYNC_KINDS.has(kind))||!Array.isArray(records))reject("Coleção inválida para esta atualização.");
  for(const input of records){
   if(result.length>=150)reject("O lote aceita no máximo 150 registros.");
   const row=await adapt(kind,input,source), key=row.kind+":"+row.id;
   if(seen.has(key))reject("O lote contém registros repetidos.");
   seen.add(key);result.push(row);
  }
 }
 if(!result.length)reject("O lote não contém registros.");
 return result;
}
export async function validate(body) {
 if(!isObject(body))reject("Corpo da requisição inválido.");
 const {action,kind}=body;
 if(action==="upsert")return {action,rows:[await adapt(kind,body.record,null)],tag:null};
 if(action==="delete"){
  if(!KINDS.includes(kind)||typeof body.id!=="string"||!TEXT.test(body.id))reject("Registro inválido.");
  return {action,rows:[{kind,id:body.id}],tag:null};
 }
 if(action==="seed"){
  if(typeof body.version!=="string"||!TEXT.test(body.version))reject("Versão da importação inválida.");
  return {action,rows:await batch(body.records,null),tag:body.version};
 }
 if(action==="sync"){
  if(typeof body.source!=="string"||!/^[a-z][a-z0-9_-]{0,31}$/.test(body.source))reject("Identifique a fonte da atualização.");
  return {action,rows:await batch(body.records,body.source),tag:body.source};
 }
 return reject("Operação desconhecida.");
}
