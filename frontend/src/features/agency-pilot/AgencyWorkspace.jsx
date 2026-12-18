import {useState} from "react";
import {BookOpen,ChartNoAxesCombined,ClipboardCheck,LayoutGrid,LineChart} from "lucide-react";
import "./agency-workspace.css";
import {AgencyPilot} from "@/features/agency-pilot/AgencyPilot";
import {AgencyDiagnostic} from "@/features/agency-diagnostic/AgencyDiagnostic";
import AgencyAcademy from "@/features/agency-academy/AgencyAcademy";
import {courseForPillar} from "@/features/agency-academy/model.mjs";
import {AgencyFinance,agencyFinanceEnabled} from "@/features/agency-finance/AgencyFinance";

const sections=[["pipeline","Pipeline e Precificação",LineChart],["simuladores","Simuladores",ChartNoAxesCombined],["diagnostico","Diagnóstico",ClipboardCheck],["academia","Academia e Criativos",BookOpen]];
export function AgencyWorkspace({user,...pipelineProps}){
 const [section,setSection]=useState("pipeline");
 const financeAllowed=agencyFinanceEnabled(user);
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
 return <div className="agency-workspace" onClickCapture={openAcademyLink} data-testid="agency-workspace">
  <header className="agency-hero"><div><p className="agency-kicker"><LayoutGrid size={14} aria-hidden="true"/> Comercial ATR</p><h2>Gestão da Agência</h2><p>Preveja vendas, calcule preços e revise propostas no mesmo painel.</p></div><span className="agency-tag">Piloto interno</span></header>
  <nav aria-label="Gestão da Agência" className="agency-tabs">
   {sections.filter(([key])=>key!=="simuladores"||financeAllowed).map(([key,label,Icon])=><button type="button" key={key} aria-pressed={section===key} aria-controls={`agency-${key}`} onClick={()=>setSection(key)}><Icon size={16} aria-hidden="true"/>{label}</button>)}
  </nav>
  <div id="agency-pipeline" hidden={section!=="pipeline"}><AgencyPilot tenantId={user.tenant_id} {...pipelineProps}/></div>
  <div id="agency-simuladores" hidden={section!=="simuladores"}>{financeAllowed&&<AgencyFinance user={user}/>}</div>
  <div id="agency-diagnostico" hidden={section!=="diagnostico"}><AgencyDiagnostic scopeKey={scopeKey} academyLink={pillar=>{const id=courseForPillar(pillar);return id?<a className="ml-2 underline" href={"#academia-"+id}>Material da Academia</a>:null;}}/></div>
  <div id="agency-academia" hidden={section!=="academia"}><AgencyAcademy/></div>
 </div>;
}
