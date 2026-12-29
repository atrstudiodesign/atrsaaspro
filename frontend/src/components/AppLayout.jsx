import {engajarAccess} from "@/features/engajar/access.mjs";
import MrAtrCall from "@/pages/MrAtrCall";
import AtrAiWindow from "@/components/AtrAiWindow";
import {ActionDialog} from "@/features/google-actions/ActionDialog";
import {Mail} from "lucide-react";
import { shopAdminAccess } from "@/features/shop-admin/model.mjs";
import { useEffect, useMemo, useRef, useState } from "react";
import "./auma-system-skin.css";
import "./archive-nav.css";
import "@/features/operations-dashboard/operations.css";
import "./operations-module-skin.css";
import "./workspace-analytics.css";
import "./operator-accessibility.css";
import "@/features/premium-workspace/workspace-premium.css";
import "@/features/premium-workspace/module-surfaces.css";
import {moduleVisualFamily} from "@/features/premium-workspace/module-visual-family.mjs";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen, LayoutDashboard, Users, UserRound, BriefcaseBusiness, FolderKanban, CheckSquare, Wallet, Boxes, Headphones, ShoppingCart, Truck, Workflow, Settings, Menu, X, Moon, Sun, LogOut, ChevronRight, MessageCircle, CreditCard, ShieldCheck, PanelTop, Files, UserCog, FileSignature, KanbanSquare, BarChart3, CalendarDays, ReceiptText, ScrollText, Clock3, Gauge, HeartPulse, Bot, Megaphone, Search, PlugZap, Webhook, Chrome, LockKeyhole } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { AtrLogo } from "@/components/Brand";
import { nicheLabel, nicheModules, nicheProfile } from "@/lib/nicheProfiles";
import GlobalCommand from "@/components/GlobalCommand";
import OperationsShortcuts from "@/features/operations-dashboard/OperationsShortcuts";
import NotificationCenter from "@/components/NotificationCenter";
import { DashboardTaskbar } from "@/features/dashboard-workspace/DashboardWorkspace";
import useLeadHunterAccess from "@/hooks/useLeadHunterAccess";
import { workspacePermissionAllows, workspaceSections } from "@/lib/workspace-navigation.mjs";
import { ownAcquisitionContext } from "@/features/operations-dashboard/model";


