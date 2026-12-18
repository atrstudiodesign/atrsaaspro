import {useState} from "react";
import {AgencyOperationalAudit} from "@/features/agency-pilot/AgencyOperationalAudit";
import {AgencyPilot} from "@/features/agency-pilot/AgencyPilot";
import {AgencyDiagnostic} from "@/features/agency-diagnostic/AgencyDiagnostic";
import AgencyAcademy from "@/features/agency-academy/AgencyAcademy";
import {courseForPillar} from "@/features/agency-academy/model.mjs";
import {AgencyFinance,agencyFinanceEnabled} from "@/features/agency-finance/AgencyFinance";

const sections=[["pipeline","Pipeline e Precificação"],["simuladores","Simuladores"],["diagnostico","Diagnóstico"],["academia","Academia e Criativos"],["auditoria","Auditoria"]];
export function AgencyWorkspace({user,premium=false,leadsCount,proposalsCount,contractsCount,linkedCount,...pipelineProps}){
 const [section,setSection]=useState("pipeline");
 const financeAllowed=agencyFinanceEnabled(user,premium);
 const scopeKey=JSON.stringify([user.tenant_id,user.id]);
 const openAcademyLink=e=>{
   const anchor=e.target.closest?.("a[href^='#academia-']");
   if(!anchor)return;
   const id=anchor.hash.slice(1);
   if(!id)return;
   e.preventDefault();
   setSection("academia");
   requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:"start"}));
 };
 return <div className="space-y-3" onClickCapture={openAcademyLink}>
  <nav aria-label="Gestão da Agência" className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-3">
   {sections.filter(([key])=>key!=="simuladores"||financeAllowed).map(([key,label])=><button className={`rounded-md px-3 py-2 text-sm font-medium ${section===key?"bg-primary text-primary-foreground":"border border-border hover:bg-secondary"}`} type="button" key={key} aria-pressed={section===key} aria-controls={`agency-${key}`} onClick={()=>setSection(key)}>{label}</button>)}
  </nav>
  <div id="agency-pipeline" hidden={section!=="pipeline"}><AgencyPilot tenantId={user.tenant_id} {...pipelineProps}/></div>
  <div id="agency-simuladores" hidden={section!=="simuladores"}>{financeAllowed&&<AgencyFinance user={user} premium={premium}/>}</div>
  <div id="agency-diagnostico" hidden={section!=="diagnostico"}><AgencyDiagnostic visible={section==="diagnostico"} scopeKey={scopeKey} academyLink={pillar=>{const id=courseForPillar(pillar);return id?<a className="ml-2 underline" href={"#academia-"+id}>Material da Academia</a>:null;}}/></div>
  <div id="agency-academia" hidden={section!=="academia"}><AgencyAcademy premium={premium} visible={section==="academia"}/></div>
  <div id="agency-auditoria" hidden={section!=="auditoria"}>{section==="auditoria"&&<AgencyOperationalAudit {...pipelineProps} leadsCount={leadsCount} proposalsCount={proposalsCount} contractsCount={contractsCount} linkedCount={linkedCount} canUseAuditAi={premium&&user.effective_permissions?.["crm.write"]===true} onPipeline={()=>setSection("pipeline")}/>}</div>
 </div>;
}
