import {useEffect,useState} from "react";
import {validateFxQuote} from "./fx-rates.mjs";
export function useFxQuote(enabled=true) {
 const [state,setState]=useState({quote:null,status:"idle"});
 useEffect(()=>{
  if(!enabled)return undefined;
  const controller=new AbortController();
  setState({quote:null,status:"loading"});
  fetch("/api/fx-rates",{signal:controller.signal,headers:{Accept:"application/json"}})
   .then(async res=>{if(!res.ok)throw Error("Cotação indisponível");const q=await res.json();if(!validateFxQuote(q))throw Error("Cotação inválida");if(!controller.signal.aborted)setState({quote:q,status:"ready"});})
   .catch(()=>{if(!controller.signal.aborted)setState({quote:null,status:"unavailable"});});
  return()=>controller.abort();
 },[enabled]);
 return state;
}
