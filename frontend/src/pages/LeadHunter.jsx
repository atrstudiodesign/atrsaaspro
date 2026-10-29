import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Target, ShieldCheck, Building2, Plus, ExternalLink, RefreshCw, Archive, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { http, requestError } from '@/lib/api';
import { PageHeader, Field, Modal, inputCls } from '@/components/ui-kit';
import useLeadHunterAccess from '@/hooks/useLeadHunterAccess';

const STATUS = { found: 'Empresa encontrada', contacted: 'Contato registrado', qualifying: 'Em qualificação', qualified: 'Interesse confirmado', handed_off: 'Encaminhado ao comercial', discarded: 'Descartado' };
const BUTTON = 'inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40';
const emptyManual = { name: '', city: '', address: '', phone: '', email: '', website: '', source_url: '' };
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
  const [catalog, setCatalog] = useState(null), [rows, setRows] = useState([]), [hasMore, setHasMore] = useState(false);
  const [productCode, setProductCode] = useState(''), [niche, setNiche] = useState(''), [region, setRegion] = useState('');
  const [status, setStatus] = useState(''), [archived, setArchived] = useState(false), [page, setPage] = useState(0);
  const [query, setQuery] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const [selected, setSelected] = useState(null), [manualOpen, setManualOpen] = useState(false), [manual, setManual] = useState(emptyManual);
  const [catalogOpen, setCatalogOpen] = useState(false), [newProduct, setNewProduct] = useState({ code: '', name: '', niches: '' });
  const [cursor, setCursor] = useState(null);
  const [revision, setRevision] = useState(0), requestId = useRef({ value: 0 });
  const product = catalog?.products.find(p => p.code === productCode);
  const load = useCallback(async () => {
    const currentRequest = ++requestId.current.value;
    const params = new URLSearchParams({ page: String(page), archived: String(archived) });
    if (productCode) params.set('product', productCode);
    if (status) params.set('status', status);
    setError('');
    try { const { data } = await http.get(`/hunter/prospects?${params}`); if (currentRequest === requestId.current.value) { setRows(data.results); setHasMore(data.has_more); } }
    catch (e) { if (currentRequest === requestId.current.value) { setRows([]); setHasMore(false); setError(requestError(e)); } }
  }, [page, archived, productCode, status]);
  useEffect(() => {
    let active = true;
    http.get('/hunter/overview').then(({ data }) => { if (active) setCatalog(data); }).catch(e => { if (active) setError(requestError(e)); });
    return () => { active = false; };
  }, []);
  useEffect(() => { const sequence = requestId.current; load(); return () => { sequence.value++; }; }, [load, revision]);
  const chooseProduct = p => { setProductCode(p.code); setNiche(p.niches[0]); setCursor(null); setPage(0); };
  async function search(next = false) {
    if (!product || !niche || !region.trim()) { toast.error('Selecione produto, nicho e região.'); return; }
    setBusy('search'); setError('');
    try {
      const { data } = await http.post('/hunter/search', { product_code: productCode, niche, region, ...(next && cursor?.value ? { cursor: cursor.value } : {}) }, { timeout: 60000 });
      setCursor({ value: data.next_cursor, productCode, niche, region });
      toast.success(`${data.results.length} empresa(s) processada(s). Duplicatas são reunidas na ficha existente.`);
      setStatus(''); setArchived(false); setPage(0); setRevision(n => n + 1);
    } catch (e) { setError(requestError(e)); } finally { setBusy(''); }
  }
  async function saveManual(e) {
    e.preventDefault(); setBusy('manual');
    try {
      await http.post('/hunter/prospects', { ...manual, product_code: productCode, niche });
      setManualOpen(false); setManual(emptyManual); setStatus(''); setArchived(false); setPage(0); setRevision(n => n + 1); toast.success('Empresa registrada com fonte.');
    } catch (e) { toast.error(requestError(e)); } finally { setBusy(''); }
  }
  async function addProduct(e) {
    e.preventDefault(); setBusy('catalog');
    try {
      const item = { code: newProduct.code, name: newProduct.name, niches: newProduct.niches.split('\n').map(n => n.trim()).filter(Boolean) };
      const { data } = await http.put('/hunter/catalog', { products: [...catalog.products, item] });
      setCatalog(c => ({ ...c, products: data.products })); setCatalogOpen(false); setNewProduct({ code: '', name: '', niches: '' }); chooseProduct(item);
    } catch (e) { toast.error(requestError(e)); } finally { setBusy(''); }
  }
  const visible = rows.filter(r => !query || [r.name, r.city, r.niche, r.phone].join(' ').toLowerCase().includes(query.toLowerCase()));
  const moreSearch = cursor?.value && cursor.productCode === productCode && cursor.niche === niche && cursor.region === region;
  return <div className="rise space-y-5" data-testid="lead-hunter-page">
    <PageHeader title="Caçador de leads" subtitle="Prospecção por nicho e região. Empresas reais, fontes verificáveis e oportunidades separadas por produto e serviço." action={<span className="inline-flex items-center gap-2 rounded-md border border-primary/30 px-3 py-2 text-xs text-primary"><ShieldCheck size={15}/> Exclusivo ATR Studio</span>}/>
    {error && <div role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm">{error}</div>}
    {!catalog && !error && <p role="status">Carregando produtos…</p>}
    {catalog && <>
      <section aria-label="Produtos" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {catalog.products.map(p => <button key={p.code} onClick={() => chooseProduct(p)} aria-pressed={productCode === p.code} className={`rounded-xl border p-4 text-left ${productCode === p.code ? 'border-primary bg-primary/10' : 'border-border bg-card hover:border-primary/50'}`}><Target size={18} className="mb-2 text-primary"/><strong>{p.name}</strong><p className="mt-1 text-xs text-muted-foreground">{p.niches.join(' · ')}</p></button>)}
        <button onClick={() => setCatalogOpen(true)} className="rounded-xl border border-dashed border-border p-4 text-left text-sm"><Plus size={18} className="mb-2"/>Adicionar produto e nichos</button>
      </section>
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="grid gap-3 md:grid-cols-3"><label className="text-xs">Nicho<select value={niche} onChange={e => { setNiche(e.target.value); setCursor(null); }} disabled={!product || !!busy} className={`${inputCls} mt-1 w-full`}><option value="">Selecione o produto acima</option>{product?.niches.map(n => <option key={n}>{n}</option>)}</select></label><label className="text-xs">Cidade, bairro ou região<input value={region} onChange={e => { setRegion(e.target.value); setCursor(null); }} placeholder="Ex.: Itaim Paulista, São Paulo" maxLength={160} className={`${inputCls} mt-1 w-full`}/></label><div className="flex items-end gap-2"><button disabled={!!busy || !catalog.provider_configured || !product || !region.trim()} onClick={() => search(false)} className={`${BUTTON} bg-primary text-primary-foreground`}><Search size={15}/>{busy === 'search' ? 'Buscando…' : 'Buscar empresas'}</button>{moreSearch && <button disabled={!!busy} onClick={() => search(true)} className={BUTTON}>Mais resultados</button>}</div></div>
        {!catalog.provider_configured && <p role="status" className="rounded-md border border-amber-500/30 p-3 text-xs text-amber-500">Busca externa aguardando conexão do fornecedor de dados empresariais. O cadastro com fonte já pode ser utilizado. Nenhuma empresa simulada será exibida.</p>}
        <p className="text-xs text-muted-foreground">Limite: {catalog.daily_search_limit} consultas/dia. Compatibilidade de nicho não comprova intenção de compra. Site não localizado precisa de verificação antes da oferta.</p>
      </section>
      <div className="flex flex-wrap items-center gap-2"><label className="min-w-[180px] flex-1"><span className="sr-only">Buscar nesta página</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar nas empresas desta página" className={`${inputCls} w-full`}/></label><select aria-label="Situação do lead" value={status} onChange={e => { setStatus(e.target.value); setPage(0); }} className={inputCls}><option value="">Todas as situações</option>{Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={archived} onChange={e => { setArchived(e.target.checked); setPage(0); }}/>Arquivados</label><button onClick={load} className={BUTTON}><RefreshCw size={14}/>Atualizar</button><button disabled={!product || !!busy} onClick={() => { setManual({ ...emptyManual, city: region }); setManualOpen(true); }} className={BUTTON}><Plus size={14}/>Cadastrar com fonte</button></div>
      <div aria-live="polite" className="grid gap-3 sm:grid-cols-3">{[['Empresas nesta página', rows.length], ['Interesse confirmado', rows.filter(r => r.status === 'qualified').length], ['Encaminhados', rows.filter(r => r.status === 'handed_off').length]].map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></div>)}</div>
      <section className="overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full min-w-[850px] text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground">{['Empresa / nicho','Contato comercial','Site','Oportunidade','Situação',''].map((h,i) => <th key={i} className="p-4">{h}</th>)}</tr></thead><tbody>{visible.map(r => <tr key={r.id} className="border-b border-border/60"><td className="p-4"><strong>{r.name}</strong><p className="text-xs text-muted-foreground">{r.niche} · {r.city}</p><SourceLink url={r.source_url}>Fonte</SourceLink></td><td className="p-4 text-xs"><p>{r.phone || 'Telefone não localizado'}</p><p>{r.email || 'E-mail não localizado'}</p></td><td className="p-4 text-xs">{r.website ? <SourceLink url={r.website}>Abrir site</SourceLink> : 'Site não localizado'}</td><td className="p-4 text-xs"><p>{r.product_codes.map(code => catalog.products.find(p => p.code === code)?.name || code).join(', ')}</p><p className="mt-1 text-muted-foreground">{r.extras.length ? `${r.extras.length} extra(s) registrado(s)` : !r.website ? 'Avaliar criação de site' : 'Extras a avaliar'}</p></td><td className="p-4 text-xs">{STATUS[r.status]}<p className="mt-1 text-muted-foreground">{r.qualification?.score || 0}/100 critérios preenchidos</p></td><td className="p-4"><button onClick={() => setSelected(r)} className={BUTTON}>Abrir ficha</button></td></tr>)}{!visible.length && <tr><td colSpan={6} className="p-10 text-center text-muted-foreground"><Building2 size={24} className="mx-auto mb-3"/>Nenhuma empresa neste filtro. Selecione um produto e execute uma busca ou cadastre uma empresa com fonte.</td></tr>}</tbody></table></section>
      <div className="flex items-center justify-between text-xs"><span>Página {page + 1} · até 50 empresas por página</span><div className="flex gap-2"><button disabled={!page} onClick={() => setPage(p => p - 1)} className={BUTTON}>Anterior</button><button disabled={!hasMore} onClick={() => setPage(p => p + 1)} className={BUTTON}>Próxima</button></div></div>
      <p className="text-xs text-muted-foreground">Automação de qualificação: {catalog.webhook_configured ? 'entrada assinada configurada' : 'aguardando conexão do atendimento'}. Nenhuma mensagem é enviada por este módulo.</p>
    </>}
    <Modal open={manualOpen} onClose={() => setManualOpen(false)} title={`Cadastrar empresa · ${product?.name || ''}`} onSubmit={saveManual} testId="hunter-manual"><Field label="Nome da empresa" span><input required maxLength={200} value={manual.name} onChange={e => setManual(m => ({ ...m, name: e.target.value }))} className={inputCls}/></Field>{[['city','Cidade / região'],['address','Endereço'],['phone','Telefone comercial'],['email','E-mail comercial'],['website','Site'],['source_url','URL da fonte consultada']].map(([key,label]) => <Field key={key} label={label}><input required={key === 'source_url' || key === 'city'} type={key === 'email' ? 'email' : ['source_url','website'].includes(key) ? 'url' : 'text'} value={manual[key]} onChange={e => setManual(m => ({ ...m, [key]: e.target.value }))} className={inputCls}/></Field>)}{busy === 'manual' && <p role="status">Salvando…</p>}</Modal>
    <Modal open={catalogOpen} onClose={() => setCatalogOpen(false)} title="Adicionar produto e nichos" onSubmit={addProduct}><Field label="Código (letras minúsculas, números e hífen)"><input required pattern="[a-z0-9-]+" value={newProduct.code} onChange={e => setNewProduct(p => ({ ...p, code: e.target.value }))} className={inputCls}/></Field><Field label="Nome do produto"><input required value={newProduct.name} onChange={e => setNewProduct(p => ({ ...p, name: e.target.value }))} className={inputCls}/></Field><Field label="Nichos (um por linha)" span><textarea required rows={5} value={newProduct.niches} onChange={e => setNewProduct(p => ({ ...p, niches: e.target.value }))} className={inputCls}/></Field></Modal>
    {selected && <ProspectDetails key={selected.id} prospect={selected} catalog={catalog} onClose={() => setSelected(null)} onSaved={async updated => { setSelected(updated); await load(); }}/ >}
  </div>;
}