const BASE_IDS=new Set(["atr-shop","campanhas","contas-ads","seo","trafego-pago","integracoes","conta-google","webhooks","seguranca","dashboard","inteligencia","assistente-ia","agenda","clientes","servicos","portal","planos","configuracoes","documentos","relatorios","equipe","cobranca","contratos","followup","capacidade","saude"]);
const NAV_PERMISSIONS={followup:"crm.read",capacidade:"tasks.read",cobranca:"finance.read","atr-shop":"services.read",campanhas:"crm.read","contas-ads":"crm.read",seo:"crm.read","trafego-pago":"crm.read",crm:"crm.read","gestao-agencia":"crm.read",propostas:"crm.read",clientes:"clients.read",servicos:"services.read",projetos:"projects.read",producao:"tasks.read",tarefas:"tasks.read",financeiro:"finance.read",estoque:"inventory.read",atendimento:"support.read",compras:"purchases.read",locacao:"rentals.read",whatsapp:"whatsapp.read",automacao:"automation.read",planos:"billing.read",relatorios:"reports.read"};
const GROUPS=[
 {label:"Visão geral",items:[{to:"/app",label:"Dashboard",icon:LayoutDashboard,end:true,id:"dashboard"},{to:"/app/assistente-ia",label:"Assistente IA",icon:Bot,id:"assistente-ia"},{to:"/app/inteligencia",label:"Inteligência",icon:BarChart3,id:"inteligencia"},{to:"/app/agenda",label:"Agenda",icon:CalendarDays,id:"agenda"}]},
 {label:"Comercial",items:[{to:"/app/crm",label:"CRM",icon:Users,id:"crm"},...(process.env.REACT_APP_AGENCY_PREMIUM==="true"?[{to:"/app/gestao-agencia",label:"Gestão da Agência",icon:BarChart3,id:"gestao-agencia"}]:[]),{to:"/app/propostas",label:"Propostas",icon:FileSignature,id:"propostas"},{to:"/app/clientes",label:"Clientes",icon:UserRound,id:"clientes"},{to:"/app/servicos",label:"Serviços",icon:BriefcaseBusiness,id:"servicos"},{to:"/app/atr-shop",label:"ATR Shop Admin",icon:ShoppingCart,id:"atr-shop"},{to:"/app/seo",label:"SEO",icon:Search,id:"seo"},{to:"/app/trafego-pago",label:"Tráfego Pago",icon:BarChart3,id:"trafego-pago"},{to:"/app/contas-ads",label:"Contas Ads",icon:CreditCard,id:"contas-ads"},{to:"/app/campanhas",label:"Campanhas",icon:Megaphone,id:"campanhas"},{to:"/app/follow-up",label:"Follow-up",icon:Clock3,id:"followup"}]},
 {label:"Operação",items:[{to:"/app/projetos",label:"Projetos",icon:FolderKanban,id:"projetos"},{to:"/app/producao",label:"Produção",icon:KanbanSquare,id:"producao"},{to:"/app/tarefas",label:"Tarefas",icon:CheckSquare,id:"tarefas"},{to:"/app/capacidade",label:"Capacidade & horas",icon:Gauge,id:"capacidade"},{to:"/app/estoque",label:"Estoque",icon:Boxes,id:"estoque"},{to:"/app/compras",label:"Compras",icon:ShoppingCart,id:"compras"},{to:"/app/locacao",label:"Locação",icon:Truck,id:"locacao"}]},
 {label:"Relacionamento",items:[{to:"/app/atendimento",label:"Help Desk",icon:Headphones,id:"atendimento"},{to:"/app/whatsapp",label:"WhatsApp",icon:MessageCircle,id:"whatsapp"},{to:"/app/portal-cliente",label:"Área do cliente",icon:PanelTop,id:"portal"}]},
 {label:"Gestão",items:[{to:"/app/financeiro",label:"Financeiro",icon:Wallet,id:"financeiro"},{to:"/app/cobranca",label:"Cobrança",icon:ReceiptText,id:"cobranca"},{to:"/app/contratos",label:"Contratos & renovações",icon:ScrollText,id:"contratos"},{to:"/app/documentos",label:"Documentos & Execução",icon:Files,id:"documentos"},{to:"/app/relatorios-servicos",label:"Relatórios de serviços",icon:ScrollText,id:"relatorios"},{to:"/app/automacao",label:"Automação",icon:Workflow,id:"automacao"},{to:"/app/equipe",label:"Equipe e acessos",icon:UserCog,id:"equipe"},{to:"/app/integracoes",label:"Integrações",icon:PlugZap,id:"integracoes"},{to:"/app/conta-google",label:"Conta Google",icon:Chrome,id:"conta-google"},{to:"/app/webhooks",label:"Webhooks",icon:Webhook,id:"webhooks"},{to:"/app/seguranca-acessos",label:"Segurança de acessos",icon:LockKeyhole,id:"seguranca"},{to:"/app/planos",label:"Planos e cobrança",icon:CreditCard,id:"planos"},{to:"/app/configuracoes",label:"Configurações",icon:Settings,id:"configuracoes"},{to:"/app/saude-integracoes",label:"Saúde & integrações",icon:HeartPulse,id:"saude"}]},
];
const hexToHsl=(hex)=>{const m=/^#([0-9a-f]{6})$/i.exec(String(hex||""));if(!m)return "144 100% 39%";const n=parseInt(m[1],16),r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255,max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;let h=0,s=0,l=(max+min)/2;if(d){s=d/(1-Math.abs(2*l-1));if(max===r)h=60*(((g-b)/d)%6);else if(max===g)h=60*((b-r)/d+2);else h=60*((r-g)/d+4);if(h<0)h+=360;}return `${Math.round(h)} ${Math.round(s*100)}% ${Math.round(l*100)}%`;};

const operationsMenus=[
 ["dashboard","Dashboard"], ["clientes","Clientes"],
 ["comercial","Comercial",["crm","gestao-agencia","propostas","servicos","followup","contratos"]],
 ["operacao","Projetos e tarefas",["projetos","tarefas","capacidade","agenda","producao"]],
 ["financeiro-grupo","Financeiro",["financeiro","cobranca","planos"]],
 ["marketing","Marketing",["conta-google","contas-ads","seo","campanhas","trafego-pago"]],
 ["relacionamento","Atendimento",["atendimento","whatsapp","portal"]],
 ["entregas","Relatórios e documentos",["relatorios","documentos"]],
 ["ferramentas","Ferramentas",["atr-shop","assistente-ia","inteligencia","estoque","compras","locacao"]],
 ["administracao","Administração",["equipe","integracoes","saude","automacao","webhooks","seguranca","configuracoes"]],
];
function OperationsNav({groups,pathname,privateAssistant=false}){
 const available=new Map(groups.flatMap(g=>g.items).map(item=>[item.id,item]));
 const shown=new Set(privateAssistant?["assistente-ia"]:[]);
 const entry=(id,title)=>{
  const item=available.get(id); if(!item||shown.has(id)) return null; shown.add(id);
  const Icon=item.icon;
  return <NavLink key={id} to={item.to} end={item.end} data-testid={`nav-${id}`}><Icon size={17}/><span>{title||item.label}</span></NavLink>;
 };
 const main=operationsMenus.map(([id,label,children])=>children?(
  children.some(k=>available.has(k))?<details key={id} open={children.some(k=>available.get(k)?.to===pathname)||undefined} data-child-active={children.some(k=>available.get(k)?.to===pathname)||undefined}><summary>{<LayoutDashboard size={17}/>}<span>{label}</span><ChevronRight size={13}/></summary><div>{children.map(k=>entry(k,({"conta-google":"Conta Google","contas-ads":"Google Ads",seo:"SEO",tarefas:"Fila de tarefas"})[k]))}</div></details>:null
 ):entry(id,label));
 const rest=[...available.keys()].filter(k=>!shown.has(k));
 return <><div className="atr-ops-sidebar-links">{main}{rest.length>0&&<details open={rest.some(k=>available.get(k)?.to===pathname)||undefined} data-child-active={rest.some(k=>available.get(k)?.to===pathname)||undefined}><summary><LayoutDashboard size={17}/><span>Mais módulos</span><ChevronRight size={13}/></summary><div>{rest.map(k=>entry(k))}</div></details>}</div></>;
}

export default function AppLayout(){
 const hunterAccess=useLeadHunterAccess();

 const [open,setOpen]=useState(false),[switchingTenant,setSwitchingTenant]=useState(false),[tenantError,setTenantError]=useState("");
 const [expanded,setExpanded]=useState(true);
 const {user,logout,switchTenant}=useAuth();const {theme,toggle,setTheme}=useTheme();const navigate=useNavigate();const location=useLocation();
 // The approved reference design is a light-first workspace. Keep the theme toggle available afterward.
 useEffect(()=>{if(localStorage.getItem('atr-workspace-reference-theme')!=='1'){localStorage.setItem('atr-workspace-reference-theme','1');setTheme('light');}},[setTheme]);
 const privateAssistant=engajarAccess(user);
 const [callWelcome,setCallWelcome]=useState(false);
 const isClient=user?.role==="client",subscriptionLocked=!user?.is_super_admin&&Boolean(user?.subscription_required)&&!user?.subscription_active&&!user?.demo_active;
 const niche=user?.tenant?.niche_code||"servicos",profile=nicheProfile(niche),brand=user?.tenant?.brand||{};
 const operationsShell=isClient||!subscriptionLocked;
 const agencyShell=operationsShell&&!isClient&&["marketing","agencias"].includes(niche);
 const operationsHome=agencyShell&&location.pathname==="/app"&&new URLSearchParams(location.search).get("painel")!=="gestao";
 const operationsModule=operationsShell&&!operationsHome?(location.pathname.split("/").filter(Boolean)[1]||"gestao"):undefined;
 const mainRef=useRef(null),menuTrigger=useRef(null),menuClose=useRef(null);
 const previousPage=useRef(location.pathname+location.search+location.hash);
 const dismissMenu=()=>{setOpen(false);menuTrigger.current?.focus();};
 useEffect(()=>{
  const page=location.pathname+location.search+location.hash;
  if(previousPage.current!==page){previousPage.current=page;setOpen(false);mainRef.current?.focus({preventScroll:true});}
  const target=location.hash==="#central-aquisicao"&&location.pathname==="/app"?"central-aquisicao":location.hash==="#command-center"&&location.pathname==="/app/super-admin"?"command-center":null;
  if(!target)return undefined;
  let observer,timeout;
  const jump=()=>{
   const node=document.getElementById(target);
   if(!node)return false;
   node.focus({preventScroll:true});node.scrollIntoView({block:"start"});observer?.disconnect();clearTimeout(timeout);return true;
  };
  if(!jump()&&mainRef.current){
   observer=new MutationObserver(jump);observer.observe(mainRef.current,{childList:true,subtree:true});timeout=setTimeout(()=>observer.disconnect(),8000);
  }
  return()=>{observer?.disconnect();clearTimeout(timeout);};
 },[location.pathname,location.search,location.hash]);
 useEffect(()=>{
  if(!open)return undefined;
  menuClose.current?.focus();
  const escape=event=>{
   if(event.key==="Escape"&&!event.defaultPrevented&&!document.querySelector("dialog[open]")&&window.matchMedia("(max-width: 1023px)").matches){
    event.preventDefault();
    setOpen(false);
    menuTrigger.current?.focus();
   }
  };
  window.addEventListener("keydown",escape);
  return ()=>window.removeEventListener("keydown",escape);
 },[open]);

 useEffect(()=>{const root=document.documentElement,accent=/^#[0-9a-f]{6}$/i.test(brand.accent_color||"")?brand.accent_color:"#00C853",hsl=hexToHsl(accent);root.style.setProperty("--primary",hsl);root.style.setProperty("--ring",hsl);return()=>{root.style.setProperty("--primary","144 100% 39%");root.style.setProperty("--ring","144 100% 39%");};},[brand.accent_color]);
 const allowed=useMemo(()=>new Set(Array.isArray(user?.effective_modules)&&user.effective_modules.length?user.effective_modules:nicheModules(niche)),[user?.effective_modules,niche]);
 const effectivePermissions=useMemo(()=>user?.effective_permissions||{},[user?.effective_permissions]);
 const canUseShop=shopAdminAccess(user).catalog;
 const groups=useMemo(()=>{
  if(isClient)return[{label:"Portal",items:[{to:"/app/portal-cliente",label:"Área do cliente",icon:PanelTop,id:"portal"}]}];
  if(subscriptionLocked)return[{label:"Ativação",items:[{to:"/app/planos",label:"Planos e cobrança",icon:CreditCard,id:"planos"},{to:"/app/configuracoes",label:"Configurações",icon:Settings,id:"configuracoes"}]}];
  return GROUPS.map(group=>({...group,items:group.items.filter(item=>{
   if(item.id==="atr-shop"&&!canUseShop)return false;
   const nicheAllows=(item.id==="gestao-agencia"&&!!process.env.REACT_APP_AGENCY_PREMIUM_TENANT_ID&&user?.tenant_id===process.env.REACT_APP_AGENCY_PREMIUM_TENANT_ID&&process.env.REACT_APP_AGENCY_PREMIUM==="true"&&!user?.demo_active)||BASE_IDS.has(item.id)||(item.id==="propostas"&&allowed.has("crm"))||(item.id==="producao"&&niche==="industria")||allowed.has(item.id);
   const permission=NAV_PERMISSIONS[item.id],permissionAllows=workspacePermissionAllows(user,item.to,permission,effectivePermissions);
   return nicheAllows&&permissionAllows;
  }).map(item=>({...item,label:item.id==="assistente-ia"&&engajarAccess(user)?"Mr ATR":nicheLabel(niche,item.id,item.label)}))})).filter(group=>group.items.length);
 },[allowed,canUseShop,effectivePermissions,isClient,niche,subscriptionLocked,user]);
 const sections=useMemo(()=>workspaceSections({user,agencyShell,ownAcquisition:ownAcquisitionContext(user),hunterAllowed:hunterAccess.allowed,engajarAllowed:engajarAccess(user)}, {BarChart3,ShieldCheck,Search,Mail,Megaphone}),[user,agencyShell,hunterAccess.allowed]);
 const launcherGroups=useMemo(()=>{
  if(isClient||subscriptionLocked)return [];
  const visible=groups.map(group=>({...group,items:group.items.filter(item=>item.id!=="dashboard")}));
  return [...sections,...visible].filter(group=>group.items.length);
 },[groups,isClient,subscriptionLocked,sections]);
 const workspaceAccent = /^#[0-9a-f]{6}$/i.test(brand.accent_color || "") ? hexToHsl(brand.accent_color) : undefined;
 const workspaceKey=`${user?.id}:${user?.tenant_id}:${user?.role}`;
 const callWelcomeKey="atr-mr-call-welcome:"+workspaceKey;
 useEffect(()=>{
  if(!privateAssistant||location.pathname==="/app/assistente-ia"){setCallWelcome(false);return;}
  try{if(sessionStorage.getItem(callWelcomeKey))return;sessionStorage.setItem(callWelcomeKey,"1");}catch{}
  setCallWelcome(true);
 },[privateAssistant,callWelcomeKey,location.pathname]);
 const labels=useMemo(()=>Object.fromEntries(groups.flatMap(g=>g.items.map(i=>[i.to,i.label]))),[groups]);
 const mobileItems=useMemo(()=>{const flat=groups.flatMap(g=>g.items);if(isClient||subscriptionLocked)return flat.slice(0,5);return["dashboard","crm","projetos","producao","atendimento","whatsapp"].map(id=>flat.find(i=>i.id===id)).filter(Boolean).slice(0,5);},[groups,isClient,subscriptionLocked]);
 const switchableMemberships=useMemo(()=>(user?.memberships||[]).filter(m=>m?.is_active!==false&&m?.role!=="client"&&m?.tenants?.id),[user?.memberships]);
 const currentLabel=location.hash==="#central-aquisicao"&&location.pathname==="/app"?"Central de aquisição":location.hash==="#command-center"&&location.pathname==="/app/super-admin"?"Command Center":location.pathname==="/app/engajar"?"Engajar":location.pathname==="/app/social-studio"?"Social Studio":operationsHome?"Central de Operações":operationsShell&&location.pathname==="/app"?"Visão de gestão":location.pathname==="/app/cacador-leads"?"Caçador de leads":location.pathname==="/app/super-admin"?"Super Admin":labels[location.pathname]||"ATR SAAS",initials=(user?.name||user?.email||"U").split(" ").filter(Boolean).slice(0,2).map(p=>p[0]?.toUpperCase()).join("");
 const handleLogout=async()=>{try{sessionStorage.removeItem(callWelcomeKey);}catch{} await logout();navigate("/login");};
 const handleTenantChange=async(e)=>{const tenantId=e.target.value;if(!tenantId||tenantId===user?.tenant_id||switchingTenant)return;setTenantError("");setSwitchingTenant(true);try{await switchTenant(tenantId);window.location.assign("/app");}catch(_){setTenantError("Não foi possível trocar de empresa. Tente novamente.");setSwitchingTenant(false);}};
 const tenantLogo=brand.logo_url?<div className="flex min-w-0 items-center gap-3"><div className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white p-1"><img src={brand.logo_url} alt={user?.tenant_name||"Logo da empresa"} className="max-h-full max-w-full object-contain"/></div><div className="min-w-0"><p className="truncate text-sm font-bold text-white">{user?.tenant_name}</p><p className="truncate text-[9px] uppercase tracking-[.13em] text-primary">ATR SAAS</p></div></div>:<AtrLogo subtitle={isClient?"Área do cliente":user?.tenant_name}/>;
 return <div data-atr-workspace data-workspace-design="premium" style={workspaceAccent ? {"--workspace-brand-accent":workspaceAccent} : undefined} data-operations-shell={operationsShell||undefined} data-sidebar-expanded={expanded} data-theme-color={theme} className="auma-system min-h-screen overflow-x-hidden bg-[#020403] text-foreground">
  {privateAssistant&&!callWelcome&&location.pathname!=="/app/assistente-ia"&&<AtrAiWindow key={workspaceKey}/>}
  {privateAssistant&&callWelcome&&location.pathname!=="/app/assistente-ia"&&<ActionDialog title="Conversar com Mr ATR" description="Chamada privada da ATR. Feche a janela para continuar usando o SaaS." onDismiss={()=>setCallWelcome(false)} className="atr-mr-call-dialog"><MrAtrCall embedded key={workspaceKey}/></ActionDialog>}
  <a className="atr-skip-content" href="#workspace-content" onClick={event=>{
   event.preventDefault();
   mainRef.current?.focus();
   mainRef.current?.scrollIntoView({block:"start"});
  }}>Pular para o conteúdo principal</a>
  <aside id="workspace-navigation" data-testid="app-sidebar" className={`sidenav-menu fixed inset-y-0 left-0 z-50 flex w-[min(86vw,248px)] flex-col border-r border-[#1d2420] bg-[#030504] lg:w-[248px] lg:visible lg:translate-x-0 ${open?"visible translate-x-0":"invisible -translate-x-full"}`}>
   <div className="sidenav-menu-header flex min-h-[76px] items-center border-b border-[#1d2420] px-4 sm:min-h-[92px] sm:px-5">{operationsShell&&!isClient&&!brand.logo_url?<img className="atr-ops-brand" src="/atrstudio-logo.png" alt="ATR Studio" width="188" height="66"/>:tenantLogo}<button ref={menuClose} type="button" aria-label="Fechar menu" className="ml-auto flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary lg:hidden" onClick={dismissMenu} data-testid="mobile-close-menu"><X size={18}/></button></div>
   {subscriptionLocked?<div className="mx-3 mt-3 rounded-lg border border-primary/25 bg-primary/5 p-3"><p className="text-xs font-semibold text-primary">Ativação pendente</p><p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">Escolha e pague a mensalidade para liberar as ferramentas do seu nicho.</p></div>:!isClient&&!operationsShell&&<div className="mx-3 mt-3 rounded-lg border border-border bg-[#080b09] p-3"><p className="text-[10px] font-semibold uppercase tracking-[.12em] text-primary">{profile.name}</p><p className="mt-1 text-[10px] leading-relaxed text-[#7f8a84]">{profile.tagline}</p></div>}
   {!isClient&&switchableMemberships.length>1&&<div className="px-3 pt-3 md:hidden"><label className="block text-xs text-muted-foreground">Empresa ativa<select value={user?.tenant_id||""} onChange={handleTenantChange} disabled={switchingTenant} data-testid="mobile-tenant-switcher" className="mt-1 block w-full h-10 rounded-md border border-border bg-card px-2 text-sm">{switchableMemberships.map(m=><option key={m.tenant_id} value={m.tenant_id}>{m.tenants?.name||"Empresa"}</option>)}</select></label></div>}
   <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-4" aria-label="Navegação principal">{privateAssistant&&<NavLink to="/app/assistente-ia" onClick={()=>setOpen(false)} data-testid="nav-assistente-ia" className={({isActive})=>`mb-3 flex min-h-11 items-center gap-3 rounded-lg border border-primary/35 px-3 text-sm font-semibold ${isActive?"bg-primary text-primary-foreground":"bg-primary/10 text-primary hover:bg-primary/20"}`}><Bot size={18} aria-hidden="true"/><span className="min-w-0 flex-1">Mr ATR</span><ChevronRight size={14} aria-hidden="true"/></NavLink>}{sections.filter(g=>g.label==="Acompanhamento").map(g=><div className="mb-4" key={g.label}><p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-primary">{g.label}</p>{g.items.map(({id,to,label,icon:Icon})=><Link key={id} to={to} onClick={()=>setOpen(false)} data-testid={`nav-${id}`} aria-current={location.pathname+location.hash===to?"location":undefined} className="flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-semibold text-primary hover:bg-primary/10"><Icon size={16} aria-hidden="true"/>{label}</Link>)}</div>)}{operationsShell?<OperationsNav groups={groups} pathname={location.pathname} privateAssistant={privateAssistant}/>:groups.map((group,gi)=><div key={group.label} className={gi?"mt-5":""}><p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[.18em] text-[#68726d]">{group.label}</p><div className="space-y-1">{group.items.map(({to,label,icon:Icon,end,id})=><NavLink key={to} to={to} end={end} data-testid={`nav-${id}`} className={({isActive})=>`sidenav-link group flex h-10 items-center gap-3 rounded-md px-3 text-[13px] ${isActive?"bg-primary/15 font-semibold text-primary ring-1 ring-inset ring-primary/15":"text-[#A7B0AB] hover:bg-white/[0.035] hover:text-white"}`}>{({isActive})=><><Icon size={16}/><span className="min-w-0 flex-1 truncate">{label}</span>{isActive&&<ChevronRight size={13}/>}</>}</NavLink>)}</div></div>)}{sections.filter(g=>g.label==="Plataforma").map(g=><div className="mt-5" key={g.label}><p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[.18em] text-primary">{g.label}</p>{g.items.map(({id,to,label,icon:Icon})=>id==="command-center"?<Link key={id} to={to} onClick={()=>setOpen(false)} data-testid="nav-command-center" aria-current={location.pathname+location.hash===to?"location":undefined} className="mt-2 flex min-h-10 items-center gap-3 rounded-md border border-primary/25 px-3 text-[13px] font-semibold text-primary hover:bg-primary/10"><Icon size={16} aria-hidden="true"/>{label}</Link>:<NavLink key={id} to={to} data-testid={id==="cacador-leads"?"nav-lead-hunter":`nav-${id}`} className={({isActive})=>`mt-2 flex min-h-10 items-center gap-3 rounded-md border border-primary/25 px-3 text-[13px] font-semibold ${isActive?"bg-primary text-primary-foreground":"text-primary hover:bg-primary/10"}`}><Icon size={16} aria-hidden="true"/>{label}</NavLink>)}{!hunterAccess.allowed&&<p className="mt-2 px-3 text-xs text-muted-foreground" role="status">{hunterAccess.loading?"Validando acesso ao Caçador…":"Caçador: acesso não confirmado."}</p>}</div>)}</nav>
   <div className="border-t border-[#1d2420] p-3"><div className="flex items-center gap-3 rounded-lg border border-[#1d2420] bg-[#080b09] p-2.5"><div className="flex h-9 w-9 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-xs font-bold text-primary">{initials}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-white">{user?.name||"Usuário"}</p><p className="truncate text-[10px] text-[#7f8a84]">{user?.is_super_admin?"Super Admin":isClient?"Cliente":user?.email}</p></div><button aria-label="Sair da conta" onClick={handleLogout} data-testid="logout-button" className="flex h-8 w-8 items-center justify-center rounded-md text-[#7f8a84] hover:bg-destructive/10 hover:text-destructive"><LogOut size={15}/></button></div></div>
  </aside>
  {open&&<button type="button" tabIndex={-1} aria-label="Fechar menu" className="fixed inset-0 z-40 bg-black/70 lg:hidden" onClick={dismissMenu} data-testid="mobile-menu-overlay"/>}
  <div className="min-h-screen min-w-0 auma-workspace lg:pl-[248px]"><header className="topbar sticky top-0 z-30 flex h-[64px] min-w-0 items-center border-b border-[#1d2420] bg-[#030504] px-3 sm:h-[72px] sm:px-4 md:px-6 lg:px-8"><button type="button" className="archive-nav-toggle" aria-controls="workspace-navigation" aria-expanded={expanded} aria-label={expanded ? "Recolher navegação" : "Expandir navegação"} onClick={() => setExpanded(!expanded)}>{expanded ? <PanelLeftClose size={17}/> : <PanelLeftOpen size={17}/>}</button><button ref={menuTrigger} type="button" aria-label="Abrir menu" aria-controls="workspace-navigation" aria-expanded={open} className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#263029] bg-[#080b09] lg:hidden" onClick={()=>setOpen(true)} data-testid="mobile-open-menu"><Menu size={19}/></button><div className={operationsShell?"atr-ops-heading":"min-w-0 flex-1"}>{operationsShell?<><h1>{currentLabel}</h1><p>{isClient?"Portal privado":profile.name}</p></>:<><p className="truncate text-[9px] font-medium uppercase tracking-[.12em] text-[#6f7a74] sm:text-[10px]">{isClient?"Portal privado":`${profile.name} · ${profile.tagline}`}</p><p className="truncate text-sm font-semibold text-white">{currentLabel}</p></>}</div>{operationsShell&&!isClient&&<div className="atr-ops-global-search"><GlobalCommand key={workspaceKey} groups={launcherGroups} expandedLabel="Buscar cliente, módulo, projeto ou tarefa…"/></div>}<div className={operationsShell?"atr-ops-header-actions":"ml-2 flex shrink-0 items-center gap-2"}>{!isClient&&<>{!operationsShell&&<GlobalCommand key={workspaceKey} groups={launcherGroups}/>}<NotificationCenter/></>}{privateAssistant&&<Link to="/app/assistente-ia" aria-label="Abrir Mr ATR" data-testid="mr-atr-shortcut" className="hidden h-9 shrink-0 items-center gap-2 rounded-md border border-primary/35 bg-primary/10 px-2.5 text-xs font-semibold text-primary hover:bg-primary/20 sm:inline-flex"><Bot size={16} aria-hidden="true"/> Mr ATR</Link>}{!isClient&&switchableMemberships.length>1?<select value={user?.tenant_id||""} onChange={handleTenantChange} disabled={switchingTenant} aria-label="Empresa ativa" data-testid="tenant-switcher" className="hidden h-9 max-w-[240px] rounded-md border border-[#263029] bg-[#080b09] px-3 text-[11px] font-medium text-[#A7B0AB] md:block">{switchableMemberships.map(m=><option key={m.tenant_id} value={m.tenant_id}>{m.tenants?.name||"Empresa"}</option>)}</select>:<span className="hidden max-w-[220px] truncate rounded-md border border-[#263029] bg-[#080b09] px-3 py-1.5 text-[11px] font-medium text-[#A7B0AB] md:inline-flex">{user?.tenant_name||"Minha empresa"}</span>}<button type="button" aria-label={theme==="dark"?"Ativar tema claro":"Ativar tema escuro"} onClick={toggle} data-testid="theme-toggle" className="flex h-9 w-9 items-center justify-center rounded-md border border-[#263029] bg-[#080b09] text-[#A7B0AB] hover:border-primary/35 hover:text-primary">{theme==="dark"?<Sun size={16}/>:<Moon size={16}/>}</button></div></header><div className="atr-workspace-context" aria-label="Contexto do espaço de trabalho"><div className="context-name"><span className="context-label">ATR SaaS Pro</span><ChevronRight size={13} aria-hidden="true"/><span>{currentLabel}</span></div><span className="context-scope">{isClient?"Seu portal privado":user?.is_super_admin&&location.pathname==="/app/super-admin"?"Administração da plataforma":`Empresa ativa: ${user?.tenant_name||"Minha empresa"}`}</span></div>{tenantError&&<p role="alert" className="mx-3 mt-2 rounded-md border border-destructive/30 p-3 text-sm text-destructive">{tenantError}</p>}{launcherGroups.length>0&&<DashboardTaskbar key={workspaceKey} groups={launcherGroups}/>}<main id="workspace-content" ref={mainRef} tabIndex={-1} className="app-main min-w-0 w-full px-3 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] pt-4 sm:px-4 sm:pt-5 md:px-6 md:pt-6 lg:px-8 lg:pb-7"><div className="app-page w-full min-w-0" data-module-family={moduleVisualFamily(location.pathname)} data-atr-module={operationsModule} data-agency-module={agencyShell&&!operationsHome||undefined}>{agencyShell&&!operationsHome&&operationsModule!=="social-studio"&&<div className="atr-ops-toolbar atr-ops-workspace-toolbar"><OperationsShortcuts user={user} moduleLabel={currentLabel}/></div>}{/* Título e caminho já aparecem no cabeçalho e no contexto do espaço de trabalho. */}<Outlet key={workspaceKey} context={launcherGroups}/></div></main></div>
  <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#1d2420] bg-[#030504] px-1 pt-1.5 lg:hidden" style={{paddingBottom:"max(6px, env(safe-area-inset-bottom))"}} aria-label="Navegação mobile" data-testid="mobile-bottom-nav"><div className="mx-auto grid max-w-lg grid-flow-col auto-cols-fr">{mobileItems.map(({to,label,icon:Icon,end,id})=><NavLink key={to} to={to} end={end} data-testid={`mobile-nav-${id}`} className={({isActive})=>`flex min-w-0 flex-col items-center gap-1 rounded-md px-1 py-2 text-[9px] font-semibold ${isActive?"text-primary":"text-[#7f8a84]"}`}>{({isActive})=><><span className={`flex h-7 w-8 items-center justify-center rounded-md ${isActive?"bg-primary/15 ring-1 ring-inset ring-primary/20":""}`}><Icon size={17}/></span><span className="max-w-full truncate">{label}</span></>}</NavLink>)}</div></nav>
 </div>;
}
