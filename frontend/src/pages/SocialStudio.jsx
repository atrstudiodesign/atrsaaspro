import { SocialOperations } from "@/features/social-ops/SocialOperations";
import { useEffect, useRef, useState } from "react";
import { Plus, Save, Trash2, RefreshCw, ExternalLink, Sparkles, WandSparkles, ClipboardList, CheckCircle2, Clock3, Columns3, PlusCircle } from "lucide-react";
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
 const [postForm,setPostForm]=useState({title:"",channel:"instagram",format:"post",production_text:"",caption:"",scheduled_at:"",notes:""});
 const [editPost,setEditPost]=useState(null);
 const [postBusy,setPostBusy]=useState(false);
 const [boardError,setBoardError]=useState(false),[listError,setListError]=useState(false);
 const [creatingBatch,setCreatingBatch]=useState(false);
 const batchLock=useRef(false);
 const batchRequests=useRef(new Map());
 const activeWorkspace=useRef("");
 const boardRequest=useRef(0);
 const statuses=[["idea","Ideias"],["draft","Rascunho"],["review","Revisão"],["revision","Ajustes"],["approved","Aprovado"],["scheduled","Agendado"],["cancelled","Cancelado"]];
 const allowedNext={idea:["draft","cancelled"],draft:["review","cancelled"],review:["approved","revision","cancelled"],revision:["draft","review","cancelled"],approved:["scheduled","revision","cancelled"],scheduled:["approved","cancelled"],cancelled:["idea"]};
 const fetchBoard=async(id)=>{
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
 };
 const savePost=async(e)=>{e.preventDefault();if(!selected)return;setPostBusy(true);try{const payload={title:postForm.title,channel:postForm.channel,format:postForm.format,production_text:postForm.production_text,caption:postForm.caption,notes:postForm.notes};if(postForm.scheduled_at)payload.scheduled_at=new Date(postForm.scheduled_at).toISOString();const path="/social-studio?id="+encodeURIComponent(selected)+"&resource=posts"+(editPost?"&post_id="+encodeURIComponent(editPost.id):"");const {data}=editPost?await http.put(path,payload):await http.post(path,payload);if(data.audit_warning)toast.error(data.audit_warning);else toast.success(editPost?"Conteúdo atualizado.":"Conteúdo adicionado ao quadro.");setEditPost(null);setPostForm({title:"",channel:"instagram",format:"post",production_text:"",caption:"",scheduled_at:"",notes:""});await fetchBoard(selected);}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao salvar o conteúdo."));}finally{setPostBusy(false);}};
 const changePostStatus=async(post,status)=>{setPostBusy(true);try{const path="/social-studio?id="+encodeURIComponent(selected)+"&resource=posts&post_id="+encodeURIComponent(post.id);const {data}=await http.put(path,{status,...(status==="scheduled"&&post.scheduled_at?{scheduled_at:post.scheduled_at}:{})});if(data.audit_warning)toast.error(data.audit_warning);else toast.success("Etapa atualizada.");await fetchBoard(selected);}catch(e){toast.error(apiError(e.response?.data?.error,"Transição não realizada."));}finally{setPostBusy(false);}};
 const editExistingPost=post=>{setEditPost(post);setPostForm({title:post.title,channel:post.channel,format:post.format,production_text:post.production_text,caption:post.caption,notes:post.notes,scheduled_at:post.scheduled_at?new Date(post.scheduled_at).toISOString().slice(0,16):""});};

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
 const acceptDraft=()=>{if(!draft.trim())return;const key=draftOutputKey[draftAction]||"planning";updateOutput(key,draft);setDraft("");toast.info("Rascunho inserido no formulário. Clique em Salvar no banco para persistir.");};

 const load=async()=>{setLoading(true);setListError(false);try{const {data}=await http.get("/social-studio");setItems(Array.isArray(data?.items)?data.items:[]);}catch(e){setListError(true);toast.error(apiError(e.response?.data?.error,"Falha ao consultar o Social Studio."));}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const open=(item)=>{const changed=activeWorkspace.current!==(item?.id||"");activeWorkspace.current=item?.id||"";setPosts([]);setUsage([]);setSelected(item?.id||"");fetchBoard(item?.id||"");if(changed){setEditPost(null);setPostForm({title:"",channel:"instagram",format:"post",production_text:"",caption:"",scheduled_at:"",notes:""});setDraft("");setDraftAction("");}setForm(item?{...empty(),...item,deliverables:item.deliverables||{}}:empty());};
 const update=(key,value)=>setForm(f=>({...f,[key]:value}));
 const updateOutput=(key,value)=>setForm(f=>({...f,deliverables:{...f.deliverables,[key]:value}}));
 const save=async(e)=>{e.preventDefault();if(!form.client_name.trim())return toast.error("Informe o cliente.");setBusy(true);try{const body={client_name:form.client_name,instagram_url:form.instagram_url,briefing:form.briefing,knowledge_base:form.knowledge_base,drive_url:form.drive_url,competitor_notes:form.competitor_notes,meeting_notes:form.meeting_notes,deliverables:form.deliverables};const {data}=selected?await http.put("/social-studio?id="+encodeURIComponent(selected),body):await http.post("/social-studio",body);await load();open(data.item);toast.success("Dados salvos no banco.");}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao salvar."));}finally{setBusy(false);}};
 const remove=async()=>{if(!selected||!window.confirm("Excluir este espaço de trabalho e seus conteúdos?"))return;setBusy(true);try{await http.delete("/social-studio?id="+encodeURIComponent(selected));open(null);await load();toast.success("Registro excluído.");}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao excluir."));}finally{setBusy(false);}};
 return <div className="rise social-studio-page space-y-6" data-testid="social-studio-page">
  <header className="flex flex-wrap items-center justify-between gap-4">
   <div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Super Admin · Serviços comercializáveis</p><h1 className="mt-2 text-3xl font-bold">Social Studio</h1><p className="text-sm text-muted-foreground">Produção orientada por briefing, marca e contexto de cada cliente. Nenhum conteúdo é publicado automaticamente.</p></div>
   <div className="flex gap-2"><button type="button" onClick={()=>open(null)} disabled={busy||postBusy} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground"><Plus size={16}/> Novo cliente</button><button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2"><RefreshCw size={16}/> Atualizar</button></div>
  </header>
  <SocialOperations items={items} selected={selected} onSelect={id=>open(items.find(item=>item.id===id))} listLoading={loading} switchingDisabled={busy||postBusy} listError={listError} boardLoading={boardLoading} boardError={boardError} posts={posts} usage={usage} statuses={statuses}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

  <section className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
   <aside className="social-studio-workspace rounded-xl border bg-card p-3"><h2 className="mb-3 text-sm font-semibold">Clientes ({items.length})</h2><div className="space-y-2">{items.map(item=><button type="button" key={item.id} onClick={()=>open(item)} disabled={busy||postBusy} className={`w-full rounded-lg border p-3 text-left text-sm ${selected===item.id?"border-primary bg-primary/10":"border-border"}`}><strong className="block">{item.client_name}</strong><span className="text-xs text-muted-foreground">{new Date(item.updated_at).toLocaleDateString("pt-BR")}</span></button>)}{!items.length&&<p className="text-xs text-muted-foreground">{loading?"Carregando…":"Nenhum cliente cadastrado."}</p>}</div></aside>
   <div className="min-w-0 space-y-6">
   <form onSubmit={save} className="social-studio-workspace space-y-6 rounded-xl border bg-card p-5">
    <div><label className="mb-2 block text-sm font-semibold">Nome do cliente</label><input required maxLength={140} value={form.client_name} onChange={e=>update("client_name",e.target.value)} className={fieldCls} placeholder="Nome da empresa"/></div>
    <div><h2 className="mb-1 text-lg font-bold">O que a agência já sabe</h2><p className="mb-4 text-xs text-muted-foreground">Seis fontes reais de contexto, preenchidas manualmente. URLs não significam que a plataforma importou dados externos.</p><div className="grid gap-4 md:grid-cols-2">{sources.map(([key,label,type])=><label key={key} className="block"><span className="mb-2 block text-sm font-medium">{label}</span>{type==="textarea"?<textarea rows={4} maxLength={15000} value={form[key]||""} onChange={e=>update(key,e.target.value)} className={fieldCls}/>:<div className="flex gap-2"><input type="url" value={form[key]||""} onChange={e=>update(key,e.target.value)} className={fieldCls} placeholder="https://"/>{form[key]&&<a href={form[key]} target="_blank" rel="noopener noreferrer" aria-label={"Abrir "+label} className="rounded-lg border p-3"><ExternalLink size={16}/></a>}</div>}</label>)}</div></div>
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
    <div className="flex flex-wrap items-center justify-between gap-3"><button disabled={busy} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground"><Save size={16}/>{busy?"Salvando…":"Salvar no banco"}</button>{selected&&<button type="button" disabled={busy} onClick={remove} className="inline-flex items-center gap-2 rounded-lg border border-destructive/40 px-4 py-2 text-destructive"><Trash2 size={16}/> Excluir</button>}</div>
   </form>
    <section id="social-editorial-board" className="social-studio-workspace space-y-5 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs uppercase tracking-wider text-primary">Operação da agência</p><h2 className="flex items-center gap-2 text-xl font-bold"><Columns3 size={20}/> Quadro editorial e calendário</h2><p className="mt-1 text-xs text-muted-foreground">Crie posts por cliente, mova por etapas e agende datas. Agendado não significa publicado; canais externos exigem autorização própria.</p></div><button type="button" disabled={!selected||boardLoading} onClick={()=>fetchBoard(selected)} className="rounded-lg border px-3 py-2 text-xs">Atualizar quadro</button></div>
      {selected && boardLoading && <p role="status" className="text-sm text-muted-foreground">Carregando quadro editorial…</p>}
      {selected && boardError && <p role="status" className="text-sm text-destructive">Não foi possível consultar o quadro. Use Atualizar quadro para tentar novamente.</p>}
      {selected?<div className="space-y-5">
       <form onSubmit={savePost} className="grid gap-3 rounded-xl border bg-background p-4 md:grid-cols-3">
        <h3 className="md:col-span-3 flex items-center gap-2 font-bold"><PlusCircle size={17}/>{editPost?"Editar conteúdo":"Novo conteúdo editorial"}</h3>
        <label className="md:col-span-3"><span className="text-xs">Título</span><input required minLength={2} maxLength={200} value={postForm.title} onChange={e=>setPostForm(p=>({...p,title:e.target.value}))} className={fieldCls}/></label>
        <label><span className="text-xs">Canal</span><select className={fieldCls} value={postForm.channel} onChange={e=>setPostForm(p=>({...p,channel:e.target.value}))}>{["instagram","facebook","tiktok","linkedin","google_business"].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
        <label><span className="text-xs">Formato</span><select className={fieldCls} value={postForm.format} onChange={e=>setPostForm(p=>({...p,format:e.target.value}))}>{["post","reel","carousel","story","video"].map(x=><option value={x} key={x}>{x}</option>)}</select></label>
        <label><span className="text-xs">Data de publicação proposta</span><input className={fieldCls} type="datetime-local" value={postForm.scheduled_at} onChange={e=>setPostForm(p=>({...p,scheduled_at:e.target.value}))}/></label>
        <label className="md:col-span-3"><span className="text-xs">Roteiro / texto de produção</span><textarea className={fieldCls} rows={3} maxLength={30000} value={postForm.production_text} onChange={e=>setPostForm(p=>({...p,production_text:e.target.value}))}/></label>
        <label className="md:col-span-3"><span className="text-xs">Legenda final</span><textarea className={fieldCls} rows={3} maxLength={30000} value={postForm.caption} onChange={e=>setPostForm(p=>({...p,caption:e.target.value}))}/></label>
        <div className="md:col-span-3 flex gap-2"><button disabled={postBusy} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" type="submit">{postBusy?"Salvando…":editPost?"Salvar edição":"Adicionar ao quadro"}</button>{editPost&&<button type="button" className="rounded-lg border px-4 py-2" onClick={()=>{setEditPost(null);setPostForm({title:"",channel:"instagram",format:"post",production_text:"",caption:"",notes:"",scheduled_at:""});}}>Cancelar edição</button>}</div>
       </form>
       <div className="flex snap-x gap-3 overflow-x-auto pb-4">{statuses.map(([status,label])=><div key={status} className="min-w-[240px] max-w-[280px] flex-1 snap-start rounded-xl border bg-background p-3"><div className="mb-3 flex justify-between text-xs font-bold"><span>{label}</span><span>{posts.filter(p=>p.status===status).length}</span></div><div className="space-y-2">{posts.filter(p=>p.status===status).map(p=><div className="rounded-lg border bg-card p-3" key={p.id}><p className="text-sm font-semibold">{p.title}</p><p className="mt-1 text-xs text-muted-foreground">{p.channel} · {p.format}</p>{p.scheduled_at&&<p className="mt-1 text-xs text-muted-foreground"><Clock3 size={12} className="mr-1 inline"/>{new Date(p.scheduled_at).toLocaleString("pt-BR")}</p>}<button type="button" className="mt-3 rounded border px-2 py-1 text-xs" onClick={()=>editExistingPost(p)}>Editar</button><div className="mt-2 flex flex-wrap gap-1">{(allowedNext[status]||[]).map(next=><button key={next} type="button" disabled={postBusy} className="rounded border border-primary/30 px-2 py-1 text-[10px] text-primary" onClick={()=>changePostStatus(p,next)}>{statuses.find(s=>s[0]===next)?.[1]}</button>)}</div></div>)}{!posts.some(p=>p.status===status)&&<p className="text-xs text-muted-foreground">Sem conteúdos</p>}</div></div>)}</div>
       <section className="rounded-xl border bg-background p-4"><h3 className="font-semibold">Consumo de IA registrado</h3><p className="mt-1 text-xs text-muted-foreground">Tokens informados pelo provedor. Valores financeiros não são estimados sem tabela de preços validada.</p><p className="mt-3 text-sm">{usage.length} geração(ões) registradas · {usage.reduce((sum,u)=>sum+(u.input_tokens||0)+(u.output_tokens||0),0).toLocaleString("pt-BR")} tokens contabilizados</p></section>
      </div>:<p className="rounded-xl border p-5 text-sm text-muted-foreground">Selecione ou cadastre um cliente para abrir seu quadro editorial.</p>}
    </section>
   </div>
  </section>
 </div>;
}