function ProspectDetails({ prospect, catalog, onClose, onSaved }) {
  const [form, setForm] = useState({ notes: prospect.notes, qualification: { ...prospect.qualification }, contact_permission: prospect.contact_permission, permission_evidence: prospect.permission_evidence, extras: prospect.extras });
  const [events, setEvents] = useState([]), [busy, setBusy] = useState(false), [historyError, setHistoryError] = useState('');
  const q = form.qualification, frozen = prospect.status === 'handed_off';
  const setQ = (key, value) => setForm(f => ({ ...f, qualification: { ...f.qualification, [key]: value } }));
  const history = useCallback(() => http.get(`/hunter/prospects/${prospect.id}/events`).then(({ data }) => { setEvents(data); setHistoryError(''); }).catch(e => setHistoryError(requestError(e))), [prospect.id]);
  useEffect(() => { history(); }, [history]);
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
  return <Modal open onClose={onClose} title={prospect.name} onSubmit={save} testId="hunter-prospect-detail">
    <div className="col-span-full space-y-2 rounded-md border border-border p-3 text-xs"><p>{prospect.niche} · {prospect.city} · {prospect.address || 'Endereço não localizado'}</p><p>{prospect.phone || 'Telefone não localizado'} · {prospect.email || 'E-mail não localizado'}</p><p><SourceLink url={prospect.source_url}>Fonte dos dados</SourceLink> · Verificado em {stamp(prospect.checked_at)}</p><p>Site: <SourceLink url={prospect.website}>Abrir site</SourceLink></p><strong>{STATUS[prospect.status]}</strong><p>Pontuação indica preenchimento dos critérios, não probabilidade de compra.</p></div>
    <Field label="Necessidade identificada" span><textarea disabled={frozen || busy} value={q.need || ''} onChange={e => setQ('need', e.target.value)} className={inputCls}/></Field><Field label="Prazo informado pelo contato"><input disabled={frozen || busy} value={q.timeframe || ''} onChange={e => setQ('timeframe', e.target.value)} className={inputCls}/></Field><Field label="Pedido explícito"><select disabled={frozen || busy} value={q.requested_action || ''} onChange={e => setQ('requested_action', e.target.value)} className={inputCls}><option value="">Ainda não pediu para avançar</option><option value="proposal">Solicitou proposta</option><option value="demo">Solicitou demonstração</option><option value="subscribe">Solicitou contratação</option></select></Field>
    <div className="col-span-full flex flex-wrap gap-4 text-xs"><label><input disabled={frozen || busy} type="checkbox" checked={q.product_fit === true} onChange={e => setQ('product_fit', e.target.checked)}/> Necessidade compatível com o produto</label><label><input disabled={frozen || busy} type="checkbox" checked={q.price_accepted === true} onChange={e => setQ('price_accepted', e.target.checked)}/> Preço apresentado e considerado viável</label></div>
    <Field label="Evidência do interesse (resposta real, contexto ou referência)" span><textarea disabled={frozen || busy} rows={3} value={q.evidence || ''} onChange={e => setQ('evidence', e.target.value)} className={inputCls}/></Field>
    <Field label="Permissão para acompanhamento"><select disabled={frozen || busy} value={form.contact_permission} onChange={e => setForm(f => ({ ...f, contact_permission: e.target.value }))} className={inputCls}><option value="unknown">Não registrada</option><option value="granted">Autorizado</option><option value="denied">Recusado / não contatar</option></select></Field><Field label="Evidência da autorização ou recusa"><input disabled={frozen || busy} value={form.permission_evidence || ''} onChange={e => setForm(f => ({ ...f, permission_evidence: e.target.value }))} className={inputCls}/></Field>
    <div className="col-span-full space-y-3 rounded-md border border-border p-3"><h3 className="text-sm font-semibold">Serviços extras · oportunidades separadas</h3>{!prospect.website && <p className="text-xs text-amber-500">Site não localizado na fonte: verificar antes de oferecer criação de site.</p>}{catalog.extras.map(extra => { const selected = form.extras.find(e => e.code === extra.code); return <div key={extra.code} className="space-y-2"><label className="text-xs"><input type="checkbox" disabled={frozen || busy} checked={Boolean(selected)} onChange={e => setForm(f => ({ ...f, extras: e.target.checked ? [...f.extras, { code: extra.code, reason: '', evidence_url: '' }] : f.extras.filter(x => x.code !== extra.code) }))}/> {extra.name}</label>{selected && <div className="grid gap-2 sm:grid-cols-2"><input required disabled={frozen || busy} aria-label={`Motivo para ${extra.name}`} placeholder="Motivo verificado" value={selected.reason} onChange={e => setForm(f => ({ ...f, extras: f.extras.map(x => x.code === extra.code ? { ...x, reason: e.target.value } : x) }))} className={inputCls}/><input disabled={frozen || busy} type="url" aria-label={`Fonte para ${extra.name}`} placeholder="URL da evidência (se houver)" value={selected.evidence_url} onChange={e => setForm(f => ({ ...f, extras: f.extras.map(x => x.code === extra.code ? { ...x, evidence_url: e.target.value } : x) }))} className={inputCls}/></div>}</div>; })}<p className="text-xs text-muted-foreground">Os extras não são incluídos no preço do sistema. Valores são definidos na proposta.</p></div>
    <Field label="Observações internas" span><textarea disabled={busy} rows={3} value={form.notes || ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className={inputCls}/></Field>
    <div className="col-span-full flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => action('archive')} className={BUTTON}><Archive size={14}/>{prospect.archived ? 'Restaurar' : 'Arquivar'}</button><button type="button" disabled={busy || prospect.archived || !['qualified','handed_off'].includes(prospect.status) || prospect.contact_permission === 'denied'} onClick={() => action('promote')} className={`${BUTTON} border-primary/40 text-primary`}><CheckCircle2 size={14}/>{frozen ? 'Conferir encaminhamento' : 'Encaminhar ao CRM e follow-up'}</button>{frozen && <><Link to="/app/crm" className={BUTTON}>Abrir CRM</Link><Link to="/app/follow-up" className={BUTTON}>Abrir follow-up</Link></>}</div>
    <div className="col-span-full space-y-2 border-t border-border pt-3"><h3 className="text-sm font-semibold">Histórico</h3>{historyError && <p role="alert" className="text-xs text-destructive">{historyError}</p>}{events.map(event => <p key={event.id} className="text-xs text-muted-foreground">{stamp(event.created_at)} · {event.event_type}</p>)}{!events.length && !historyError && <p className="text-xs text-muted-foreground">Sem eventos registrados.</p>}</div>
    {busy && <p role="status" className="col-span-full text-xs">Processando…</p>}
  </Modal>;
}
