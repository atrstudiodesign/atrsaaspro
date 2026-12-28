import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Globe2, MapPin, RefreshCw, Users, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { http } from "@/lib/api";
import geography from "./live-globe-geography.json";
import "./live-visitors.css";
import { liveWait, canRefreshLive, sameLiveContext, keepLastLive, liveHttpStatus, liveSnapshotFresh } from "./live-refresh-policy.mjs";
const DOMAINS={studio:"https://atrstudio.com.br/",os:"https://os.atrstudio.com.br/",saas:"https://saas.atrstudio.com.br/",adega:"https://adegapro.vercel.app/",bella:"https://bellapdvpro.vercel.app/"};
const degree=Math.PI/180, EMPTY=Object.freeze([]);
const normalize=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const fmt=v=>Number.isSafeInteger(v)&&v>=0?v.toLocaleString("pt-BR"):"—";
const name=v=>!v||v==="(not set)"?"Não informado":v;
const regionNames=new Intl.DisplayNames(["pt-BR"],{type:"region",fallback:"none"});
const countryName=row=>{try{return row.code?regionNames.of(row.code)||name(row.country):name(row.country);}catch{return name(row.country);}};
function locateCity(row){
 const city=normalize(row.city), code=row.code;
 if(!code||!city||city==="(not set)")return null;
 const hits=geography.cities.filter(([c,n,,,ascii])=>c===code&&(normalize(n)===city||normalize(ascii)===city));
 if(hits.length!==1)return null;
 return [hits[0][2],hits[0][3]];
}
function Globe({markers,selected,onSelect}){
 const canvas=useRef(null), rotation=useRef({lon:-25,lat:11}),pointer=useRef(null);
 const [spinning,setSpinning]=useState(()=>!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
 const redraw=useRef(()=>{}), visibleMarkers=useRef([]);
 useEffect(()=>{
  if(selected?.position){rotation.current={lon:selected.position[0],lat:Math.max(-72,Math.min(72,selected.position[1]))};redraw.current();}
 },[selected]);
 useEffect(()=>{
  const el=canvas.current,ctx=el?.getContext("2d");if(!ctx)return;
  let width=0,height=0,frame=0,last=0;
  function paint(){
   const dpr=Math.min(window.devicePixelRatio||1,2),w=width,h=height;if(!w||!h)return;
   ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
   const cx=w/2,cy=h/2,r=Math.min(w,h)*.42,lon0=rotation.current.lon*degree,lat0=rotation.current.lat*degree;
   function project(lon,lat){
    const l=lon*degree-lon0,p=lat*degree;
    const z=Math.sin(lat0)*Math.sin(p)+Math.cos(lat0)*Math.cos(p)*Math.cos(l);
    return {x:cx+r*Math.cos(p)*Math.sin(l),y:cy-r*(Math.cos(lat0)*Math.sin(p)-Math.sin(lat0)*Math.cos(p)*Math.cos(l)),z};
   }
   const halo=ctx.createRadialGradient(cx,cy,r*.75,cx,cy,r*1.16);halo.addColorStop(0,"rgba(15,185,129,0)");halo.addColorStop(.75,"rgba(45,220,175,.19)");halo.addColorStop(1,"rgba(8,20,28,0)");ctx.fillStyle=halo;ctx.beginPath();ctx.arc(cx,cy,r*1.16,0,Math.PI*2);ctx.fill();
   const ocean=ctx.createRadialGradient(cx-r*.3,cy-r*.4,0,cx,cy,r);ocean.addColorStop(0,"#193d47");ocean.addColorStop(.75,"#0d2431");ocean.addColorStop(1,"#08131e");ctx.fillStyle=ocean;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
   ctx.save();ctx.clip();ctx.strokeStyle="rgba(111,198,207,.13)";ctx.lineWidth=.65;
   function grid(points){ctx.beginPath();let drawing=false;for(const [lon,lat] of points){const p=project(lon,lat);if(p.z>=0){if(drawing)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);drawing=true;}else drawing=false;}ctx.stroke();}
   for(let lat=-60;lat<=60;lat+=30)grid(Array.from({length:121},(_,i)=>[-180+i*3,lat]));
   for(let lon=-180;lon<180;lon+=30)grid(Array.from({length:61},(_,i)=>[lon,-90+i*3]));
   for(const [lon,lat] of geography.dots){const p=project(lon,lat);if(p.z<0)continue;ctx.fillStyle="rgba(79,177,159,"+(.27+.48*p.z)+")";ctx.beginPath();ctx.arc(p.x,p.y,1+.5*p.z,0,2*Math.PI);ctx.fill();}
   visibleMarkers.current=[];
   for(const marker of markers){const p=project(...marker.position);if(p.z<.01)continue;
    const radius=Math.max(4,Math.min(13,3+Math.sqrt(marker.users)*1.8)),chosen=selected?.key===marker.key;
    ctx.beginPath();ctx.arc(p.x,p.y,radius+5,0,2*Math.PI);ctx.fillStyle=chosen?"rgba(251,191,36,.22)":"rgba(51,255,178,.16)";ctx.fill();
    ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.fillStyle=chosen?"#fbbf24":"#62ffc0";ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=12;ctx.fill();ctx.shadowBlur=0;
    ctx.strokeStyle="#ddfff3";ctx.lineWidth=1;ctx.stroke();visibleMarkers.current.push({...marker,x:p.x,y:p.y,radius});
    if(chosen||markers.length===1){ctx.font="600 11px system-ui";ctx.fillStyle="#e4fff5";ctx.fillText(marker.label,p.x+radius+4,p.y-5);}
   }
   ctx.restore();ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.strokeStyle="rgba(83,224,190,.6)";ctx.lineWidth=1.2;ctx.stroke();
  }
  redraw.current=paint;
  function resize(){const box=el.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);width=box.width;height=box.height;el.width=Math.round(width*dpr);el.height=Math.round(height*dpr);paint();}
  const ro=new ResizeObserver(resize);ro.observe(el);resize();
  function animate(t){if(spinning&&!pointer.current&&!document.hidden){if(last)rotation.current.lon=(rotation.current.lon+Math.min(t-last,80)*.004)%360;paint();}last=t;frame=requestAnimationFrame(animate);}
  if(spinning)frame=requestAnimationFrame(animate);
  return()=>{ro.disconnect();cancelAnimationFrame(frame);redraw.current=()=>{};};
 },[markers,selected,spinning]);
 const step=d=>{setSpinning(false);rotation.current.lon+=d;redraw.current();};
 return <div className="atr-live-globe">
  <canvas ref={canvas} aria-label="Globo interativo; posições aproximadas. Use os controles ou a lista de localização." role="img"
   onPointerDown={e=>{pointer.current={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};setSpinning(false);e.currentTarget.setPointerCapture(e.pointerId);}}
   onPointerMove={e=>{if(!pointer.current)return;const p=pointer.current;rotation.current.lon-=(e.clientX-p.x)*.45;rotation.current.lat=Math.max(-72,Math.min(72,rotation.current.lat+(e.clientY-p.y)*.45));p.x=e.clientX;p.y=e.clientY;redraw.current();}}
   onPointerUp={e=>{const p=pointer.current;pointer.current=null;if(!p||Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>8)return;const b=e.currentTarget.getBoundingClientRect();const mark=visibleMarkers.current.find(m=>Math.hypot(m.x-e.clientX+b.left,m.y-e.clientY+b.top)<m.radius+8);if(mark)onSelect(mark);}}
   onPointerCancel={()=>{pointer.current=null;}}/>
  <div className="atr-live-globe-controls"><button type="button" aria-label="Girar à esquerda" onClick={()=>step(-30)}><ChevronLeft size={18}/></button><button type="button" aria-label={spinning?"Pausar rotação":"Girar automaticamente"} onClick={()=>setSpinning(v=>!v)}>{spinning?<Pause size={17}/>:<Play size={17}/>}</button><button type="button" aria-label="Girar à direita" onClick={()=>step(30)}><ChevronRight size={18}/></button></div>
  <span className="atr-live-globe-caption">Mapa geográfico aproximado · Natural Earth</span>
 </div>;
}
export default function LiveVisitors({asset,tenant}){
 const [live,setLive]=useState({status:"loading"}),[snapshot,setSnapshot]=useState(null),[mode,setMode]=useState("city"),[selected,setSelected]=useState(null);
 const [refreshing,setRefreshing]=useState(false),[now,setNow]=useState(Date.now),[online,setOnline]=useState(()=>navigator.onLine!==false);
 const active=useRef(null),starts=useRef([]);
 const refresh=useCallback(async(manual=false)=>{
  const started=Date.now();
  if(!canRefreshLive({starts:starts.current,now:started,manual,hidden:document.hidden,online:navigator.onLine,busy:!!active.current}))return;
  const controller=new AbortController();active.current=controller;starts.current=[...starts.current,started].slice(-2);
  setNow(started);setRefreshing(true);
  try{const {data}=await http.get("/growth/acquisition-live/"+asset,{signal:controller.signal,timeout:25000});
   if(controller.signal.aborted)return;
   if(!sameLiveContext(data,tenant,asset,DOMAINS[asset])){setSnapshot(null);setLive({status:"error",reason:"context_mismatch"});return;}
   if(data.status==="ok"){const received_at_ms=Date.now(),confirmed={...data,received_at_ms};setNow(received_at_ms);setLive(confirmed);setSnapshot(confirmed);}
   else {setLive(data);if(!keepLastLive(data.status,data.reason))setSnapshot(null);}
  }catch(error){
   if(controller.signal.aborted)return;
   const status=liveHttpStatus(error?.response?.status);
   if(!keepLastLive(status))setSnapshot(null);
   setLive({status});
  }finally{if(active.current===controller){active.current=null;setRefreshing(false);setNow(Date.now());}}
 },[asset,tenant]);
 useEffect(()=>{
  starts.current=[];setLive({status:"loading"});setSnapshot(null);setSelected(null);setRefreshing(false);
  const tick=()=>{if(!document.hidden){setOnline(navigator.onLine!==false);setNow(Date.now());void refresh();}};
  const initial=setTimeout(tick,0),timer=setInterval(tick,1000);
  const offline=()=>setOnline(false);
  document.addEventListener("visibilitychange",tick);window.addEventListener("online",tick);window.addEventListener("offline",offline);
  return()=>{clearTimeout(initial);clearInterval(timer);active.current?.abort();active.current=null;document.removeEventListener("visibilitychange",tick);window.removeEventListener("online",tick);window.removeEventListener("offline",offline);};
 },[refresh]);
 const candidate=live.status==="ok"?live:snapshot,confirmed=!!candidate&&sameLiveContext(candidate,tenant,asset,DOMAINS[asset]);
 const shown=confirmed&&liveSnapshotFresh(candidate,now)?candidate:null,expired=confirmed&&!shown;
 const ready=!!shown,stale=ready&&live.status!=="ok",countries=ready&&Array.isArray(shown.countries)?shown.countries:EMPTY,cities=ready&&Array.isArray(shown.cities)?shown.cities:EMPTY;
 const remaining=Math.ceil(liveWait(starts.current,now,true)/1000),autoRemaining=Math.ceil(liveWait(starts.current,now)/1000);
 const knownCountries=countries.filter(r=>r.code),knownCities=cities.filter(r=>r.code&&name(r.city)!=="Não informado");
 const countryNames=[...new Set(knownCountries.map(countryName))],cityNames=[...new Set(knownCities.map(r=>name(r.city)+" · "+countryName(r)))];
 const places=(values,empty)=>!ready?"Aguardando dados":values.length?values.slice(0,3).join(" / ")+(values.length>3?" +"+(values.length-3):""):empty;
 const rows=useMemo(()=>(mode==="country"?countries:cities).map((row,i)=>({...row,key:mode+":"+i+":"+row.code+":"+row.city+":"+row.country,label:mode==="country"?countryName(row):name(row.city),position:mode==="country"?(geography.countries[row.code]??null):locateCity(row)})),[countries,cities,mode]);
 const markers=useMemo(()=>rows.filter(m=>m.position&&m.users>0),[rows]);const chosen=markers.find(m=>m.key===selected)||null;
 const status=expired?"Última coleta vencida; aguardando confirmação":live.reason==="ga4_permission"?"Conta Google sem permissão para a propriedade":live.reason==="ga4_quota"?"Limite de consultas do Google; nova tentativa automática":({loading:"Consultando Analytics…",ok:live.active_users===0?"Coleta confirmada · nenhum visitante nos últimos 30 minutos":"Dados confirmados",needs_connection:"Fluxo web exclusivo ainda não conectado ou confirmado",pending:"Agregados ainda não confirmados pelo Google",error:"Consulta indisponível; nova tentativa automática",waiting:"Aguarde a próxima atualização automática",forbidden:"Sem permissão para este painel",context_changed:"Contexto alterado; aguardando nova confirmação",invalid_request:"Consulta inválida; aguardando nova confirmação"})[live.status]||"Aguardando";
 const stamp=confirmed&&candidate.collected_at?new Date(candidate.collected_at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"—";
 return <section className="atr-live-visitors atr-ops-box" aria-label="Visitantes ao vivo">
  <header className="atr-live-heading"><div><div className="atr-live-eyebrow"><span className={ready&&!stale&&online?"atr-live-dot": "atr-live-dot muted"}/> MONITORAMENTO EM TEMPO REAL</div><h2>Visitantes ao vivo</h2><p>{new URL(DOMAINS[asset]).hostname} · Google Analytics 4 · janela móvel de 30 minutos</p></div><button type="button" className="atr-ops-command-link" onClick={()=>void refresh(true)} disabled={refreshing||remaining>0||!online}><RefreshCw size={16}/> {refreshing?"Consultando…":!online?"Sem conexão":remaining>0?"Disponível em "+remaining+" s":"Atualizar"}</button></header>
  <div className="atr-live-stats"><article><Users size={18}/><span>Usuários ativos</span><strong>{ready?fmt(shown.active_users):"—"}</strong><small>Usuários distintos, não sessões</small></article><article><Globe2 size={18}/><span>Países</span><strong>{ready?fmt(new Set(knownCountries.map(r=>r.code)).size):"—"}</strong><small className="atr-live-place-names">{places(countryNames,"Nenhum país identificado")}</small></article><article><MapPin size={18}/><span>Cidades</span><strong>{ready?fmt(knownCities.length):"—"}</strong><small className="atr-live-place-names">{places(cityNames,"Nenhuma cidade identificada")}</small></article></div>
  <div className="atr-live-layout"><Globe markers={markers} selected={chosen} onSelect={m=>setSelected(m.key)}/>
   <aside className="atr-live-locations"><div className="atr-live-list-heading"><h3>Origens da audiência</h3><div role="group" aria-label="Modo do mapa">{[["country","Países"],["city","Cidades"]].map(([v,label])=><button key={v} type="button" aria-pressed={mode===v} onClick={()=>{setMode(v);setSelected(null);}}>{label}</button>)}</div></div>
    <div role="status" className="atr-live-status"><Activity size={15}/>{!online?(expired?"Sem conexão · última coleta vencida":"Sem conexão"):refreshing?"Consultando Google Analytics…":status}{(stale||!online)&&ready?" · exibindo última coleta confirmada":""}</div>
    {ready&&rows.length?<ol>{rows.map((r)=><li key={r.key}><button type="button" disabled={!r.position} onClick={()=>setSelected(r.key)}><span className="atr-live-pin"><MapPin size={15}/></span><span><strong>{r.label}</strong><small>{mode==="city"?countryName(r):r.code||"Sem código"}{!r.position?" · sem ponto no mapa":""}</small></span><b>{fmt(r.users)}</b></button></li>)}</ol>:<div className="atr-live-empty"><Globe2 size={38}/><strong>{ready?"Nenhuma origem registrada na janela":"Sem dados confirmados"}</strong><p>{ready?"Novas atividades aparecerão na próxima coleta.":"O globo não exibe pontos fictícios."}</p></div>}
   </aside></div>
  <p className="atr-live-foot">Fonte GA4 Realtime{ready?" · propriedade "+shown.property+" · fluxo "+shown.stream:""} · Consulta automática a cada 32 s com o painel visível{online&&!refreshing?" · Próxima em "+autoRemaining+" s":""}; a chegada de novos eventos depende do Google · Última confirmação (Brasília): {stamp}. Localizações aproximadas; cidades sem coordenada inequívoca aparecem apenas na lista. Contagens por localização podem se sobrepor. Nenhum IP ou identidade exibidos.</p>
 </section>;
}
