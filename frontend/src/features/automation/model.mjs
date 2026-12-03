export const runLabels={success:"Sucesso",failed:"Falha",running:"Em execução",skipped:"Ignorada"};
const fold=value=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export function summarizeAutomation(rules,runs){
 const groups={success:0,failed:0,running:0,skipped:0,other:0};
 for(const run of runs)groups[Object.hasOwn(groups,run.status)?run.status:"other"]++;
 return {active:rules.filter(rule=>rule.enabled===true).length,automatic:rules.filter(rule=>rule.enabled===true&&["automatic","both"].includes(rule.mode)).length,groups};
}
export function filterAutomationRules(rules,{search="",mode="",state="",module=""}={}){
 const term=fold(search);
 return rules.filter(rule=>(!term||fold([rule.name,rule.module,rule.trigger_event].join(" ")).includes(term))
   &&(!mode||mode===rule.mode)&&(!module||module===rule.module)&&(!state||(state==="active")===(rule.enabled===true)));
}
export const canRunManually=rule=>rule?.enabled===true&&["manual","both"].includes(rule.mode);
export function dispatchStatus(payload,ruleId){
 const list=Array.isArray(payload?.results)?payload.results:[];
 const result=list.find(row=>row?.rule_id===ruleId);
 if(!result)return {status:"unconfirmed"};
 const status=["skipped","failed","success"].includes(result.status)?result.status:"unconfirmed";
 return {status,error:typeof result.error==="string"?result.error:""};
}
