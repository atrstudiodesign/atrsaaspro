import {useEffect,useMemo,useRef,useState} from 'react';
import {leadCoordinates} from '@/features/lead-hunter/overview-model.mjs';

const CSS='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const JS='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
let leafletPromise;
function loadLeaflet(){
  if(window.L)return Promise.resolve(window.L);
  if(leafletPromise)return leafletPromise;
  leafletPromise=new Promise((resolve,reject)=>{
    if(!document.querySelector(`link[href="${CSS}"]`)){const link=document.createElement('link');link.rel='stylesheet';link.href=CSS;document.head.appendChild(link);}
    const existing=document.querySelector(`script[src="${JS}"]`);
    if(existing){existing.addEventListener('load',()=>resolve(window.L),{once:true});existing.addEventListener('error',reject,{once:true});return;}
    const script=document.createElement('script');script.src=JS;script.async=true;script.crossOrigin='anonymous';script.onload=()=>resolve(window.L);script.onerror=reject;document.head.appendChild(script);
  });
  return leafletPromise;
}

export default function HunterLeadMap({rows=[]}){
  const ref=useRef(null), mapRef=useRef(null), layerRef=useRef(null);
  const [error,setError]=useState('');
  const points=useMemo(()=>rows.flatMap(row=>{const coordinates=leadCoordinates(row);return coordinates?[{row,coordinates}]:[];}),[rows]);
  useEffect(()=>{
    let active=true, resizeTimer;
    if(!points.length){mapRef.current?.remove();mapRef.current=null;layerRef.current=null;return;}
    if(!ref.current)return;
    loadLeaflet().then(L=>{
      if(!active||!ref.current)return;
      const map=mapRef.current || L.map(ref.current,{scrollWheelZoom:true});
      mapRef.current=map;
      if(!map._atrTiles)L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map),map._atrTiles=true;
      if(layerRef.current)layerRef.current.remove();
      const layer=L.layerGroup().addTo(map);layerRef.current=layer;
      const bounds=[];
      for(const {row,coordinates} of points){bounds.push(coordinates);L.marker(coordinates).addTo(layer).bindPopup(`<strong>${String(row.name||'Empresa').replace(/[<>&"]/g,'')}</strong><br>${String(row.city||'').replace(/[<>&"]/g,'')}<br>${String(row.niche||'').replace(/[<>&"]/g,'')}`);}
      if(bounds.length===1)map.setView(bounds[0],13);else map.fitBounds(bounds,{padding:[24,24],maxZoom:14});
      setError('');
      resizeTimer=setTimeout(()=>{if(active)map.invalidateSize();},0);
    }).catch(()=>active&&setError('Não foi possível carregar o mapa interativo.'));
    return()=>{active=false;clearTimeout(resizeTimer);};
  },[points]);
  useEffect(()=>()=>{if(mapRef.current){mapRef.current.remove();mapRef.current=null;}},[]);
  if(!points.length)return <div className="rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground">Mapa regional: nenhum lead desta página possui coordenadas publicadas por fonte empresarial verificável.</div>;
  return <section className="relative isolate z-0 space-y-2 rounded-xl border border-border bg-card p-4" data-testid="hunter-map-layer"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Mapa regional dos leads salvos</h2><p className="text-xs text-muted-foreground">{points.length} pin(s) com coordenadas válidas no filtro do mapa.</p></div><span className="text-[11px] text-muted-foreground">OpenStreetMap</span></div>{error&&<p role="alert" className="text-xs text-destructive">{error}</p>}<div ref={ref} className="h-[420px] w-full overflow-hidden rounded-lg border border-border" aria-label="Mapa interativo dos leads salvos"/></section>;
}
