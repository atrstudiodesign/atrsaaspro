import { commercialReviewQueue, describeHunterSearch, hunterSearchError } from "@/features/lead-hunter/overview-model.mjs";
import LeadHunterOverview from "@/features/lead-hunter/LeadHunterOverview";
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Target, ShieldCheck, Building2, Plus, ExternalLink, RefreshCw, Archive, CheckCircle2, FileSignature, Radar, MessageCircle, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { http, requestError } from '@/lib/api';
import { PageHeader, Field, Modal, inputCls } from '@/components/ui-kit';
import useLeadHunterAccess from '@/hooks/useLeadHunterAccess';
import HunterConnections from '@/components/HunterConnections';
import HunterAudit from '@/components/HunterAudit';
import HunterLeadMap from '@/components/HunterLeadMap';

const STATUS = { found: 'Empresa encontrada', contacted: 'Contato registrado', qualifying: 'Em qualificação', qualified: 'Interesse confirmado', handed_off: 'Encaminhado ao comercial', discarded: 'Descartado' };
const BUTTON = 'inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40';
const emptyManual = { name: '', city: '', address: '', phone: '', email: '', website: '', source_url: '', tax_id: '' };
const QUALITY = {pending:'Pendente de validação',verified:'Identidade corroborada',conflict:'Conflito nos dados',unverified:'Dados não corroborados'};
const stamp = value => value ? new Date(value).toLocaleString('pt-BR') : 'Não informado';
function SourceLink({ url, children }) {
  if (!/^https?:\/\//i.test(String(url || ''))) return <span className="text-muted-foreground">Não localizado</span>;
  return <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-primary underline">{children}<ExternalLink size={12}/></a>;
}

export default function LeadHunter() {
  const access = useLeadHunterAccess();
  if (access.loading) return <p role="status" className="p-8 text-sm">Verificando acesso ao caçador…</p>;
  if (!access.allowed) return <div role="alert" className="rounded-xl border border-border p-6"><h1 className="font-semibold">Acesso exclusivo do super admin da ATR Studio</h1><p className="mt-2 text-sm text-muted-foreground">{access.error || 'Este módulo não está disponível para este perfil.'}</p></div>;
  return <HunterWorkspace/>;
}

function HunterWorkspace() {
  const [catalog, setCatalog] = useState(null), [rows, setRows] = useState([]), [mapRows,setMapRows]=useState([]), [mapTruncated,setMapTruncated]=useState(false), [hasMore, setHasMore] = useState(false);
  const [productCode, setProductCode] = useState(''), [niche, setNiche] = useState(''), [region, setRegion] = useState(''), [radiusKm,setRadiusKm]=useState(0);
  const [status, setStatus] = useState(''), [archived, setArchived] = useState(false), [page, setPage] = useState(0);
  const [commercialSort, setCommercialSort] = useState('default');
  const [query, setQuery] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const [selected, setSelected] = useState(null), [manualOpen, setManualOpen] = useState(false), [manual, setManual] = useState(emptyManual);
  const [catalogOpen, setCatalogOpen] = useState(false), [newProduct, setNewProduct] = useState({ code: '', name: '', niches: '' });
  const [searchResult, setSearchResult] = useState(null);
  const [cursor, setCursor] = useState(null), [searchCenter,setSearchCenter]=useState(null);
  const [places,setPlaces]=useState([]),[placesContext,setPlacesContext]=useState(null);
  const [connectionsOpen,setConnectionsOpen]=useState(false),[selectedIds,setSelectedIds]=useState([]),[quality,setQuality]=useState('');
  const [listState,setListState] = useState("loading");
  const [revision, setRevision] = useState(0), requestId = useRef({ value: 0 });
  const product = catalog?.products.find(p => p.code === productCode);
  const load = useCallback(async () => {
    const currentRequest = ++requestId.current.value;
    setListState("loading");
    const params = new URLSearchParams({ page: String(page), archived: String(archived) });
    if (productCode) params.set('product', productCode);
    if (status) params.set('status', status);
    if (quality) params.set('quality',quality);
    setError('');
    try {
      const mapParams = new URLSearchParams({ archived: String(archived) });
      if (productCode) mapParams.set('product', productCode);
      if (status) mapParams.set('status', status);
      if (quality) mapParams.set('quality',quality);
      const [{data},{data:mapData}] = await Promise.all([http.get(`/hunter/prospects?${params}`),http.get(`/hunter/prospects/map?${mapParams}`)]);
      if (!Array.isArray(data?.results) || !Array.isArray(mapData?.results)) throw new Error("A lista de leads não pôde ser confirmada.");
      if (currentRequest === requestId.current.value) { setListState("ready"); setRows(data.results); setHasMore(data.has_more); setMapRows(mapData.results || []); setMapTruncated(mapData.truncated===true); }
    }
    catch (e) { if (currentRequest === requestId.current.value) { setListState("error"); setRows([]); setMapRows([]); setMapTruncated(false); setHasMore(false); setError(requestError(e)); } }
  }, [page, archived, productCode, status,quality]);
  useEffect(() => {
    let active = true;
    http.get('/hunter/overview').then(({ data }) => { if (active) setCatalog(data); }).catch(e => { if (active) setError(requestError(e)); });
    return () => { active = false; };
  }, []);
  useEffect(() => { const sequence = requestId.current; load(); return () => { sequence.value++; }; }, [load, revision]);
  useEffect(()=>{setSelectedIds([]);},[page,archived,productCode,status,quality]);
  useEffect(()=>{setPlaces([]);setPlacesContext(null);setSearchCenter(null);setSearchResult(null);},[productCode,niche,region,radiusKm]);
  const chooseProduct = p => { setProductCode(p.code); setNiche(p.niches[0]); setCursor(null); setPage(0); };
  async function search(next = false) {
    if (!product || !niche || !region.trim()) { toast.error('Selecione produto, nicho e região.'); return; }
    setBusy('search'); setError(''); setSearchResult(null);
    if (!next) { setPlaces([]); setPlacesContext(null); setCursor(null); }
    try {
      const { data } = await http.post('/hunter/search', { product_code: productCode, niche, region, radius_km:radiusKm, ...(next && cursor?.value ? { cursor: cursor.value, center:searchCenter } : {}) }, { timeout: 270000 });
      setCursor({ value: data.next_cursor, productCode, niche, region, radiusKm });
      setSearchCenter(data.center || null);
      setPlaces(data.candidates || []);setPlacesContext({productCode,niche,region,radiusKm});
      setSearchResult(describeHunterSearch(data, catalog.connections?.search_provider));
      setStatus(''); setArchived(false); setPage(0); setRevision(n => n + 1);
    } catch (e) {
      setSearchResult({ outcome: 'error', title: hunterSearchError(e.response?.status, e.response?.data?.code), message: requestError(e) });
    } finally { setBusy(''); }
  }
  async function inspectPlace(place){if(busy||!placesContext)return;if(!window.confirm('Consultar o site desta empresa? Uma chamada Google é contabilizada e pode ser cobrada. Somente os dados verificáveis do site independente serão salvos.'))return;setBusy('inspect');setError('');try{const {data}=await http.post('/hunter/places/inspect',{place_id:place.place_id,product_code:placesContext.productCode,niche:placesContext.niche,region:placesContext.region},{timeout:180000});setRevision(n=>n+1);toast.success('Empresa cadastrada a partir de dados publicados no próprio site.');if(data.results?.[0])setSelected(data.results[0]);}catch(e){setError(requestError(e));}finally{setBusy('');}}
  async function saveManual(e) {
    e.preventDefault(); setBusy('manual');
    try {
      const {data}=await http.post('/hunter/prospects', { ...manual, product_code: productCode, niche },{timeout:150000});
      if(data.audit_error)toast.warning(data.audit_error);
      setManualOpen(false); setManual(emptyManual); setStatus(''); setArchived(false); setPage(0); setRevision(n => n + 1); toast.success('Empresa registrada com fonte.');
    } catch (e) { toast.error(requestError(e)); } finally { setBusy(''); }
  }
  function toggleSelected(id){if(selectedIds.includes(id))setSelectedIds(ids=>ids.filter(x=>x!==id));else if(selectedIds.length>=5)toast.error('Selecione até cinco empresas.');else setSelectedIds(ids=>[...ids,id]);}
  async function batchAudit(useAi){if(busy)return;setBusy('batch');try{const{data}=await http.post('/hunter/audits/batch',{ids:selectedIds,use_ai:useAi},{timeout:240000});await load();setSelectedIds([]);const failed=data.results.filter(r=>r.state==='failed');if(failed.length)toast.warning(`${failed.length} auditoria(s) não concluíram. Confira as fichas.`);else toast.success('Lote auditado. Consulte as evidências em cada ficha.');}catch(e){toast.error(requestError(e));}finally{setBusy('');}}
  async function addProduct(e) {
    e.preventDefault(); setBusy('catalog');
    try {
      const item = { code: newProduct.code, name: newProduct.name, niches: newProduct.niches.split('\n').map(n => n.trim()).filter(Boolean) };
      const { data } = await http.put('/hunter/catalog', { products: [...catalog.products, item] });
      setCatalog(c => ({ ...c, products: data.products })); setCatalogOpen(false); setNewProduct({ code: '', name: '', niches: '' }); chooseProduct(item);
    } catch (e) { toast.error(requestError(e)); } finally { setBusy(''); }
  }
  const visible = rows.filter(r => !query || [r.name, r.city, r.niche, r.phone].join(' ').toLowerCase().includes(query.toLowerCase()));
  if (commercialSort === 'opportunities') visible.sort((a,b) => (Array.isArray(b.extras) ? b.extras.length : 0) - (Array.isArray(a.extras) ? a.extras.length : 0));
  if (commercialSort === 'readiness') visible.sort((a,b) => commercialReadiness(b) - commercialReadiness(a));
  const review = listState === 'ready' ? commercialReviewQueue(visible) : [];
  const moreSearch = cursor?.value && cursor.productCode === productCode && cursor.niche === niche && cursor.region === region && cursor.radiusKm === radiusKm;
  return <div className="rise space-y-5" data-testid="lead-hunter-page">
    <PageHeader title="Caçador de leads" subtitle="Selecione a solução ATR, o nicho e o raio. O sistema localiza empresas reais, valida sinais públicos e prioriza oportunidades comerciais sem inventar intenção de compra." action={<div className="flex flex-wrap gap-2"><button onClick={()=>setConnectionsOpen(true)} className={BUTTON}>Busca e IA · conexões</button><span className="inline-flex items-center gap-2 rounded-md border border-primary/30 px-3 py-2 text-xs text-primary"><ShieldCheck size={15}/> Exclusivo ATR Studio</span></div>}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

    {error && <div role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm">{error}</div>}
    {!catalog && !error && <p role="status">Carregando produtos…</p>}
    {catalog && <>
      <div className="musi-split musi-hunter-config" data-testid="musi-hunter-search"><section aria-label="Produtos" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {catalog.products.map(p => <button key={p.code} disabled={!!busy} onClick={() => chooseProduct(p)} aria-pressed={productCode === p.code} className={`rounded-xl border p-4 text-left ${productCode === p.code ? 'border-primary bg-primary/10' : 'border-border bg-card hover:border-primary/50'}`}><Target size={18} className="mb-2 text-primary"/><strong>{p.name}</strong><p className="mt-1 text-xs text-muted-foreground">{p.niches.join(' · ')}</p></button>)}
        <button onClick={() => setCatalogOpen(true)} className="rounded-xl border border-dashed border-border p-4 text-left text-sm"><Plus size={18} className="mb-2"/>Adicionar produto e nichos</button>
      </section>
      <section id="cacador-busca" aria-label="Buscar empresas" className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">1 · Buscar empresas</h2><p className="text-xs text-muted-foreground">Escolha produto e nicho, informe a cidade e busque. Os indicadores e a lista ficam abaixo.</p>
        <div className="grid gap-3 md:grid-cols-3"><label className="text-xs">Nicho<select value={niche} onChange={e => { setNiche(e.target.value); setCursor(null); }} disabled={!product || !!busy} className={`${inputCls} mt-1 w-full`}><option value="">Selecione o produto acima</option>{product?.niches.map(n => <option key={n}>{n}</option>)}</select></label><label className="text-xs">Cidade, bairro ou região<input value={region} onChange={e => { setRegion(e.target.value); setCursor(null); }} placeholder="Ex.: Itaim Paulista, São Paulo" maxLength={160} className={`${inputCls} mt-1 w-full`}/></label><div className="flex items-end gap-2"><button disabled={!!busy || !catalog.provider_configured || !product || !region.trim()} onClick={() => search(false)} className={`${BUTTON} bg-primary text-primary-foreground`}><Search size={15}/>{busy === 'search' ? 'Localizando e analisando…' : 'Buscar clientes potenciais'}</button>{moreSearch && <button disabled={!!busy} onClick={() => search(true)} className={BUTTON}>Mais resultados</button>}</div></div>{(!!busy||!catalog.provider_configured||!product||!region.trim())&&<p role="status" className="text-xs text-amber-600 dark:text-amber-300">Para buscar falta: {[!!busy&&"aguardar a operação atual",!catalog.provider_configured&&"conectar a busca em Busca e IA",!product&&"selecionar um produto acima",product&&!niche&&"selecionar o nicho",!region.trim()&&"informar cidade, bairro ou região"].filter(Boolean).join(" · ")}.</p>}
        <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold">Raio de alcance</span>{[[0,'Cidade toda'],[5,'5 km'],[10,'10 km'],[25,'25 km'],[50,'50 km']].map(([value,label])=><button type="button" key={value} disabled={!!busy} onClick={()=>{setRadiusKm(value);setCursor(null);}} aria-pressed={radiusKm===value} className={`${BUTTON} ${radiusKm===value?'border-primary bg-primary/10 text-primary':''}`}>{label}</button>)}</div>
        {!catalog.provider_configured && <p role="status" className="rounded-md border border-amber-500/30 p-3 text-xs text-amber-500">Conecte a busca web e a IA no painel de conexões. A validação de fontes, CNPJ e contatos pode ser executada nas fichas existentes, sem IA.</p>}
        <div className="flex flex-wrap items-center gap-2 text-xs"><span>Fonte: {catalog.connections?.search_provider || "não configurada"} · IA: {catalog.connections?.free_mode ? "desativada no modo gratuito" : catalog.connections?.ai_ready ? (catalog.connections.auto_ai ? "configurada · automática" : "configurada · sob demanda") : "não configurada"}</span><button type="button" onClick={()=>setConnectionsOpen(true)} className={BUTTON}>Configurar e testar conexões</button></div>{product&&niche&&<div className="rounded-md border border-primary/20 bg-primary/5 p-3 text-xs"><strong>Público-alvo:</strong> {niche} · <strong>Solução ATR:</strong> {product.name} · <strong>Raio:</strong> {radiusKm ? radiusKm+" km" : "cidade/região"}</div>}<p className="text-xs text-muted-foreground">Limite: {catalog.daily_search_limit} consultas/dia. O score é prioridade de prospecção baseada em sinais públicos, não probabilidade de compra. Site não localizado precisa de verificação antes da oferta.</p>
      </section></div>
    <LeadHunterOverview rows={visible} status={STATUS} quality={QUALITY} loading={listState === "loading"} loaded={listState === "ready"} page={page}/>
      {searchResult && <section className="space-y-2 rounded-xl border border-border bg-card p-4 text-sm" aria-label="Resultado da última consulta" role={searchResult.outcome === 'error' ? 'alert' : 'status'}>
        <h2 className="font-semibold">{searchResult.outcome === 'error' ? searchResult.title : searchResult.outcome === 'empty' ? 'Nenhuma empresa aproveitável nesta consulta' : 'Resultado da consulta'}</h2>
        {searchResult.outcome === 'error' ? <p>{searchResult.message}</p> : <>
          <p className="text-xs">Fonte: {searchResult.source} · {searchResult.linked} {searchResult.linked === 1 ? 'ficha localizada ou atualizada' : 'fichas localizadas ou atualizadas'}{searchResult.candidates > 0 && ` · ${searchResult.candidates} candidatos do Maps para revisão`}</p>
          {searchResult.previouslySaved !== null && searchResult.linked > 0 && <p className="text-xs">{searchResult.previouslySaved} dessas fichas já existiam antes da importação.</p>}
          {searchResult.excluded > 0 && <p className="text-xs">{searchResult.excluded} entradas não atenderam aos critérios ou não tinham fonte suficiente.</p>}
          {searchResult.auditsPending > 0 && <p className="text-xs">{searchResult.auditsPending} fichas ficaram fora da auditoria automática desta consulta.</p>}
          {searchResult.auditsFailed > 0 && <p className="text-xs">{searchResult.auditsFailed} auditorias falharam. Confira as fichas antes de avançar.</p>}
          {searchResult.fallback && <p className="text-xs text-amber-500">Google Places indisponível. Foi usada a busca web; o raio exato não é garantido.</p>}
          {searchResult.outcome === 'empty' && <p className="text-xs text-muted-foreground">Revise o nicho ou informe cidade e UF. Sem resultados não significa que não há empresas na região.</p>}
        </>}
      </section>}
      {!!places.length&&<section aria-label="Resultados Google Places" className="space-y-3 rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">Resultados de busca · Google Maps</h2><p className="text-xs font-medium text-primary">{radiusKm ? `Empresas confirmadas dentro de até ${radiusKm} km do centro geocodificado de ${region}` : `Empresas em toda a área consultada de ${region}`}</p><p className="text-xs text-muted-foreground">Lista temporária da consulta Google Maps, na ordem retornada. Nenhuma empresa é cadastrada ou auditada automaticamente. A ausência de site requer confirmação em fonte independente.</p><div className="grid gap-3 md:grid-cols-2">{places.map(p=><article key={p.place_id} className="space-y-2 rounded border border-border p-3 text-sm"><strong>{p.name}</strong>{p.potential_score!=null&&<p className="text-xs font-semibold text-primary">Potencial de prospecção: {p.potential_score}/100 · {p.potential_level}</p>}<p className="text-xs">{p.address}</p><p className="text-xs">{p.business_status==='CLOSED_PERMANENTLY'?'Fechado permanentemente':p.business_status==='CLOSED_TEMPORARILY'?'Fechado temporariamente':'Situação conforme cadastro Google'}{p.distance_km!=null?` · ${p.distance_km} km do centro`:''}</p>{p.phone&&<p className="text-xs">Telefone público: {p.phone}</p>}{p.rating!=null&&<p className="text-xs">Google Maps: {Number(p.rating).toFixed(1)} · {p.review_count || 0} avaliações</p>}{p.primary_type&&<p className="text-xs text-muted-foreground">Categoria Google: {String(p.primary_type).replaceAll('_',' ')}</p>}{p.temperature&&<p className="text-xs font-medium">Temperatura de prospecção: {p.temperature}</p>}{!!p.potential_services?.length&&<div className="flex flex-wrap gap-1">{p.potential_services.map(code=><span key={code} className="rounded bg-secondary px-2 py-1 text-[11px]">{catalog.extras?.find(x=>x.code===code)?.name || code}</span>)}</div>}{!!p.potential_reasons?.length&&<div className="space-y-1 text-xs text-muted-foreground">{p.potential_reasons.slice(0,3).map((reason,i)=><p key={i}>• {reason}</p>)}</div>}{p.analysis_error&&<p className="text-xs text-amber-500">Análise automática incompleta: {p.analysis_error}</p>}<div className="flex flex-wrap gap-3 text-xs"><SourceLink url={p.maps_url}>Consultar no Google Maps</SourceLink><SourceLink url={p.website}>Site informado</SourceLink></div>{p.attributions?.map((a,i)=><p className="text-xs" key={i}><SourceLink url={a.providerUri}>{a.provider}</SourceLink></p>)}<button disabled={!!busy||!p.website||p.business_status==='CLOSED_PERMANENTLY'} onClick={()=>inspectPlace(p)} className={BUTTON}>{busy==='inspect'?'Conferindo…':'Validar site e cadastrar'}</button>{!p.website&&<p className="text-xs text-muted-foreground">Site não informado no Google. Verificar antes de oferecer criação de site como extra.</p>}</article>)}</div><p className="text-xs font-medium">Google Maps</p></section>}
      <div className="flex flex-wrap items-center gap-2"><label className="min-w-[180px] flex-1"><span className="sr-only">Buscar nesta página</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar nas empresas desta página" className={`${inputCls} w-full`}/></label><select aria-label="Ordenação comercial nesta página" value={commercialSort} onChange={e=>setCommercialSort(e.target.value)} className={inputCls}><option value="default">Ordem original</option><option value="readiness">Prontidão comercial</option><option value="opportunities">Extras registrados</option></select><select aria-label="Situação do lead" value={status} onChange={e => { setStatus(e.target.value); setPage(0); }} className={inputCls}><option value="">Todas as situações</option>{Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><select aria-label="Qualidade dos dados" className={inputCls} value={quality} onChange={e=>{setQuality(e.target.value);setPage(0);}}><option value="">Toda qualidade de dados</option>{Object.entries(QUALITY).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={archived} onChange={e => { setArchived(e.target.checked); setPage(0); }}/>Arquivados</label><button onClick={load} className={BUTTON}><RefreshCw size={14}/>Atualizar</button><button disabled={!product || !!busy} title={!product?"Selecione um produto na busca acima":""} onClick={() => { setManual({ ...emptyManual, city: region }); setManualOpen(true); }} className={BUTTON}><Plus size={14}/>Cadastrar com fonte</button>{!product&&<span className="text-xs text-muted-foreground">Selecione um produto para cadastrar com fonte.</span>}</div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3"><span className="text-xs">{selectedIds.length} empresa(s) selecionada(s)</span><button disabled={!!busy||!selectedIds.length} title={!selectedIds.length?"Selecione ao menos uma empresa na lista":""} onClick={()=>batchAudit(false)} className={BUTTON}>{busy==='batch'?'Auditando lote…':'Validar fontes do lote'}</button><button disabled={!!busy||!selectedIds.length||selectedIds.length>3||!catalog.connections?.ai_ready} title={!selectedIds.length?"Selecione empresas na lista":selectedIds.length>3?"Selecione no máximo 3 empresas":!catalog.connections?.ai_ready?"IA não configurada em Busca e IA":""} onClick={()=>batchAudit(true)} className={BUTTON}>Auditar lote com IA (até 3)</button>{!catalog.connections?.ai_ready&&<span className="text-xs text-muted-foreground">Auditoria com IA indisponível: IA não configurada.</span>}<button disabled={!selectedIds.length||!!busy} onClick={()=>setSelectedIds([])} className={BUTTON}>Limpar seleção</button></div>
      <section aria-label="Fila de revisão comercial" className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Fila de revisão comercial</h2>
        <p className="text-xs text-muted-foreground">Sugestões para as fichas desta página. Nada é enviado ou encaminhado automaticamente por esta fila.</p>
        {listState === 'ready' && (review.length ? <ul className="grid gap-2 md:grid-cols-2">{review.slice(0, 6).map(({ row, action }) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm">
          <div><strong>{row.name}</strong><p className="text-xs text-muted-foreground">{action}</p></div>
          <button type="button" className={BUTTON} onClick={() => setSelected(row)}>Revisar ficha</button>
        </li>)}</ul> : <p className="text-xs">Nenhuma ficha para revisar nesta seleção.</p>)}
      </section>
      <div className="musi-split musi-hunter-results" data-testid="musi-hunter-split"><div className="min-w-0"><HunterLeadMap rows={mapRows}/>{mapTruncated&&<p className="text-xs text-amber-500">Mapa limitado aos 1.000 leads georreferenciados mais recentes deste filtro.</p>}
      </div><section className="overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full min-w-[850px] text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground">{['Selecionar','Empresa / nicho','Contato comercial','Site','Oportunidade','Situação',''].map((h,i) => <th key={i} className="p-4">{h}</th>)}</tr></thead><tbody>{visible.map(r => <tr key={r.id} className="border-b border-border/60"><td className="p-4"><input type="checkbox" aria-label={`Selecionar ${r.name}`} checked={selectedIds.includes(r.id)} onChange={()=>toggleSelected(r.id)}/></td><td className="p-4"><strong>{r.name}</strong><p className="text-xs text-muted-foreground">{r.niche} · {r.city}</p><SourceLink url={r.source_url}>Fonte</SourceLink></td><td className="p-4 text-xs"><p>{r.phone || 'Telefone não localizado'}</p><p>{r.email || 'E-mail não localizado'}</p></td><td className="p-4 text-xs">{r.website ? <SourceLink url={r.website}>Abrir site</SourceLink> : 'Site não localizado'}</td><td className="p-4 text-xs"><p>{r.product_codes.map(code => catalog.products.find(p => p.code === code)?.name || code).join(', ')}</p><p className="mt-1 text-muted-foreground">{r.extras.length ? `${r.extras.length} extra(s) registrado(s)` : !r.website ? 'Avaliar criação de site' : 'Extras a avaliar'}</p>{Array.isArray(r.extras) && r.extras.length > 0 && <details className="mt-2"><summary className="cursor-pointer text-primary">Ver oportunidades registradas</summary><ul className="mt-1 space-y-2">{r.extras.map((extra,i)=><li key={extra.code || i}><strong>{catalog.extras.find(item=>item.code===extra.code)?.name || extra.code}</strong>{extra.reason && <p>{extra.reason}</p>}{extra.evidence_url && <SourceLink url={extra.evidence_url}>Evidência</SourceLink>}</li>)}</ul></details>}</td><td className="p-4 text-xs">{STATUS[r.status]}<p className={r.data_quality==="conflict"?"mt-1 text-destructive":"mt-1 text-primary"}>{QUALITY[r.data_quality || "pending"]}</p><p className="mt-1 text-muted-foreground">Prontidão {commercialReadiness(r)}/100 · critérios {r.qualification?.score || 0}/100</p></td><td className="p-4"><button onClick={() => setSelected(r)} className={BUTTON}>Abrir ficha</button></td></tr>)}{!visible.length && <tr><td colSpan={7} className="p-10 text-center text-muted-foreground"><Building2 size={24} className="mx-auto mb-3"/>Nenhuma empresa neste filtro. Selecione um produto e execute uma busca ou cadastre uma empresa com fonte.</td></tr>}</tbody></table></section>
      </div>
      <div className="flex items-center justify-between text-xs"><span>Página {page + 1} · até 50 empresas por página</span><div className="flex gap-2"><button disabled={!page} onClick={() => setPage(p => p - 1)} className={BUTTON}>Anterior</button><button disabled={!hasMore} onClick={() => setPage(p => p + 1)} className={BUTTON}>Próxima</button></div></div>
      <p className="text-xs text-muted-foreground">Automação de qualificação: {catalog.webhook_configured ? 'entrada assinada configurada' : 'aguardando conexão do atendimento'}. Mensagens exigem ação explícita e permissão de contato registrada.</p>
    </>}
    <Modal open={manualOpen} onClose={() => setManualOpen(false)} title={`Cadastrar empresa · ${product?.name || ''}`} onSubmit={saveManual} testId="hunter-manual"><Field label="Nome da empresa" span><input required maxLength={200} value={manual.name} onChange={e => setManual(m => ({ ...m, name: e.target.value }))} className={inputCls}/></Field>{[['tax_id','CNPJ (se disponível)'],['city','Cidade / região'],['address','Endereço'],['phone','Telefone comercial'],['email','E-mail comercial'],['website','Site'],['source_url','URL da fonte consultada']].map(([key,label]) => <Field key={key} label={label}><input required={key === 'source_url' || key === 'city'} type={key === 'email' ? 'email' : ['source_url','website'].includes(key) ? 'url' : 'text'} value={manual[key]} onChange={e => setManual(m => ({ ...m, [key]: e.target.value }))} className={inputCls}/></Field>)}{busy === 'manual' && <p role="status">Salvando…</p>}</Modal>
    <Modal open={catalogOpen} onClose={() => setCatalogOpen(false)} title="Adicionar produto e nichos" onSubmit={addProduct}><Field label="Código (letras minúsculas, números e hífen)"><input required pattern="[a-z0-9-]+" value={newProduct.code} onChange={e => setNewProduct(p => ({ ...p, code: e.target.value }))} className={inputCls}/></Field><Field label="Nome do produto"><input required value={newProduct.name} onChange={e => setNewProduct(p => ({ ...p, name: e.target.value }))} className={inputCls}/></Field><Field label="Nichos (um por linha)" span><textarea required rows={5} value={newProduct.niches} onChange={e => setNewProduct(p => ({ ...p, niches: e.target.value }))} className={inputCls}/></Field></Modal>
    {connectionsOpen&&<HunterConnections open onClose={()=>setConnectionsOpen(false)} onSaved={async()=>{const{data}=await http.get("/hunter/overview");setCatalog(data);}}/>}
    {selected && <ProspectDetails key={selected.id} prospect={selected} catalog={catalog} onClose={() => setSelected(null)} onSaved={async updated => { setSelected(updated); await load(); }}/ >}
  </div>;
}

function commercialReadiness(prospect) {
  const q = prospect?.qualification || {};
  return [
    prospect?.data_quality === 'verified' ? 30 : 0,
    q.need ? 15 : 0,
    q.timeframe ? 10 : 0,
    q.requested_action ? 20 : 0,
    q.product_fit === true ? 10 : 0,
    q.price_accepted === true ? 10 : 0,
    prospect?.contact_permission === 'granted' ? 5 : 0,
  ].reduce((sum, value) => sum + value, 0);
}

function proposalUrl(prospect) {
  const params = new URLSearchParams({ hunter: '1', client_name: prospect.name || '', title: `Proposta · ${prospect.name || 'Lead'}` });
  const opportunityId = prospect.opportunity_ids?.[0];
  if (opportunityId) params.set('opportunity_id', opportunityId);
  if (prospect.qualification?.need) params.set('scope', prospect.qualification.need);
  params.set('internal_notes', `Origem: Caçador ATR Studio · ficha ${prospect.id}. Fonte: ${prospect.source_url || 'não informada'}.`);
  return `/app/propostas?${params.toString()}`;
}

function ProspectDetails({ prospect, catalog, onClose, onSaved }) {
  const [form, setForm] = useState({ notes: prospect.notes, qualification: { ...prospect.qualification }, contact_permission: prospect.contact_permission, permission_evidence: prospect.permission_evidence, extras: prospect.extras });
  const [events, setEvents] = useState([]), [busy, setBusy] = useState(false), [historyError, setHistoryError] = useState('');
  const [waState,setWaState]=useState(null),[waMessage,setWaMessage]=useState(`Olá! Aqui é da ATR Studio. Estou entrando em contato sobre ${catalog.products.filter(p=>prospect.product_codes.includes(p.code)).map(p=>p.name).join(', ') || 'uma solução para sua operação'}. Posso te explicar rapidamente como funciona?`);
  const [emailSubject,setEmailSubject]=useState(`ATR Studio · ${catalog.products.filter(p=>prospect.product_codes.includes(p.code)).map(p=>p.name).join(', ') || 'solução para sua operação'}`),[emailMessage,setEmailMessage]=useState(`Olá, equipe da ${prospect.name}.\n\nSou da ATR Studio e identifiquei uma possível aderência entre a operação de vocês e ${catalog.products.filter(p=>prospect.product_codes.includes(p.code)).map(p=>p.name).join(', ') || 'uma de nossas soluções'}.\n\nSe fizer sentido, posso enviar uma apresentação objetiva ou marcar uma demonstração.\n\nSe preferirem não receber novos contatos comerciais, basta responder informando a recusa e registraremos o bloqueio.\n\nATR Studio`);
  const q = form.qualification, frozen = prospect.status === 'handed_off', readiness = commercialReadiness({ ...prospect, qualification: q, contact_permission: form.contact_permission });
  const setQ = (key, value) => setForm(f => ({ ...f, qualification: { ...f.qualification, [key]: value } }));
  const history = useCallback(() => http.get(`/hunter/prospects/${prospect.id}/events`).then(({ data }) => { setEvents(data); setHistoryError(''); }).catch(e => setHistoryError(requestError(e))), [prospect.id]);
  useEffect(() => { history(); }, [history]);
  useEffect(()=>{let active=true;http.get('/whatsapp/status').then(({data})=>{if(active)setWaState(data);}).catch(()=>{if(active)setWaState({status:'disconnected'});});return()=>{active=false;};},[]);
  async function save(e) {
    e.preventDefault(); if (busy) return; setBusy(true);
    try {
      const payload = frozen ? { notes: form.notes } : form;
      const { data } = await http.patch(`/hunter/prospects/${prospect.id}`, payload);
      await onSaved(data); await history(); toast.success('Ficha atualizada.');
    } catch (e) { toast.error(requestError(e)); } finally { setBusy(false); }
  }
  async function action(kind) {
    if (busy) return; setBusy(true);
    try {
      if (kind === 'archive') {
        await http.patch(`/hunter/prospects/${prospect.id}`, { archived: !prospect.archived });
      } else {
        await http.post(`/hunter/prospects/${prospect.id}/promote`, {});
        toast.success('Lead, oportunidades e acompanhamento registrados na ATR Studio.');
      }
      const { data } = await http.get(`/hunter/prospects/${prospect.id}`); await onSaved(data); await history();
    } catch (e) { toast.error(requestError(e)); } finally { setBusy(false); }
  }
  async function sendWhatsApp(){
    if(busy)return;
    if(prospect.status!=='handed_off'||prospect.contact_permission!=='granted'||!prospect.phone||waState?.status!=='connected'){toast.error('WhatsApp exige encaminhamento comercial, autorização registrada, telefone e conexão ativa.');return;}
    if(!waMessage.trim()){toast.error('Escreva a mensagem antes de enviar.');return;}
    setBusy(true);
    try{
      const {data}=await http.post('/whatsapp/send',{to:prospect.phone,body:waMessage.trim(),contact_name:prospect.name});
      await http.post(`/hunter/prospects/${prospect.id}/contact-event`,{channel:'whatsapp',provider_message_id:data.message_id,conversation_id:data.conversation_id});
      await history();
      toast.success('Mensagem aceita pela Meta e registrada no histórico.');
    }catch(e){toast.error(requestError(e));}finally{setBusy(false);}
  }
  async function sendEmail(){
    if(busy)return;
    if(prospect.status!=='handed_off'||prospect.contact_permission!=='granted'||!prospect.email||!catalog.connections?.email_ready){toast.error('E-mail exige encaminhamento comercial, autorização registrada, endereço e provedor configurado.');return;}
    if(!emailSubject.trim()||!emailMessage.trim()){toast.error('Preencha assunto e mensagem.');return;}
    setBusy(true);
    try{
      const {data}=await http.post(`/hunter/prospects/${prospect.id}/email-send`,{subject:emailSubject.trim(),message:emailMessage.trim()},{timeout:30000});
      await history();
      toast.success(`E-mail aceito pelo provedor e registrado. ID: ${data.message_id}`);
    }catch(e){toast.error(requestError(e));}finally{setBusy(false);}
  }
  return <Modal open onClose={onClose} title={prospect.name} onSubmit={save} testId="hunter-prospect-detail">
    <div className="col-span-full space-y-2 rounded-md border border-border p-3 text-xs"><p>{prospect.niche} · {prospect.city} · {prospect.address || 'Endereço não localizado'}</p><p>{prospect.phone || 'Telefone não localizado'} · {prospect.email || 'E-mail não localizado'}</p><p><SourceLink url={prospect.source_url}>Fonte dos dados</SourceLink> · Verificado em {stamp(prospect.checked_at)}</p><p>Site: <SourceLink url={prospect.website}>Abrir site</SourceLink></p><div className="flex flex-wrap items-center gap-2"><strong>{STATUS[prospect.status]}</strong><span className="inline-flex items-center gap-1 rounded border border-primary/25 px-2 py-1 text-primary"><Radar size={12}/> Prontidão comercial {readiness}/100</span></div><p>A prontidão mede evidências e avanço preenchidos; não estima probabilidade de compra nem receita.</p></div>
    <HunterAudit prospect={prospect} aiReady={catalog.connections?.ai_ready} onUpdated={async data=>{await onSaved(data);await history();}} onExtra={(o,report)=>{if(!form.extras.some(e=>e.code===o.code))setForm(f=>({...f,extras:[...f.extras,{code:o.code,reason:o.reason,evidence_url:report.evidence?.find(e=>e.id===o.evidence_ids?.[0])?.url || ''}]}));}}/>
    <Field label="Necessidade identificada" span><textarea disabled={frozen || busy} value={q.need || ''} onChange={e => setQ('need', e.target.value)} className={inputCls}/></Field><Field label="Prazo informado pelo contato"><input disabled={frozen || busy} value={q.timeframe || ''} onChange={e => setQ('timeframe', e.target.value)} className={inputCls}/></Field><Field label="Pedido explícito"><select disabled={frozen || busy} value={q.requested_action || ''} onChange={e => setQ('requested_action', e.target.value)} className={inputCls}><option value="">Ainda não pediu para avançar</option><option value="proposal">Solicitou proposta</option><option value="demo">Solicitou demonstração</option><option value="subscribe">Solicitou contratação</option></select></Field>
    <div className="col-span-full flex flex-wrap gap-4 text-xs"><label><input disabled={frozen || busy} type="checkbox" checked={q.product_fit === true} onChange={e => setQ('product_fit', e.target.checked)}/> Necessidade compatível com o produto</label><label><input disabled={frozen || busy} type="checkbox" checked={q.price_accepted === true} onChange={e => setQ('price_accepted', e.target.checked)}/> Preço apresentado e considerado viável</label></div>
    <Field label="Valor apresentado / aceito (R$)"><input disabled={frozen || busy} type="number" min="0" step="0.01" value={q.quoted_price || ''} onChange={e => setQ('quoted_price', e.target.value === '' ? '' : Number(e.target.value))} className={inputCls} placeholder="0,00"/></Field>
    <Field label="Evidência do interesse (resposta real, contexto ou referência)" span><textarea disabled={frozen || busy} rows={3} value={q.evidence || ''} onChange={e => setQ('evidence', e.target.value)} className={inputCls}/></Field>
    <Field label="Permissão para acompanhamento"><select disabled={frozen || busy} value={form.contact_permission} onChange={e => setForm(f => ({ ...f, contact_permission: e.target.value }))} className={inputCls}><option value="unknown">Não registrada</option><option value="granted">Autorizado</option><option value="denied">Recusado / não contatar</option></select></Field><Field label="Evidência da autorização ou recusa"><input disabled={frozen || busy} value={form.permission_evidence || ''} onChange={e => setForm(f => ({ ...f, permission_evidence: e.target.value }))} className={inputCls}/></Field>
    <div className="col-span-full space-y-3 rounded-md border border-border p-3"><h3 className="text-sm font-semibold">Serviços extras · oportunidades separadas</h3>{!prospect.website && <p className="text-xs text-amber-500">Site não localizado na fonte: verificar antes de oferecer criação de site.</p>}{catalog.extras.map(extra => { const selected = form.extras.find(e => e.code === extra.code); return <div key={extra.code} className="space-y-2"><label className="text-xs"><input type="checkbox" disabled={frozen || busy} checked={Boolean(selected)} onChange={e => setForm(f => ({ ...f, extras: e.target.checked ? [...f.extras, { code: extra.code, reason: '', evidence_url: '' }] : f.extras.filter(x => x.code !== extra.code) }))}/> {extra.name}</label>{selected && <div className="grid gap-2 sm:grid-cols-2"><input required disabled={frozen || busy} aria-label={`Motivo para ${extra.name}`} placeholder="Motivo verificado" value={selected.reason} onChange={e => setForm(f => ({ ...f, extras: f.extras.map(x => x.code === extra.code ? { ...x, reason: e.target.value } : x) }))} className={inputCls}/><input disabled={frozen || busy} type="url" aria-label={`Fonte para ${extra.name}`} placeholder="URL da evidência (se houver)" value={selected.evidence_url} onChange={e => setForm(f => ({ ...f, extras: f.extras.map(x => x.code === extra.code ? { ...x, evidence_url: e.target.value } : x) }))} className={inputCls}/></div>}</div>; })}<p className="text-xs text-muted-foreground">Os extras não são incluídos no preço do sistema. Valores são definidos na proposta.</p></div>
    <Field label="Observações internas" span><textarea disabled={busy} rows={3} value={form.notes || ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className={inputCls}/></Field>
    <section className="col-span-full space-y-3 rounded-md border border-emerald-500/25 bg-emerald-500/[0.03] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">Contato oficial · WhatsApp Cloud API</h3><p className="text-xs text-muted-foreground">Só registra envio depois que a Meta aceita a mensagem. Entrega e leitura continuam sendo atualizadas pelo webhook do módulo WhatsApp.</p></div><span className={`rounded border px-2 py-1 text-[11px] ${waState?.status==='connected'?'border-primary/30 text-primary':'border-amber-500/30 text-amber-500'}`}>{waState?.status==='connected'?'Conectado':'Não conectado'}</span></div>
      <textarea rows={4} disabled={busy||prospect.status!=='handed_off'||prospect.contact_permission!=='granted'} value={waMessage} onChange={e=>setWaMessage(e.target.value)} className={inputCls} placeholder="Mensagem comercial"/>
      <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={sendWhatsApp} disabled={busy||waState?.status!=='connected'||prospect.status!=='handed_off'||prospect.contact_permission!=='granted'||!prospect.phone||!waMessage.trim()} className={`${BUTTON} border-emerald-500/40 text-emerald-400`}><MessageCircle size={14}/> Enviar pelo WhatsApp oficial</button><Link to="/app/whatsapp" className={BUTTON}>Abrir central WhatsApp</Link>{prospect.contact_permission!=='granted'&&<span className="text-[11px] text-amber-500">Registre a autorização antes de habilitar o envio.</span>}</div>
    </section>
    <section className="col-span-full space-y-3 rounded-md border border-cyan-500/25 bg-cyan-500/[0.03] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">Contato oficial · E-mail</h3><p className="text-xs text-muted-foreground">Rascunho revisável. O histórico só recebe o evento depois da confirmação do provedor.</p></div><span className={`rounded border px-2 py-1 text-[11px] ${catalog.connections?.email_ready?'border-primary/30 text-primary':'border-amber-500/30 text-amber-500'}`}>{catalog.connections?.email_ready?'Resend configurado':'Configurar Resend'}</span></div>
      <input disabled={busy||prospect.status!=='handed_off'||prospect.contact_permission!=='granted'} value={emailSubject} onChange={e=>setEmailSubject(e.target.value)} className={inputCls} placeholder="Assunto"/>
      <textarea rows={7} disabled={busy||prospect.status!=='handed_off'||prospect.contact_permission!=='granted'} value={emailMessage} onChange={e=>setEmailMessage(e.target.value)} className={inputCls} placeholder="Mensagem comercial"/>
      <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={sendEmail} disabled={busy||!catalog.connections?.email_ready||prospect.status!=='handed_off'||prospect.contact_permission!=='granted'||!prospect.email||!emailSubject.trim()||!emailMessage.trim()} className={`${BUTTON} border-cyan-500/40 text-cyan-400`}><Mail size={14}/> Enviar e-mail pelo provedor</button><button type="button" onClick={()=>toast.info('Recusa de contato deve ser registrada em Permissão para acompanhamento = Recusado / não contatar.')} className={BUTTON}>Como registrar opt-out</button></div>
    </section>
    <div className="col-span-full flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => action('archive')} className={BUTTON}><Archive size={14}/>{prospect.archived ? 'Restaurar' : 'Arquivar'}</button><button type="button" disabled={busy || prospect.archived || !['qualified','handed_off'].includes(prospect.status) || prospect.contact_permission === 'denied' || (!frozen&&prospect.data_quality!=='verified')} onClick={() => action('promote')} className={`${BUTTON} border-primary/40 text-primary`}><CheckCircle2 size={14}/>{frozen ? 'Conferir encaminhamento' : 'Encaminhar ao CRM e follow-up'}</button>{frozen && <><Link to="/app/crm" className={BUTTON}>Abrir CRM</Link><Link to="/app/follow-up" className={BUTTON}>Abrir follow-up</Link><Link to={proposalUrl(prospect)} className={`${BUTTON} border-cyan-500/40 text-cyan-400`}><FileSignature size={14}/> Criar proposta</Link></>}</div>
    <div className="col-span-full space-y-2 border-t border-border pt-3"><h3 className="text-sm font-semibold">Histórico</h3>{historyError && <p role="alert" className="text-xs text-destructive">{historyError}</p>}{events.map(event => {const details=event.details || {},emailEvent=details.channel==='email'||details.provider==='resend',eventAt=details.provider_event_at||details.accepted_at||event.created_at,leadId=details.lead_id||prospect.lead_id;return <div key={event.id} className="space-y-1 text-xs text-muted-foreground"><p>{stamp(eventAt)} · {event.event_type}</p>{emailEvent&&<p className="break-all">Lead: {leadId || 'não vinculado'} · Resend ID: {details.provider_message_id || 'não informado'} · Status: {details.status || 'não informado'}</p>}</div>;})}{!events.length && !historyError && <p className="text-xs text-muted-foreground">Sem eventos registrados.</p>}</div>
    {busy && <p role="status" className="col-span-full text-xs">Processando…</p>}
  </Modal>;
}
