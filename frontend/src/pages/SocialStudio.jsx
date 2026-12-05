import { flushSync } from "react-dom";
import { SocialOperations, ArtworkAction } from "@/features/social-ops/SocialOperations";
import { SocialChannel, channelLabels } from "@/features/social-ops/SocialChannel";
import { ArtworkDialog } from "@/features/social-ops/ArtworkDialog";
import { artworkUrl, readArtwork, writeArtwork } from "@/features/social-ops/artwork.mjs";
import { ActionDialog } from "@/features/google-actions/ActionDialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Save, Trash2, RefreshCw, ExternalLink, Sparkles, WandSparkles, ClipboardList, CheckCircle2, Columns3 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { http, apiError } from "@/lib/api";
const sources=[
 ["instagram_url","Instagram do cliente","url"],["briefing","Briefing e ficha","textarea"],
 ["knowledge_base","Base de conhecimento da agência","textarea"],["drive_url","Arquivos de marca no Drive","url"],
 ["competitor_notes","O que os concorrentes publicam","textarea"],["meeting_notes","Anotações das reuniões","textarea"]
];
const outputs=[
 ["planning","Planejamento do mês"],["reels","Roteiros de reels e carrosséis"],
 ["captions","Legendas prontas para publicar"],["creative","Artes com identidade do cliente"],
 ["cards","Cards para o quadro de execução"]
];
const empty=()=>({client_name:"",instagram_url:"",briefing:"",knowledge_base:"",drive_url:"",competitor_notes:"",meeting_notes:"",deliverables:{}});
const blankPost=()=>({title:"",channel:"instagram",format:"post",production_text:"",caption:"",scheduled_at:"",notes:"",artwork:"",status:"idea"});
function dateInput(value) {
 const date=new Date(value);
 if(!value||!Number.isFinite(date.getTime()))return "";
 const local=new Date(date.getTime()-date.getTimezoneOffset()*60000);
 return local.toISOString().slice(0,16);
}
const fieldCls="w-full rounded-lg border border-border bg-background p-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40";
export default function SocialStudio(){
 const {user}=useAuth();
 const permitted=user?.is_super_admin===true&&String(user?.email||"").toLowerCase()==="tramposshop@gmail.com";
 if(!permitted)return <p className="p-8 text-sm text-destructive">Acesso exclusivo do Super Admin ATR Studio.</p>;
 return <SocialWorkspace key={JSON.stringify([user?.id,user?.tenant_id])}/>;
}

