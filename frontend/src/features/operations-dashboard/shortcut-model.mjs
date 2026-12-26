const google=["/app/conta-google","/app/contas-ads","/app/seo","/app/campanhas","/app/trafego-pago"];
const maintenance=["/app/tarefas","/app/projetos","/app/capacidade","/app/producao"];
export const shortcuts=[
  {id:"dashboard",label:"Visão geral",to:"/app"},
  {id:"clients",label:"Clientes",to:"/app/clientes",permission:"clients.read"},
  {id:"google",label:"Google Hub",to:google[0],paths:google,permission:"crm.read"},
  {id:"maintenance",label:"Manutenções",to:maintenance[0],paths:maintenance,permission:"tasks.read"},
  {id:"auditor",label:"Auditor IA",to:"/app/auditor-site",superAdmin:true},
  {id:"reports",label:"Relatórios",to:"/app/relatorios-servicos",permission:"reports.read"},
  {id:"team",label:"Equipe",to:"/app/equipe"},
  {id:"settings",label:"Configurações",to:"/app/configuracoes"},
];
export function operationsShortcuts(user,pathname,operationsHome) {
  if(!user||user.role==="client"||(!user.is_super_admin&&user.subscription_required&&!user.subscription_active))return [];
  return shortcuts.filter(item=>!user.demo_active||user.is_super_admin||["dashboard","maintenance","settings"].includes(item.id)).filter(item=>item.superAdmin?user.is_super_admin===true:
    !item.permission||user.is_super_admin===true||user.effective_permissions?.[item.permission]===true)
  .map(item=>({...item,current:item.id==="dashboard"?(operationsHome?"page":undefined):
    item.to===pathname?"page":item.paths?.includes(pathname)?"location":undefined}));
}
