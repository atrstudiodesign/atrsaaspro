import {useEffect,useRef,useState} from "react";
import {useAuth} from "@/context/AuthContext";
import {FUNCTIONS_BASE} from "@/lib/runtimeConfig";

export function AgencyLessonPlayer({lesson,title}){
 const {accessToken}=useAuth();
 const ctrl=useRef(null),url=useRef("");
 const [src,setSrc]=useState(""),[waiting,setWaiting]=useState(false),[error,setError]=useState("");
 useEffect(()=>()=>{ctrl.current?.abort();if(url.current)URL.revokeObjectURL(url.current);},[]);
 async function load(){
  if(!accessToken||ctrl.current)return;
  const request=new AbortController();ctrl.current=request;setWaiting(true);setError("");
  try{
   const res=await fetch(FUNCTIONS_BASE+"/agency-academy-video?lesson="+encodeURIComponent(lesson),{headers:{Authorization:"Bearer "+accessToken},cache:"no-store",signal:request.signal});
   if(!res.ok||res.headers.get("content-type")?.split(";")[0]!=="video/mp4")throw new Error("invalid lesson");
   const blob=await res.blob();
   if(request.signal.aborted)return;
   if(blob.size<1000||blob.size>350000)throw new Error("invalid lesson payload");
   if(url.current)URL.revokeObjectURL(url.current);
   url.current=URL.createObjectURL(blob);setSrc(url.current);
  }catch(_){if(!request.signal.aborted)setError("Não foi possível carregar a aula neste acesso.");}
  finally{if(ctrl.current===request){ctrl.current=null;if(!request.signal.aborted)setWaiting(false);}}
 }
 return <div className="space-y-2 rounded border border-border p-2">
   {src?<video className="w-full rounded bg-black" controls playsInline preload="metadata" src={src} aria-label={title+" · microaula com textos na tela"}/>:<button type="button" className="rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50" onClick={load} disabled={waiting||!accessToken}>{waiting?"Carregando…":"Assistir microaula"}</button>}
   <p className="text-xs text-muted-foreground">31 s · Sem áudio; o conteúdo está escrito na tela e no guia.</p>
   {error&&<p role="status">{error}</p>}
 </div>;
}