function SocialWorkspace(){
 const [items,setItems]=useState([]),[selected,setSelected]=useState(""),[form,setForm]=useState(empty()),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [generation,setGeneration]=useState({action:"planning",month:new Date().toISOString().slice(0,7),count:8,subject:""});
 const [draft,setDraft]=useState(""),[generating,setGenerating]=useState(false),[draftAction,setDraftAction]=useState("");
 const [posts,setPosts]=useState([]),[usage,setUsage]=useState([]),[boardLoading,setBoardLoading]=useState(false);
 const [postForm,setPostForm]=useState(blankPost);
 const [view,setView]=useState("overview");
 const screenTransition=useRef(null);
 const requestedView=useRef("overview");
 const navigate=(next)=>{
  if(next===requestedView.current)return;
  requestedView.current=next;
  if(screenTransition.current)screenTransition.current.skipTransition();
  if(!document.startViewTransition||!("types" in (window.ViewTransition?.prototype||{}))||window.matchMedia("(prefers-reduced-motion: reduce)").matches){
   setView(next);
   return;
  }
  const transition=document.startViewTransition({
   update:()=>{if(requestedView.current===next)flushSync(()=>setView(next));},
   types:["social-studio-screen"],
  });
  screenTransition.current=transition;
  const clear=()=>{if(screenTransition.current===transition)screenTransition.current=null;};
  transition.finished.then(clear,clear);
 };
 const [editorOpen,setEditorOpen]=useState(false);
 const [artworkPreview,setArtworkPreview]=useState(null);
 const artworkInput=useRef(null);
 const [boardError,setBoardError]=useState(false),[listError,setListError]=useState(false);
 const [editPost,setEditPost]=useState(null);
 const [postBusy,setPostBusy]=useState(false);
 const [creatingBatch,setCreatingBatch]=useState(false);
 const batchLock=useRef(false);
 const batchRequests=useRef(new Map());
 const activeWorkspace=useRef("");
 const boardRequest=useRef(0);
 const statuses=[["idea","Ideias"],["draft","Rascunho"],["review","Revisão"],["revision","Ajustes"],["approved","Aprovado"],["scheduled","Agendado"],["cancelled","Cancelado"]];
 const allowedNext={idea:["draft","cancelled"],draft:["review","cancelled"],review:["approved","revision","cancelled"],revision:["draft","review","cancelled"],approved:["scheduled","revision","cancelled"],scheduled:["approved","cancelled"],cancelled:["idea"]};
 const fetchBoard=useCallback(async(id)=>{
  const request=++boardRequest.current;
  setBoardError(false);
  if(!id){setPosts([]);setUsage([]);setBoardLoading(false);return;}
  setBoardLoading(true);
  try{
   const {data}=await http.get("/social-studio?id="+encodeURIComponent(id)+"&resource=posts");
   if(request===boardRequest.current){setPosts(data?.posts||[]);setUsage(data?.usage||[]);}
  }catch(e){
   if(request===boardRequest.current){setBoardError(true);toast.error(apiError(e.response?.data?.error,"Não foi possível carregar a produção."));}
  }finally{if(request===boardRequest.current)setBoardLoading(false);}
 },[]);
 const savePost=async(e)=>{
  e.preventDefault();
  if(!selected||postBusy)return;
  const workspace=selected;
  const link=postForm.artwork.trim() ? artworkUrl(postForm.artwork.trim()) : "";
  if(postForm.artwork.trim()&&!link)return toast.error("Informe um link HTTPS válido para a arte.");
  const notes=writeArtwork(postForm.notes,link);
  if(notes.length>2000)return toast.error("O link excede o espaço disponível no conteúdo. Use um link mais curto.");
  setPostBusy(true);
  try{
   const {status,scheduled_at,title,channel,format,production_text,caption}=postForm;
   const payload={title,channel,format,production_text,caption,notes,scheduled_at:scheduled_at?new Date(scheduled_at).toISOString():null,...(editPost?{status}: {})};
   const path="/social-studio?id="+encodeURIComponent(workspace)+"&resource=posts"+(editPost?"&post_id="+encodeURIComponent(editPost.id):"");
   const {data}=editPost?await http.put(path,payload):await http.post(path,payload);
   if(data.audit_warning)toast.error(data.audit_warning);
   else toast.success(editPost?"Conteúdo atualizado.":"Conteúdo adicionado ao quadro.");
   setEditorOpen(false);
   if(activeWorkspace.current===workspace)await fetchBoard(workspace);
  }catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao salvar o conteúdo."));}
  finally{setPostBusy(false);}
 };
 const editExistingPost=(post=null,suggestedStatus,focusArtwork=false)=>{
  artworkInput.current=focusArtwork;
  setEditPost(post);
  setPostForm(post?{...blankPost(),title:post.title,channel:post.channel,format:post.format,
   production_text:post.production_text||"",caption:post.caption||"",notes:post.notes||"",artwork:readArtwork(post.notes),
   scheduled_at:dateInput(post.scheduled_at),status:suggestedStatus||post.status}:blankPost());
  setEditorOpen(true);
 };

 const openArtwork=(post)=>{
  const url=readArtwork(post.notes);
  if(url)setArtworkPreview({title:post.title,url});
  else editExistingPost(post,undefined,true);
 };
 useEffect(()=>{
  if(editorOpen&&artworkInput.current)document.getElementById("social-artwork-link")?.focus();
 },[editorOpen]);

 const draftOutputKey={planning:"planning",captions:"captions",profile:"planning",reels:"reels",cards:"cards"};
 const generate=async()=>{if(!selected)return toast.error("Cadastre e salve o cliente primeiro.");if(generating)return;setGenerating(true);setDraft("");try{const {data}=await http.post("/social-studio?id="+encodeURIComponent(selected)+"&action=generate",generation,{timeout:55000});if(!data?.draft)throw new Error("A IA não retornou conteúdo.");if(activeWorkspace.current!==selected)return;setDraft(data.draft);setDraftAction(generation.action);toast.success("Rascunho gerado. Revise antes de salvar.");}catch(e){toast.error(apiError(e.response?.data?.error||e.message,"Não foi possível gerar o conteúdo."));}finally{setGenerating(false);}};
 const createEditorialBatch=async()=>{
  if(!selected||batchLock.current||generating||busy)return;
  if(!generation.month){toast.error("Selecione o mês do lote.");return;}
  const workspace=selected;
  const {month,count,subject}=generation;
  const signature=JSON.stringify([workspace,month,count,subject]);
  const requestId=batchRequests.current.get(signature)||crypto.randomUUID();
  batchRequests.current.set(signature,requestId);
  batchLock.current=true;
  setCreatingBatch(true);
  try{
   const {data}=await http.post("/social-studio?id="+encodeURIComponent(workspace)+"&action=generate",
    {action:"editorial_batch",month,count,subject,request_id:requestId},{timeout:55000});
   if(!Number.isInteger(data?.created_count)||data.created_count<1)throw new Error("O lote não foi confirmado.");
   batchRequests.current.delete(signature);
   if(activeWorkspace.current===workspace)await fetchBoard(workspace);
   if(data.audit_warning)toast.error(data.audit_warning);
   else toast.success(`${data.created_count} ideias no quadro de ${form.client_name}.`);
  }catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível confirmar o lote. Tente novamente com os mesmos dados."));}
  finally{batchLock.current=false;setCreatingBatch(false);}
 };
 const acceptDraft=()=>{if(!draft.trim())return;const key=draftOutputKey[draftAction]||"planning";updateOutput(key,draft);setDraft("");toast.info("Rascunho inserido no formulário. Clique em Salvar entregáveis para guardar.");};

 const open=useCallback((item)=>{activeWorkspace.current=item?.id||"";setPosts([]);setUsage([]);setSelected(item?.id||"");fetchBoard(item?.id||"");setEditPost(null);setArtworkPreview(null);setDraft("");setDraftAction("");setForm(item?{...empty(),...item,deliverables:item.deliverables||{}}:empty());},[fetchBoard]);
 const load=useCallback(async(initial=false)=>{setLoading(true);setListError(false);try{const {data}=await http.get("/social-studio");const next=Array.isArray(data?.items)?data.items:[];setItems(next);if(initial&&!activeWorkspace.current&&next.length)open(next[0]);}catch(e){setListError(true);toast.error(apiError(e.response?.data?.error,"Falha ao consultar o Social Studio."));}finally{setLoading(false);}},[open]);
 useEffect(()=>{load(true);},[load]);
 const update=(key,value)=>setForm(f=>({...f,[key]:value}));
 const updateOutput=(key,value)=>setForm(f=>({...f,deliverables:{...f.deliverables,[key]:value}}));
 const save=async(e)=>{e.preventDefault();if(!form.client_name.trim())return toast.error("Informe o cliente.");setBusy(true);try{const body={client_name:form.client_name,instagram_url:form.instagram_url,briefing:form.briefing,knowledge_base:form.knowledge_base,drive_url:form.drive_url,competitor_notes:form.competitor_notes,meeting_notes:form.meeting_notes,deliverables:form.deliverables};const {data}=selected?await http.put("/social-studio?id="+encodeURIComponent(selected),body):await http.post("/social-studio",body);await load();open(data.item);toast.success("Dados salvos no banco.");}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao salvar."));}finally{setBusy(false);}};
 const remove=async()=>{if(!selected||!window.confirm("Excluir este espaço de trabalho e seus conteúdos?"))return;setBusy(true);try{await http.delete("/social-studio?id="+encodeURIComponent(selected));open(null);navigate("context");await load();toast.success("Registro excluído.");}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao excluir."));}finally{setBusy(false);}};
 const workspaceBusy=busy||generating||creatingBatch||postBusy;
 const tabs=[["overview","Visão geral"],["board","Quadro"],["calendar","Calendário"],["production","Produção"],["context","Contexto do cliente"]];
 const calendar=posts.filter(post=>post.scheduled_at&&post.status!=="cancelled").sort((a,b)=>a.scheduled_at.localeCompare(b.scheduled_at));
 return <div className="social-studio-motion space-y-3" data-testid="social-studio-page">
  <header className="flex flex-wrap items-end justify-between gap-3">
   <div><h1 className="text-2xl font-bold">Social Studio</h1><p className="text-xs text-muted-foreground">Central editorial · planejamento, produção e revisão por cliente</p></div>
   <div className="flex flex-wrap items-end gap-2">
    <label className="text-xs text-muted-foreground">Cliente
      <select aria-label="Cliente" disabled={workspaceBusy||loading||listError} value={selected} onChange={e=>open(items.find(item=>item.id===e.target.value))} className="ml-2 rounded-md border border-border bg-card px-2 py-2 text-sm text-foreground">
        <option value="">Selecione um cliente</option>{items.map(item=><option key={item.id} value={item.id}>{item.client_name}</option>)}
      </select>
    </label>
    <button type="button" disabled={workspaceBusy} onClick={()=>{open(null);navigate("context");}} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs"><Plus size={14}/> Novo cliente</button>
    <button type="button" disabled={!selected||workspaceBusy} onClick={()=>editExistingPost()} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"><Plus size={14}/> Novo conteúdo</button>
    <button type="button" aria-label="Atualizar" disabled={loading||boardLoading||workspaceBusy} onClick={()=>{load();if(selected)fetchBoard(selected);}} className="rounded-lg border border-border p-2"><RefreshCw size={15}/></button>
   </div>
  </header>
  <nav className="social-studio-tabs flex flex-wrap gap-1" aria-label="Seções do Social Studio">
    {tabs.map(([id,label])=><button key={id} type="button" aria-current={view===id?"page":undefined} className={`rounded-md border px-3 py-2 text-xs ${view===id?"border-primary/50 bg-primary/10 text-primary":"border-border bg-card text-muted-foreground"}`} onClick={()=>navigate(id)}>{label}</button>)}
  </nav>
  <div className="social-studio-screen" key={view}>
  {view==="overview"&&(selected?<SocialOperations key={selected} posts={posts} statuses={statuses} loading={boardLoading} error={boardError} clientName={form.client_name} onEdit={editExistingPost} onArtwork={openArtwork}/>:<p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">{loading?"Carregando clientes…":listError?"Não foi possível carregar a lista de clientes. Use Atualizar para tentar novamente.":"Selecione ou cadastre um cliente para abrir a central editorial."}</p>)}
  {view==="board"&&<section className="social-studio-view space-y-2"><h2 className="font-semibold">Quadro editorial</h2>{!selected?<p className="text-sm text-muted-foreground">Selecione um cliente.</p>:boardLoading||boardError?<p role="status">{boardLoading?"Carregando quadro…":"Não foi possível carregar o quadro."}</p>:<div className="flex snap-x gap-3 overflow-x-auto pb-3">
    {statuses.map(([id,label])=><section className="social-studio-surface min-w-[195px] flex-1 rounded-lg border border-border bg-card p-3" key={id}><h3 className="mb-2 text-xs font-semibold">{label} · {posts.filter(post=>post.status===id).length}</h3>
      {posts.filter(post=>post.status===id).map(post=><article key={post.id} className="social-studio-item mb-2 rounded-md border border-border bg-background p-2 text-xs"><button type="button" className="mb-1 block w-full text-left font-semibold" onClick={()=>editExistingPost(post)}>{post.title}</button><div className="mb-2 flex flex-wrap items-center gap-2"><SocialChannel channel={post.channel}/><span>{post.format}</span></div><ArtworkAction post={post} onArtwork={openArtwork}/></article>)}
    </section>)}
  </div>}</section>}
  {view==="calendar"&&<section className="social-studio-view social-studio-surface rounded-lg border border-border bg-card p-4">
    <h2 className="font-semibold">Calendário editorial</h2><p className="text-xs text-muted-foreground">Datas planejadas para publicação manual.</p>
    {boardLoading||boardError?<p role="status">{boardLoading?"Carregando calendário…":"Não foi possível carregar o calendário."}</p>:calendar.length?<ul className="mt-3 space-y-2">{calendar.map(post=><li key={post.id} className="social-studio-item flex flex-wrap items-center gap-2 rounded-md border border-border p-2"><button type="button" className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 text-left text-xs" onClick={()=>editExistingPost(post)}><span>{post.title}</span><SocialChannel channel={post.channel}/><time dateTime={post.scheduled_at}>{new Date(post.scheduled_at).toLocaleString("pt-BR")}</time></button><ArtworkAction post={post} onArtwork={openArtwork}/></li>)}</ul>:<p className="mt-3 text-sm text-muted-foreground">Nenhum conteúdo com data planejada.</p>}
  </section>}
  {view==="context"&&<form onSubmit={save} className="social-studio-view social-studio-surface space-y-5 rounded-xl border bg-card p-5">
    <div><label className="mb-2 block text-sm font-semibold">Nome do cliente</label><input required maxLength={140} value={form.client_name} onChange={e=>update("client_name",e.target.value)} className={fieldCls} placeholder="Nome da empresa"/></div>
    <div><h2 className="mb-1 text-lg font-bold">O que a agência já sabe</h2><p className="mb-4 text-xs text-muted-foreground">Seis fontes reais de contexto, preenchidas manualmente. URLs não significam que a plataforma importou dados externos.</p><div className="grid gap-4 md:grid-cols-2">{sources.map(([key,label,type])=><label key={key} className="block"><span className="mb-2 block text-sm font-medium">{label}</span>{type==="textarea"?<textarea rows={4} maxLength={15000} value={form[key]||""} onChange={e=>update(key,e.target.value)} className={fieldCls}/>:<div className="flex gap-2"><input type="url" value={form[key]||""} onChange={e=>update(key,e.target.value)} className={fieldCls} placeholder="https://"/>{form[key]&&<a href={form[key]} target="_blank" rel="noopener noreferrer" aria-label={"Abrir "+label} className="rounded-lg border p-3"><ExternalLink size={16}/></a>}</div>}</label>)}</div></div>
    <div className="flex flex-wrap items-center justify-between gap-3"><button disabled={busy} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground"><Save size={16}/>{busy?"Salvando…":"Salvar no banco"}</button>{selected&&<button type="button" disabled={busy} onClick={remove} className="inline-flex items-center gap-2 rounded-lg border border-destructive/40 px-4 py-2 text-destructive"><Trash2 size={16}/> Excluir</button>}</div>
  </form>}
  {view==="production"&&<form onSubmit={save} className="social-studio-view social-studio-surface space-y-5 rounded-xl border bg-card p-5">
    <section className="rounded-2xl border border-primary/30 bg-primary/[0.04] p-5" aria-label="Gerador de conteúdo com IA">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary"><WandSparkles size={15}/> IA real · Gemini</p><h2 className="mt-2 text-2xl font-bold">Modo de produção editorial</h2><p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">Gera conteúdo a partir do briefing, das notas e dos materiais descritos. Não importa automaticamente publicações do Instagram ou arquivos do Drive. A geração utiliza sua chave Gemini e pode gerar custos no provedor.</p></div><span className="rounded-lg border border-primary/30 px-3 py-1.5 text-xs text-primary">{selected?"Cliente selecionado":"Salve o cliente para habilitar"}</span></div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <label><span className="mb-1 block text-xs font-semibold">Operação</span><select className={fieldCls} value={generation.action} onChange={e=>setGeneration(g=>({...g,action:e.target.value}))}><option value="planning">Planejamento do mês</option><option value="profile">Análise do perfil informado</option><option value="captions">3 versões de legendas</option><option value="reels">Roteiros e carrosséis</option><option value="cards">Cards de execução</option></select></label>
        <label><span className="mb-1 block text-xs font-semibold">Mês de referência</span><input className={fieldCls} type="month" value={generation.month} onChange={e=>setGeneration(g=>({...g,month:e.target.value}))}/></label>
        <label><span className="mb-1 block text-xs font-semibold">Quantidade (planejamento)</span><select className={fieldCls} value={generation.count} onChange={e=>setGeneration(g=>({...g,count:Number(e.target.value)}))}>{[4,6,8,10,12].map(n=><option value={n} key={n}>{n} conteúdos</option>)}</select></label>
        <label><span className="mb-1 block text-xs font-semibold">Tema / campanha (opcional)</span><input className={fieldCls} value={generation.subject} maxLength={1600} onChange={e=>setGeneration(g=>({...g,subject:e.target.value}))} placeholder="Ex.: lançamento, Black Friday"/></label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" disabled={!selected||generating||busy||creatingBatch} onClick={generate} className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:opacity-40"><Sparkles size={17}/>{generating?"Gerando conteúdo…":"Gerar rascunho com IA"}</button><span className="text-xs text-muted-foreground">Sem publicação automática · conteúdo sujeito à aprovação</span></div>
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <button type="button" disabled={!selected||creatingBatch||generating||busy} onClick={createEditorialBatch} className="inline-flex items-center gap-2 rounded-lg border border-primary/40 px-4 py-2 text-sm font-semibold text-primary disabled:opacity-40">
          <Columns3 size={16} aria-hidden="true"/>{creatingBatch?"Criando ideias…":"Gerar lote de ideias no quadro"}
        </button>
        <p className="text-xs text-muted-foreground">Usa o briefing salvo, o mês e a quantidade selecionados. As peças entram como ideias para revisão.</p>
      </div>
      {draft&&<div className="mt-5 rounded-xl border border-primary/30 bg-card p-4"><div className="mb-3 flex items-center justify-between gap-3"><h3 className="flex items-center gap-2 text-sm font-semibold"><ClipboardList size={16}/> Prévia gerada — não salva</h3><span className="text-xs text-primary">Revisão obrigatória</span></div><textarea aria-label="Editar rascunho gerado" className={fieldCls} rows={15} value={draft} onChange={e=>setDraft(e.target.value)}/><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={acceptDraft} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"><CheckCircle2 size={16}/> Aprovar para edição e salvamento</button><button type="button" onClick={()=>setDraft("")} className="rounded-lg border px-4 py-2 text-sm">Descartar rascunho</button></div></div>}
    </section>
    <div><h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><Sparkles size={18}/> Entregáveis</h2><p className="mb-4 text-xs text-muted-foreground">Campos editáveis para preparar e revisar entregas. A geração de textos com Gemini está disponível acima. Artes visuais e publicação automática ainda dependem de integrações adicionais.</p><div className="space-y-3">{outputs.map(([key,label])=><label key={key} className="block rounded-lg border p-3"><span className="mb-2 block text-sm font-semibold">{label}</span><textarea rows={3} maxLength={30000} value={form.deliverables?.[key]||""} onChange={e=>updateOutput(key,e.target.value)} className={fieldCls} placeholder="Conteúdo em elaboração…"/></label>)}</div></div>
    <section className="rounded-xl border bg-background p-4"><h3 className="font-semibold">Consumo de IA registrado</h3><p className="mt-2 text-sm">{usage.length} geração(ões) registradas · {usage.reduce((sum,u)=>sum+(u.input_tokens||0)+(u.output_tokens||0),0).toLocaleString("pt-BR")} tokens contabilizados</p></section>
    <button disabled={busy||!selected} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Save size={16}/>{busy?"Salvando…":"Salvar entregáveis"}</button>
  </form>}
  </div>
  {artworkPreview&&<ArtworkDialog {...artworkPreview} onDismiss={()=>setArtworkPreview(null)}/>}
  {editorOpen&&<ActionDialog wide animateExit className="social-dialog" title={editPost?"Editar conteúdo":"Novo conteúdo editorial"} onDismiss={()=>setEditorOpen(false)} busy={postBusy}>
       <form onSubmit={savePost} className="grid gap-3 md:grid-cols-2">
        <label className="md:col-span-2"><span className="text-xs">Título</span><input required minLength={2} maxLength={200} value={postForm.title} onChange={e=>setPostForm(p=>({...p,title:e.target.value}))} className={fieldCls}/></label>
        <label><span className="text-xs">Canal · <SocialChannel channel={postForm.channel}/></span><select className={fieldCls} value={postForm.channel} onChange={e=>setPostForm(p=>({...p,channel:e.target.value}))}>{Object.entries(channelLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <label><span className="text-xs">Formato</span><select className={fieldCls} value={postForm.format} onChange={e=>setPostForm(p=>({...p,format:e.target.value}))}>{["post","reel","carousel","story","video"].map(x=><option value={x} key={x}>{x}</option>)}</select></label>
        <label><span className="text-xs">Data de publicação proposta</span><input className={fieldCls} type="datetime-local" required={postForm.status==="scheduled"} value={postForm.scheduled_at} onChange={e=>setPostForm(p=>({...p,scheduled_at:e.target.value}))}/></label>
        <label className="md:col-span-2"><span className="text-xs">Roteiro / texto de produção</span><textarea className={fieldCls} rows={3} maxLength={30000} value={postForm.production_text} onChange={e=>setPostForm(p=>({...p,production_text:e.target.value}))}/></label>
        <label className="md:col-span-2"><span className="text-xs">Legenda final</span><textarea className={fieldCls} rows={3} maxLength={30000} value={postForm.caption} onChange={e=>setPostForm(p=>({...p,caption:e.target.value}))}/></label>
        <label className="md:col-span-2"><span className="text-xs">Link da arte</span><input id="social-artwork-link" type="url" maxLength={1970} placeholder="https://" className={fieldCls} value={postForm.artwork} onChange={e=>setPostForm(p=>({...p,artwork:e.target.value}))}/><small className="text-xs text-muted-foreground">Cole o link de uma imagem, vídeo ou arquivo compartilhado.</small></label>
        {editPost&&<label><span className="text-xs">Etapa</span><select aria-label="Etapa" className={fieldCls} value={postForm.status} onChange={e=>setPostForm(p=>({...p,status:e.target.value}))}>{[editPost.status,...(allowedNext[editPost.status]||[])].map(status=><option key={status} value={status}>{statuses.find(s=>s[0]===status)?.[1]||status}</option>)}</select></label>}
        <button disabled={postBusy} className="md:col-span-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" type="submit">{postBusy?"Salvando…":editPost?"Salvar edição":"Adicionar ao quadro"}</button>
       </form>
  </ActionDialog>}
 </div>;
}
