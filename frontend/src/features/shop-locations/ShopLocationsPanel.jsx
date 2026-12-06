import { useEffect, useRef, useState } from "react";
import { MapPin, Pencil, Plus, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { ActionDialog } from "@/features/google-actions/ActionDialog";
import { http } from "@/lib/api";
import { reviewLink } from "./review-link.mjs";
import { areaKinds, areaPayload, areaRows } from "./model.mjs";

const input="block w-full min-w-0 rounded-lg border border-border bg-background p-2 text-sm";
const button="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50";
const green=button+" border-primary/40 bg-primary/10 text-primary";
const card="rounded-xl border border-border bg-card p-4";
const defaultArea={kind:"city",sort_order:0,active:false,featured:false};
const errorText=(error,fallback)=>error?.response?.data?.error||fallback;

export default function ShopLocationsPanel({ writable }) {
  const [offset,setOffset]=useState(0),[attempt,setAttempt]=useState(0),[list,setList]=useState(null),[error,setError]=useState("");
  const [query,setQuery]=useState(""),[status,setStatus]=useState("all"),[kind,setKind]=useState("all");
  const [editing,setEditing]=useState(null),[notice,setNotice]=useState("");
  const [review,setReview]=useState(null);
  const refresh=()=>setAttempt(n=>n+1);
  useEffect(()=>{
    let current=true;
    setList(null);setError("");setReview(null);
    void http.get("/shop-locations",{params:{offset}}).then(({data})=>{
      if(!Array.isArray(data?.entries))throw new Error();
      if(current)setList(data);
    }).catch(err=>{if(current)setError(errorText(err,"Não foi possível carregar os locais."));});
    return()=>{current=false;};
  },[offset,attempt]);
  const rows=areaRows(list?.entries??[],query,status,kind);
  return <section aria-labelledby="shop-locations-title" className="space-y-4">
    <header className={card+" flex flex-wrap items-center justify-between gap-3"}>
      <div><h2 id="shop-locations-title" className="font-display text-lg font-semibold">Locais de atendimento</h2>
        <p className="text-sm text-muted-foreground">Cadastro interno da empresa ativa. Nada é publicado na loja.</p></div>
      <div className="flex flex-wrap gap-2"><button className={button} onClick={refresh}>Atualizar</button>
        {writable&&<button className={green} onClick={()=>{setNotice("");setEditing({...defaultArea,draftId:crypto.randomUUID()});}}><Plus size={16} aria-hidden="true"/>Novo local</button>}</div>
    </header>
    {notice&&<p role="status" className="text-sm">{notice}</p>}
    {error&&<p role="alert" className={card}>{error}</p>}
    {!list&&!error&&<p role="status" className="text-sm">Carregando locais…</p>}
    {list&&<>
      <div className={card+" grid gap-3 sm:grid-cols-3"}>
        <label className="text-sm">Buscar nesta página<input className={input} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nome, cidade ou região"/></label>
        <label className="text-sm">Status<select className={input} value={status} onChange={e=>setStatus(e.target.value)}>
          <option value="all">Todos</option><option value="active">Ativos</option><option value="inactive">Inativos</option><option value="featured">Destaques</option></select></label>
        <label className="text-sm">Tipo<select className={input} value={kind} onChange={e=>setKind(e.target.value)}>
          <option value="all">Todos</option>{Object.entries(areaKinds).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
      </div>
      {!rows.length&&<p className={card}>{list.entries.length?"Nenhum local corresponde aos filtros.":offset?"Não há locais nesta página.":"Nenhum local cadastrado."}</p>}
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{rows.map(row=><li className={card+" space-y-2"} key={row.id}>
        <div className="flex gap-2"><MapPin size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true"/>
          <div className="min-w-0"><h3 className="break-words font-semibold">{row.name}</h3>
            <p className="break-words text-xs text-muted-foreground">{[areaKinds[row.kind],row.city,row.region].filter(Boolean).join(" · ")}</p></div></div>
        <p className="break-all text-xs text-muted-foreground">{row.slug}</p>
        <p className="text-xs">{row.active?"Ativo":"Inativo"}{row.featured?" · Destaque":""} · Ordem {row.sort_order}</p>
        {row.active&&reviewLink(row.google_review_url)&&<button type="button" className={button} onClick={()=>setReview(row)}
          aria-label={"QR de avaliação: "+row.name}><QrCode size={14} aria-hidden="true"/>QR de avaliação</button>}
        {writable&&<button className={button} onClick={()=>{setEditing(row);setNotice("");}} aria-label={"Editar "+row.name}><Pencil size={14} aria-hidden="true"/>Editar</button>}
      </li>)}</ul>
      {(offset>0||list.more)&&<nav className="flex items-center gap-3" aria-label="Páginas dos locais">
        <button className={button} disabled={!offset} onClick={()=>setOffset(n=>n-50)}>Anterior</button>
        <span className="text-sm">Página {Math.floor(offset/50)+1}</span>
        <button className={button} disabled={!list.more} onClick={()=>setOffset(n=>n+50)}>Próxima</button>
      </nav>}
    </>}
    {review&&<ReviewDialog row={review} close={()=>setReview(null)}/>}
    {editing&&writable&&<AreaForm key={editing.id||editing.draftId} row={editing} reviewLinks={list?.reviewLinks===true} close={()=>setEditing(null)}
      saved={()=>{setEditing(null);setNotice("Local salvo no cadastro interno.");refresh();}}/>}
  </section>;
}
const textFields=[["name","Nome",160,true],["slug","Identificador interno (opcional)",160],["city","Cidade",100],["region","Estado ou região",100],["seo_title","Título SEO",160],["seo_description","Descrição SEO",320]];
function AreaForm({row,reviewLinks,close,saved}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const locked=useRef(false);
  async function submit(event) {
    event.preventDefault();
    if(locked.current)return;
    locked.current=true;setBusy(true);setError("");
    const f=new FormData(event.currentTarget);
    try{
      const payload=areaPayload(Object.fromEntries(f),{active:f.has("active"),featured:f.has("featured")});
      const rawReview=String(f.get("google_review_url")??"").trim();
      const google_review_url=reviewLink(rawReview);
      if(rawReview&&!google_review_url)throw new Error("Cole o link direto de avaliação fornecido pelo Google, sem parâmetros extras.");
      const fields=reviewLinks?{...payload,google_review_url}:payload;
      const {data}=row.id
        ? await http.put("/shop-locations/"+row.id,{...fields,updated_at:row.updated_at})
        : await http.post("/shop-locations",{...fields,id:row.draftId});
      if(reviewLinks&&data?.google_review_url!==google_review_url)throw new Error("Atualize a lista para conferir o que foi salvo. O link de avaliação não foi confirmado.");
      saved();
    }catch(cause){setError(cause.response?errorText(cause,"Não foi possível salvar."):cause.message||"Não foi possível salvar.");}
    finally{locked.current=false;setBusy(false);}
  }
  const title=row.id?"Editar local":"Novo local";
  return <ActionDialog title={title} description="Os campos de SEO são rascunhos. O cadastro não cria página pública." onDismiss={close} busy={busy} wide>
    <form onSubmit={submit} aria-label={title} className="space-y-3">
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        {textFields.map(([key,label,max,required],i)=><label className="text-sm" key={key}>{label}
          <input className={input} name={key} defaultValue={row[key]??""} maxLength={max} required={required} autoFocus={i===0}/></label>)}
        <label className="text-sm">Tipo<select className={input} name="kind" defaultValue={row.kind}>
          {Object.entries(areaKinds).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
        <label className="text-sm">Ordem<input className={input} type="number" name="sort_order" min="0" max="9999" defaultValue={row.sort_order} required/></label>
        <label className="text-sm sm:col-span-2">Introdução SEO<textarea className={input} name="seo_intro" rows={3} maxLength={2000} defaultValue={row.seo_intro??""}/></label>
        {reviewLinks&&<label className="text-sm sm:col-span-2">Link Google para pedir avaliação (opcional)
          <input className={input} type="url" name="google_review_url" defaultValue={row.google_review_url??""}
            maxLength={310} placeholder="https://g.page/r/…/review"/>
        </label>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={row.active}/>Ativo</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="featured" defaultChecked={row.featured}/>Destaque</label>
      </fieldset>
      {error&&<p className="text-sm" role="alert">{error}</p>}
      <div className="flex gap-2"><button className={green} disabled={busy}>{busy?"Salvando…":"Salvar local"}</button>
        <button type="button" className={button} onClick={close} disabled={busy}>Cancelar</button></div>
    </form>
  </ActionDialog>;
}

function ReviewDialog({row,close}){
  const url=reviewLink(row.google_review_url);
  const [notice,setNotice]=useState("");
  const image=useRef(null);
  async function copy(){
    try{await navigator.clipboard.writeText(url);setNotice("Link copiado.");}
    catch{setNotice("Não foi possível copiar automaticamente. Selecione o link abaixo.");}
  }
  function download(){
    if(!image.current)return;
    const svg=new XMLSerializer().serializeToString(image.current);
    const file=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=file;link.download="qr-avaliacao-"+row.slug+".svg";
    link.click();setTimeout(()=>URL.revokeObjectURL(file),1000);
  }
  if(!url)return null;
  return <ActionDialog title={"Avaliações: "+row.name} description="QR gerado no navegador. Abrir o link leva ao Google e não registra uma avaliação." onDismiss={close}>
    <div className="space-y-3">
      <QRCodeSVG ref={image} value={url} title="QR do link de avaliação do Google deste local" size={192} marginSize={4}
        className="mx-auto h-auto max-w-full"/>
      <label className="text-sm">Link direto<input readOnly value={url} className={input}/></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={copy}>Copiar link</button>
        <button type="button" className={button} onClick={download}>Baixar QR</button>
        <a className={button} href={url} target="_blank" rel="noopener noreferrer">Abrir no Google</a>
      </div>
      {notice&&<p role="status" className="text-sm">{notice}</p>}
    </div>
  </ActionDialog>;
}
