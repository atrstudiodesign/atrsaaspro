import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader, inputCls } from "@/components/ui-kit";
import { apiError, http } from "@/lib/api";
import ClientProjectDashboard from "@/components/ClientProjectDashboard";
import { portalAccessView } from "./access-model.mjs";

const secondary = "min-h-[44px] max-w-full break-words rounded-md border border-border px-3 py-2 text-sm";
const primary = "min-h-[44px] max-w-full break-words rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const blank = { name: "", email: "", password: "" };

export default function ClientPortalAccess({ tenantId, clientId }) {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(blank);
  const [selected, setSelected] = useState("");
  const [preview, setPreview] = useState(false);
  const inFlight = useRef(false);
  const refresh = useCallback(async (signal) => {
    try {
      const results = await Promise.all(["/clients", "/admin/client-links", "/admin/users", "/admin/memberships", "/projects"]
        .map(path => http.get(path, { signal })));
      const [clients, links, users, memberships, projects] = results.map(result => result.data);
      if (![clients, links, users, memberships, projects].every(Array.isArray)) throw new Error("Resposta incompleta");
      if (!signal?.aborted) setRecords({ clients, links, users, memberships, projects });
    } catch {
      if (signal?.aborted) return;
      setRecords(null);
      setError("Não foi possível conferir os acessos. Atualize a lista antes de tentar de novo.");
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  const view = records && portalAccessView({ tenantId, clientId, ...records });
  const { client, activeLinks, candidates } = view || {};
  const previewProjects = records?.projects.filter(project => project.tenant_id === tenantId && project.client_id === clientId) || [];
  const run = async (task) => {
    if (!client || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNote("");
    try { await task(); }
    catch (err) { setError(apiError(err.response?.data?.error, "Não foi possível concluir esta etapa.")); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const create = (event) => {
    event.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (records?.users.some(user => user.email?.trim().toLowerCase() === email)) {
      setError("Já existe um login com esse e-mail. Se estiver na lista, selecione-o em vez de cadastrar de novo.");
      return;
    }
    void run(async () => {
      const result = await http.post("/admin/users", {
        tenant_id: tenantId, role: "client", is_super_admin: false,
        name: form.name.trim(), email, password: form.password,
      });
      setForm(blank);
      setShowCreate(false);
      setSelected(result.data?.id || "");
      setNote("Login criado. Confirme o vínculo abaixo para liberar o painel.");
      await refresh();
    });
  };
  const link = (event) => {
    event.preventDefault();
    if (!candidates?.some(user => user.id === selected)) return;
    void run(async () => {
      await http.post("/admin/client-links", { tenant_id: tenantId, client_id: client.id, user_id: selected, is_active: true });
      setSelected("");
      setNote("Acesso vinculado ao cadastro.");
      await refresh();
    });
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL("/app/portal-cliente", window.location.origin).href);
      setNote("Link do portal copiado. Nenhum e-mail foi enviado.");
    } catch { setError("Não foi possível copiar. Use o link de entrada exibido abaixo."); }
  };

  if (preview && client) return <div className="rise min-w-0 space-y-4 break-words" data-testid="client-admin-preview"><button type="button" className={secondary} onClick={()=>setPreview(false)}>Voltar à configuração de acesso</button><PageHeader title={`Visualização administrativa · ${client.name}`} subtitle="Acompanhamento dos projetos deste cliente. Atualize o checklist com sua própria autorização administrativa, sem trocar de sessão."/><ClientProjectDashboard key={`${tenantId}:${clientId}`} projects={previewProjects} readOnly/></div>;
  return <div className="rise mx-auto min-w-0 max-w-3xl space-y-4 break-words" data-testid="client-portal-access">
    <Link to="/app/clientes" className="text-sm font-semibold text-primary underline">Voltar para Clientes</Link>
    <PageHeader title={client ? `Acesso ao painel · ${client.name}` : "Acesso ao painel do cliente"}
      subtitle="Use o cadastro existente para liberar o portal com login."/>
    {error && <p role="alert" className="rounded-md border border-destructive/50 p-3 text-sm text-destructive">{error}</p>}
    {note && <p role="status" className="text-sm text-primary">{note}</p>}
    {!view && !error && <p role="status" className="text-sm">Conferindo cadastro e acessos…</p>}
    {!view && error && <button className={secondary} type="button" onClick={() => { setError(""); void refresh(); }}>Tentar novamente</button>}
    {view && !client && <p role="alert" className="rounded-md border border-border p-4 text-sm">Cadastro não encontrado na empresa atual. Volte à lista de clientes e confira a empresa selecionada.</p>}
    {client && <>
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">1. Login do cliente</h2>
        {activeLinks.length ? <><p className="text-sm font-semibold text-primary">Acesso vinculado</p><ul className="list-inside list-disc text-sm">
          {activeLinks.map(item => <li key={item.id}>{records.users.find(u => u.id === item.user_id)?.email || "Usuário vinculado"}</li>)}
        </ul></> : <p className="text-sm text-muted-foreground">Nenhum login ativo está vinculado a este cadastro.</p>}
        {!activeLinks.length && (showCreate ? <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Nome<input className={inputCls} autoComplete="off" required value={form.name} onChange={e => setForm({...form, name:e.target.value})}/></label>
          <label className="text-sm">E-mail do cliente<input className={inputCls} type="email" autoComplete="off" required value={form.email} onChange={e => setForm({...form, email:e.target.value})}/></label>
          <label className="text-sm">Senha temporária<input className={inputCls} type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={e => setForm({...form, password:e.target.value})}/></label>
          <div className="flex flex-wrap items-end gap-2 sm:col-span-2"><button disabled={busy} className={primary} type="submit">Criar login</button><button type="button" disabled={busy} className={secondary} onClick={() => {setShowCreate(false);setForm(blank);}}>Cancelar</button></div>
        </form> : <button type="button" disabled={busy} className={secondary} onClick={() => {setError("");setShowCreate(true);}}>Cadastrar novo login</button>)}
      </section>
      {!activeLinks.length && <form onSubmit={link} className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">2. Vincular ao cadastro {client.name}</h2>
        {candidates.length ? <div className="flex flex-wrap items-end gap-3">
          <label className="w-full min-w-0 flex-1 text-sm sm:min-w-[12rem]">Login do cliente<select value={selected} onChange={e => setSelected(e.target.value)} className={inputCls} required>
            <option value="">Escolha o login pelo e-mail</option>
            {candidates.map(u => <option key={u.id} value={u.id}>{u.name} · {u.email}</option>)}
          </select></label>
          <button disabled={busy || !selected} type="submit" className={primary}>Liberar acesso ao painel</button>
        </div> : <p className="text-sm text-muted-foreground">Nenhum login disponível para vincular. A lista só mostra usuários com perfil Cliente nesta empresa e sem outro vínculo ativo.</p>}
      </form>}
      <section className="space-y-3 rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">Visualizar painel do cliente</h2><p className="text-sm text-muted-foreground">Consulte os projetos e o cronograma e atualize o checklist sem sair da sua sessão administrativa.</p><button type="button" className={primary} onClick={()=>setPreview(true)}>Visualizar painel do cliente</button></section>
      {activeLinks.length > 0 && <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">3. Compartilhar o link de entrada</h2>
        <p className="text-sm text-muted-foreground">O cliente usa o próprio e-mail e senha. Este link não libera acesso sem login.</p>
        <div className="flex flex-wrap items-center gap-3"><button type="button" className={secondary} onClick={copy}>Copiar link do portal</button><span className="text-xs text-muted-foreground">Para testar o login real, abra o link copiado em uma janela anônima.</span></div>
      </section>}
      <Link className="inline-block text-sm text-primary underline" to="/app/portal-cliente">Administração geral dos portais</Link>
    </>}
  </div>;
}
