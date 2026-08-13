import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, Users, UserRound, BriefcaseBusiness, FolderKanban, CheckSquare, Wallet, Boxes, Headphones, ShoppingCart, Truck, Workflow, Settings, Menu, X, Moon, Sun, LogOut, ChevronRight, MessageCircle, CreditCard, ShieldCheck, PanelTop, Files, UserCog, FileSignature, KanbanSquare } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { AtrLogo } from "@/components/Brand";

const FALLBACK_MODULES={
 servicos:["crm","projetos","tarefas","financeiro","estoque","atendimento","compras","whatsapp","automacao"],
 marketing:["crm","projetos","tarefas","financeiro","atendimento","whatsapp","automacao"],
 agencias:["crm","projetos","tarefas","financeiro","atendimento","whatsapp","automacao"],
 consultorias:["crm","projetos","tarefas","financeiro","atendimento","whatsapp","automacao"],
 assistencia_tecnica:["crm","tarefas","financeiro","estoque","atendimento","whatsapp","automacao"],
 instalacao:["crm","projetos","tarefas","financeiro","estoque","compras","atendimento","automacao"],
 industria:["crm","projetos","tarefas","financeiro","estoque","compras","automacao"],
 engenharia:["crm","projetos","tarefas","financeiro","estoque","compras","automacao"],
 comercio:["crm","financeiro","estoque","atendimento","compras","whatsapp","automacao"],
 distribuicao:["crm","financeiro","estoque","compras","whatsapp","automacao"],
 locacao:["crm","financeiro","estoque","atendimento","locacao","whatsapp","automacao"],
 financeiro:["crm","projetos","tarefas","financeiro","atendimento","whatsapp","automacao"],
};
const BASE_IDS=new Set(["dashboard","clientes","servicos","portal","planos","configuracoes","documentos","equipe"]);
const NAV_PERMISSIONS={crm:"crm.read",propostas:"crm.read",clientes:"clients.read",servicos:"services.read",projetos:"projects.read",producao:"tasks.read",tarefas:"tasks.read",financeiro:"finance.read",estoque:"inventory.read",atendimento:"support.read",compras:"purchases.read",locacao:"rentals.read",whatsapp:"whatsapp.read",automacao:"automation.read",planos:"billing.read"};
const GROUPS=[
 {label:"Visão geral",items:[{to:"/app",label:"Dashboard",icon:LayoutDashboard,end:true,id:"dashboard"}]},
 {label:"Comercial",items:[{to:"/app/crm",label:"CRM",icon:Users,id:"crm"},{to:"/app/propostas",label:"Propostas",icon:FileSignature,id:"propostas"},{to:"/app/clientes",label:"Clientes",icon:UserRound,id:"clientes"},{to:"/app/servicos",label:"Serviços",icon:BriefcaseBusiness,id:"servicos"}]},
 {label:"Operação",items:[{to:"/app/projetos",label:"Projetos",icon:FolderKanban,id:"projetos"},{to:"/app/producao",label:"Produção",icon:KanbanSquare,id:"producao"},{to:"/app/tarefas",label:"Tarefas",icon:CheckSquare,id:"tarefas"},{to:"/app/estoque",label:"Estoque",icon:Boxes,id:"estoque"},{to:"/app/compras",label:"Compras",icon:ShoppingCart,id:"compras"},{to:"/app/locacao",label:"Locação",icon:Truck,id:"locacao"}]},
 {label:"Relacionamento",items:[{to:"/app/atendimento",label:"Help Desk",icon:Headphones,id:"atendimento"},{to:"/app/whatsapp",label:"WhatsApp",icon:MessageCircle,id:"whatsapp"},{to:"/app/portal-cliente",label:"Área do cliente",icon:PanelTop,id:"portal"}]},
 {label:"Gestão",items:[{to:"/app/financeiro",label:"Financeiro",icon:Wallet,id:"financeiro"},{to:"/app/documentos",label:"Documentos & Execução",icon:Files,id:"documentos"},{to:"/app/automacao",label:"Automação",icon:Workflow,id:"automacao"},{to:"/app/equipe",label:"Equipe e acessos",icon:UserCog,id:"equipe"},{to:"/app/planos",label:"Planos e cobrança",icon:CreditCard,id:"planos"},{to:"/app/configuracoes",label:"Configurações",icon:Settings,id:"configuracoes"}]},
];
const labels=Object.fromEntries(GROUPS.flatMap(g=>g.items.map(i=>[i.to,i.label])));labels["/app/super-admin"]="Super Admin";
const hexToHsl=(hex)=>{const m=/^#([0-9a-f]{6})$/i.exec(String(hex||""));if(!m)return "144 100% 39%";const n=parseInt(m[1],16),r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255,max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;let h=0,s=0,l=(max+min)/2;if(d){s=d/(1-Math.abs(2*l-1));if(max===r)h=60*(((g-b)/d)%6);else if(max===g)h=60*((b-r)/d+2);else h=60*((r-g)/d+4);if(h<0)h+=360;}return `${Math.round(h)} ${Math.round(s*100)}% ${Math.round(l*100)}%`;};

export default function AppLayout(){
 const [open,setOpen]=useState(false),[switchingTenant,setSwitchingTenant]=useState(false);
 const {user,logout,switchTenant}=useAuth();const {theme,toggle}=useTheme();const navigate=useNavigate();const location=useLocation();
 const isClient=user?.role==="client",subscriptionLocked=!user?.is_super_admin&&Boolean(user?.subscription_required)&&!user?.subscription_active;
 const niche=user?.tenant?.niche_code||"servicos";
 const brand=user?.tenant?.brand||{};
 useEffect(()=>setOpen(false),[location.pathname]);
 useEffect(()=>{if(isClient&&location.pathname!=="/app/portal-cliente")navigate("/app/portal-cliente",{replace:true});},[isClient,location.pathname,navigate]);
 useEffect(()=>{const root=document.documentElement,accent=/^#[0-9a-f]{6}$/i.test(brand.accent_color||"")?brand.accent_color:"#00C853",hsl=hexToHsl(accent);root.style.setProperty("--primary",hsl);root.style.setProperty("--ring",hsl);return()=>{root.style.setProperty("--primary","144 100% 39%");root.style.setProperty("--ring","144 100% 39%");};},[brand.accent_color]);
 const allowed=useMemo(()=>new Set(Array.isArray(user?.effective_modules)&&user.effective_modules.length?user.effective_modules:(FALLBACK_MODULES[niche]||FALLBACK_MODULES.servicos)),[user?.effective_modules,niche]);
 const effectivePermissions=useMemo(()=>user?.effective_permissions||{},[user?.effective_permissions]);
 const groups=useMemo(()=>{
  if(isClient)return[{label:"Portal",items:[{to:"/app/portal-cliente",label:"Área do cliente",icon:PanelTop,id:"portal"}]}];
  if(subscriptionLocked)return[{label:"Ativação",items:[{to:"/app/planos",label:"Planos e cobrança",icon:CreditCard,id:"planos"},{to:"/app/configuracoes",label:"Configurações",icon:Settings,id:"configuracoes"}]}];
  return GROUPS.map(group=>({...group,items:group.items.filter(item=>{
   const nicheAllows=BASE_IDS.has(item.id)||(item.id==="propostas"&&allowed.has("crm"))||(item.id==="producao"&&niche==="industria")||allowed.has(item.id);
   const permission=NAV_PERMISSIONS[item.id],permissionAllows=!permission||user?.is_super_admin||effectivePermissions[permission]===true;
   return nicheAllows&&permissionAllows;
  })})).filter(group=>group.items.length);
 },[allowed,effectivePermissions,isClient,niche,subscriptionLocked,user?.is_super_admin]);
 const mobileItems=useMemo(()=>{const flat=groups.flatMap(g=>g.items);if(isClient||subscriptionLocked)return flat.slice(0,5);return["dashboard","crm","projetos","producao","atendimento","whatsapp"].map(id=>flat.find(i=>i.id===id)).filter(Boolean).slice(0,5);},[groups,isClient,subscriptionLocked]);
 const switchableMemberships=useMemo(()=>(user?.memberships||[]).filter(m=>m?.is_active!==false&&m?.role!=="client"&&m?.tenants?.id),[user?.memberships]);
 const currentLabel=labels[location.pathname]||"ATR SAAS",initials=(user?.name||user?.email||"U").split(" ").filter(Boolean).slice(0,2).map(p=>p[0]?.toUpperCase()).join("");
 const handleLogout=async()=>{await logout();navigate("/login");};
 const handleTenantChange=async(e)=>{const tenantId=e.target.value;if(!tenantId||tenantId===user?.tenant_id||switchingTenant)return;setSwitchingTenant(true);try{await switchTenant(tenantId);window.location.assign("/app");}catch(_){setSwitchingTenant(false);}};
 const tenantLogo=brand.logo_url? <div className="flex min-w-0 items-center gap-3"><div className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white p-1"><img src={brand.logo_url} alt={user?.tenant_name||"Logo da empresa"} className="max-h-full max-w-full object-contain"/></div><div className="min-w-0"><p className="truncate text-sm font-bold text-white">{user?.tenant_name}</p><p className="truncate text-[9px] uppercase tracking-[.13em] text-primary">ATR SAAS</p></div></div>:<AtrLogo subtitle={isClient?"Área do cliente":user?.tenant_name}/>;
 return <div className="min-h-screen overflow-x-hidden bg-[#020403] text-foreground">
  <aside data-testid="app-sidebar" className={`fixed inset-y-0 left-0 z-50 flex w-[min(86vw,248px)] flex-col border-r border-[#1d2420] bg-[#030504] transition-transform duration-200 lg:w-[248px] lg:translate-x-0 ${open?"translate-x-0":"-translate-x-full"}`}>
   <div className="flex min-h-[76px] items-center border-b border-[#1d2420] px-4 sm:min-h-[92px] sm:px-5">{tenantLogo}<button aria-label="Fechar menu" className="ml-auto flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary lg:hidden" onClick={()=>setOpen(false)}><X size={18}/></button></div>
   {subscriptionLocked&&<div className="mx-3 mt-3 rounded-lg border border-primary/25 bg-primary/5 p-3"><p className="text-xs font-semibold text-primary">Ativação pendente</p><p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">Escolha e pague a mensalidade para liberar as ferramentas do seu nicho.</p></div>}
   <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-4">{groups.map((group,gi)=><div key={group.label} className={gi?"mt-5":""}><p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[.18em] text-[#68726d]">{group.label}</p><div className="space-y-1">{group.items.map(({to,label,icon:Icon,end,id})=><NavLink key={to} to={to} end={end} data-testid={`nav-${id}`} className={({isActive})=>`group flex h-10 items-center gap-3 rounded-md px-3 text-[13px] ${isActive?"bg-primary/15 font-semibold text-primary ring-1 ring-inset ring-primary/15":"text-[#A7B0AB] hover:bg-white/[0.035] hover:text-white"}`}>{({isActive})=><><Icon size={16}/><span className="min-w-0 flex-1 truncate">{label}</span>{isActive&&<ChevronRight size={13}/>}</>}</NavLink>)}</div></div>)}{user?.is_super_admin&&!isClient&&<div className="mt-5"><p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[.18em] text-primary">Plataforma</p><NavLink to="/app/super-admin" className={({isActive})=>`flex h-10 items-center gap-3 rounded-md px-3 text-[13px] font-semibold ${isActive?"bg-primary text-primary-foreground":"border border-primary/25 bg-primary/5 text-primary hover:bg-primary/10"}`}><ShieldCheck size={16}/><span className="flex-1">Super Admin</span></NavLink></div>}</nav>
   <div className="border-t border-[#1d2420] p-3"><div className="flex items-center gap-3 rounded-lg border border-[#1d2420] bg-[#080b09] p-2.5"><div className="flex h-9 w-9 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-xs font-bold text-primary">{initials}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-white">{user?.name||"Usuário"}</p><p className="truncate text-[10px] text-[#7f8a84]">{user?.is_super_admin?"Super Admin":isClient?"Cliente":user?.email}</p></div><button onClick={handleLogout} className="flex h-8 w-8 items-center justify-center rounded-md text-[#7f8a84] hover:bg-destructive/10 hover:text-destructive"><LogOut size={15}/></button></div></div>
  </aside>
  {open&&<button aria-label="Fechar menu" className="fixed inset-0 z-40 bg-black/70 lg:hidden" onClick={()=>setOpen(false)}/>} 
  <div className="min-h-screen min-w-0 lg:pl-[248px]"><header className="sticky top-0 z-30 flex h-[64px] min-w-0 items-center border-b border-[#1d2420] bg-[#030504]/95 px-3 backdrop-blur sm:h-[72px] sm:px-4 md:px-6 lg:px-8"><button aria-label="Abrir menu" className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#263029] bg-[#080b09] lg:hidden" onClick={()=>setOpen(true)}><Menu size={19}/></button><div className="min-w-0 flex-1"><p className="truncate text-[9px] font-medium uppercase tracking-[.12em] text-[#6f7a74] sm:text-[10px]">{isClient?"Portal privado":niche.replaceAll("_"," ")}</p><p className="truncate text-sm font-semibold text-white">{currentLabel}</p></div><div className="ml-2 flex shrink-0 items-center gap-2">{!isClient&&switchableMemberships.length>1?<select value={user?.tenant_id||""} onChange={handleTenantChange} disabled={switchingTenant} className="hidden h-9 max-w-[240px] rounded-md border border-[#263029] bg-[#080b09] px-3 text-[11px] font-medium text-[#A7B0AB] md:block">{switchableMemberships.map(m=><option key={m.tenant_id} value={m.tenant_id}>{m.tenants?.name||"Empresa"}</option>)}</select>:<span className="hidden max-w-[220px] truncate rounded-md border border-[#263029] bg-[#080b09] px-3 py-1.5 text-[11px] font-medium text-[#A7B0AB] md:inline-flex">{user?.tenant_name||"Minha empresa"}</span>}<button onClick={toggle} className="flex h-9 w-9 items-center justify-center rounded-md border border-[#263029] bg-[#080b09] text-[#A7B0AB] hover:border-primary/35 hover:text-primary">{theme==="dark"?<Sun size={16}/>:<Moon size={16}/>}</button></div></header><main className="app-main min-w-0 w-full px-3 pb-24 pt-4 sm:px-4 sm:pt-5 md:px-6 md:pb-7 md:pt-6 lg:px-8"><div className="app-page w-full min-w-0"><Outlet/></div></main></div>
  <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#1d2420] bg-[#030504]/98 px-1 pt-1.5 backdrop-blur lg:hidden" style={{paddingBottom:"max(6px, env(safe-area-inset-bottom))"}}>{<div className="mx-auto grid max-w-lg grid-flow-col auto-cols-fr">{mobileItems.map(({to,label,icon:Icon,end,id})=><NavLink key={to} to={to} end={end} className={({isActive})=>`flex min-w-0 flex-col items-center gap-1 rounded-md px-1 py-2 text-[9px] font-semibold ${isActive?"text-primary":"text-[#7f8a84]"}`}>{({isActive})=><><span className={`flex h-7 w-8 items-center justify-center rounded-md ${isActive?"bg-primary/15 ring-1 ring-inset ring-primary/20":""}`}><Icon size={17}/></span><span className="max-w-full truncate">{label}</span></>}</NavLink>)}</div>}</nav>
 </div>;
}
