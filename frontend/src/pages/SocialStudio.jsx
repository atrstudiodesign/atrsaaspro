import { useEffect, useState } from "react";
import { Plus, Save, Trash2, RefreshCw, ExternalLink, Sparkles, WandSparkles, CalendarDays, ClipboardList, CheckCircle2 } from "lucide-react";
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
 const [items,setItems]=useState([]),[selected,setSelected]=useState(""),[form,setForm]=useState(empty()),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [generation,setGeneration]=useState({action:"planning",month:new Date().toISOString().slice(0,7),count:8,subject:""});
 const [draft,setDraft]=useState(""),[generating,setGenerating]=useState(false),[draftAction,setDraftAction]=useState("");
 const draftOutputKey={planning:"planning",captions:"captions",profile:"planning",reels:"reels",cards:"cards"};
 const generate=async()=>{if(!selected)return toast.error("Cadastre e salve o cliente primeiro.");if(generating)return;setGenerating(true);setDraft("");try{const {data}=await http.post("/social-studio?id="+encodeURIComponent(selected)+"&action=generate",generation,{timeout:55000});if(!data?.draft)throw new Error("A IA não retornou conteúdo.");setDraft(data.draft);setDraftAction(generation.action);toast.success("Rascunho gerado. Revise antes de salvar.");}catch(e){toast.error(apiError(e.response?.data?.error||e.message,"Não foi possível gerar o conteúdo."));}finally{setGenerating(false);}};
 const acceptDraft=()=>{if(!draft.trim())return;const key=draftOutputKey[draftAction]||"planning";updateOutput(key,draft);setDraft("");toast.info("Rascunho inserido no formulário. Clique em Salvar no banco para persistir.");};

 const load=async()=>{setLoading(true);try{const {data}=await http.get("/social-studio");setItems(Array.isArray(data?.items)?data.items:[]);}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao consultar o Social Studio."));}finally{setLoading(false);}};
 useEffect(()=>{if(permitted)load();else setLoading(false);},[permitted]);
 const open=(item)=>{setSelected(item?.id||"");setDraft("");setDraftAction("");setForm(item?{...empty(),...item,deliverables:item.deliverables||{}}:empty());};
 const update=(key,value)=>setForm(f=>({...f,[key]:value}));
 const updateOutput=(key,value)=>setForm(f=>({...f,deliverables:{...f.deliverables,[key]:value}}));
 const save=async(e)=>{e.preventDefault();if(!form.client_name.trim())return toast.error("Informe o cliente.");setBusy(true);try{const body={client_name:form.client_name,instagram_url:form.instagram_url,briefing:form.briefing,knowledge_base:form.knowledge_base,drive_url:form.drive_url,competitor_notes:form.competitor_notes,meeting_notes:form.meeting_notes,deliverables:form.deliverables};const {data}=selected?await http.put("/social-studio?id="+encodeURIComponent(selected),body):await http.post("/social-studio",body);await load();open(data.item);toast.success("Dados salvos no banco.");}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao salvar."));}finally{setBusy(false);}};
 const remove=async()=>{if(!selected||!window.confirm("Excluir este espaço de trabalho e seus conteúdos?"))return;setBusy(true);try{await http.delete("/social-studio?id="+encodeURIComponent(selected));open(null);await load();toast.success("Registro excluído.");}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao excluir."));}finally{setBusy(false);}};
 if(!permitted)return <p className="p-8 text-sm text-destructive">Acesso exclusivo do Super Admin ATR Studio.</p>;
 return <div className="rise space-y-6" data-testid="social-studio-page">
  <header className="flex flex-wrap items-center justify-between gap-4">
   <div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Super Admin · Serviços comercializáveis</p><h1 className="mt-2 text-3xl font-bold">Social Studio</h1><p className="text-sm text-muted-foreground">Produção orientada por briefing, marca e contexto de cada cliente. Nenhum conteúdo é publicado automaticamente.</p></div>
   <div className="flex gap-2"><button type="button" onClick={()=>open(null)} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground"><Plus size={16}/> Novo cliente</button><button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2"><RefreshCw size={16}/> Atualizar</button></div>
  </header>
  <section className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
   <aside className="rounded-xl border bg-card p-3"><h2 className="mb-3 text-sm font-semibold">Clientes ({items.length})</h2><div className="space-y-2">{items.map(item=><button type="button" key={item.id} onClick={()=>open(item)} className={`w-full rounded-lg border p-3 text-left text-sm ${selected===item.id?"border-primary bg-primary/10":"border-border"}`}><strong className="block">{item.client_name}</strong><span className="text-xs text-muted-foreground">{new Date(item.updated_at).toLocaleDateString("pt-BR")}</span></button>)}{!items.length&&<p className="text-xs text-muted-foreground">{loading?"Carregando…":"Nenhum cliente cadastrado."}</p>}</div></aside>
   <form onSubmit={save} className="space-y-6 rounded-xl border bg-card p-5">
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
      <div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" disabled={!selected||generating||busy} onClick={generate} className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:opacity-40"><Sparkles size={17}/>{generating?"Gerando conteúdo…":"Gerar rascunho com IA"}</button><span className="text-xs text-muted-foreground">Sem publicação automática · conteúdo sujeito à aprovação</span></div>
      {draft&&<div className="mt-5 rounded-xl border border-primary/30 bg-card p-4"><div className="mb-3 flex items-center justify-between gap-3"><h3 className="flex items-center gap-2 text-sm font-semibold"><ClipboardList size={16}/> Prévia gerada — não salva</h3><span className="text-xs text-primary">Revisão obrigatória</span></div><textarea aria-label="Editar rascunho gerado" className={fieldCls} rows={15} value={draft} onChange={e=>setDraft(e.target.value)}/><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={acceptDraft} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"><CheckCircle2 size={16}/> Aprovar para edição e salvamento</button><button type="button" onClick={()=>setDraft("")} className="rounded-lg border px-4 py-2 text-sm">Descartar rascunho</button></div></div>}
    </section>
    <div><h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><Sparkles size={18}/> Entregáveis</h2><p className="mb-4 text-xs text-muted-foreground">Campos editáveis para preparar e revisar entregas. A geração de textos com Gemini está disponível acima. Artes visuais e publicação automática ainda dependem de integrações adicionais.</p><div className="space-y-3">{outputs.map(([key,label])=><label key={key} className="block rounded-lg border p-3"><span className="mb-2 block text-sm font-semibold">{label}</span><textarea rows={3} maxLength={30000} value={form.deliverables?.[key]||""} onChange={e=>updateOutput(key,e.target.value)} className={fieldCls} placeholder="Conteúdo em elaboração…"/></label>)}</div></div>
    <div className="flex flex-wrap items-center justify-between gap-3"><button disabled={busy} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground"><Save size={16}/>{busy?"Salvando…":"Salvar no banco"}</button>{selected&&<button type="button" disabled={busy} onClick={remove} className="inline-flex items-center gap-2 rounded-lg border border-destructive/40 px-4 py-2 text-destructive"><Trash2 size={16}/> Excluir</button>}</div>
   </form>
  </section>
 </div>;
}
