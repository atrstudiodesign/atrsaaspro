const DEMO_MODULES = new Set(["/app","/app/crm","/app/projetos","/app/tarefas","/app/planos","/app/configuracoes"]);
export function workspacePermissionAllows(user,to,permission,permissions=user?.effective_permissions||{}){
 if(!user||user.role==="client")return false;
 if(user.is_super_admin===true)return true;
 if(user.demo_active&&!DEMO_MODULES.has(to))return false;
 return !permission||permissions[permission]===true;
}
export function workspaceSections({user,agencyShell,ownAcquisition,hunterAllowed,engajarAllowed},icons){
 if(!user||user.role==="client"||(!user.is_super_admin&&user.subscription_required&&!user.subscription_active&&!user.demo_active))return [];
 const item=(id,label,to,icon)=>({id,label,to,icon:icons[icon]});
 const result=[];
 if(agencyShell&&ownAcquisition&&!user.demo_active)result.push({label:"Acompanhamento",items:[item("central-aquisicao","Central de aquisição","/app#central-aquisicao","BarChart3")]});
 if(user.is_super_admin===true)result.push({label:"Plataforma",items:[
  item("super-admin","Super Admin","/app/super-admin","ShieldCheck"),
  item("command-center","Command Center","/app/super-admin#command-center","ShieldCheck"),
  ...(hunterAllowed?[item("cacador-leads","Caçador de leads","/app/cacador-leads","Search")]:[]),
  ...(engajarAllowed?[item("engajar","Engajar","/app/engajar","Mail")]:[]),
  item("social-studio","Social Studio","/app/social-studio","Megaphone"),
  item("auditor-site","Auditor IA","/app/auditor-site","ShieldCheck"),
 ]});
 return result;
}
const SEARCH_SOURCES=[
 {to:"/app/clientes",endpoint:"/clients",type:"Cliente"},
 {to:"/app/projetos",endpoint:"/projects",type:"Projeto"},
 {to:"/app/tarefas",endpoint:"/tasks",type:"Tarefa"},
 {to:"/app/propostas",endpoint:"/commercial/proposals",type:"Proposta"},
 {to:"/app/financeiro",endpoint:"/finance",type:"Financeiro"},
];
// No request is sent for a module already excluded by workspace permissions.
export function allowedSearchSources(groups){
 const visible=new Set((groups||[]).flatMap(g=>g.items.map(i=>i.to)));
 return SEARCH_SOURCES.filter(source=>visible.has(source.to));
}
