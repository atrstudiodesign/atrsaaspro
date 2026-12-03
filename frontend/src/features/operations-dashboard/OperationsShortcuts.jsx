import { useEffect, useRef } from "react";
import { ChevronRight, FileText, LayoutDashboard, Search, Settings, Sparkles, UserRound, Users, Wrench } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { operationsShortcuts } from "./shortcut-model.mjs";

const icons={dashboard:LayoutDashboard,clients:UserRound,google:Search,maintenance:Wrench,auditor:Sparkles,reports:FileText,team:Users,settings:Settings};
export default function OperationsShortcuts({ user, home=false, moduleLabel }) {
  const {pathname}=useLocation();
  const ref=useRef(null);
  const items=operationsShortcuts(user,pathname,home);
  useEffect(()=>{
    const bar=ref.current;
    const active=bar?.querySelector("[aria-current],[data-current-section]");
    if(!active)return;
    const target=active.getBoundingClientRect(), frame=bar.getBoundingClientRect();
    if(target.left<frame.left+2||target.right>frame.right-2){
      bar.scrollLeft+=target.left-frame.left-4;
    }
  },[pathname,home]);
  if(!items.length)return null;
  const hasCurrent=items.some(item=>item.current);
  return <nav ref={ref} className="atr-ops-shortcuts" aria-label="Atalhos da Central de Operações">
    {items.map(({id,label,to,current})=>{
      const Icon=icons[id];
      return <Link to={to} key={id} className={current?"selected":undefined} aria-current={current}>
        <Icon size={16} aria-hidden="true"/>{label}
      </Link>;
    })}
    {!hasCurrent&&moduleLabel&&<span className="atr-ops-current-section" data-current-section>
      <ChevronRight size={14} aria-hidden="true"/>{moduleLabel}
    </span>}
  </nav>;
}
