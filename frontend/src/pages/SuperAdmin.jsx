import { useEffect, useMemo, useState } from "react";
import { Building2, ShieldCheck, Users, FolderKanban, Headphones, Search, MessageCircle, Save, Plus, UserPlus, Network } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { Field, Modal, PageHeader, inputCls, useForm } from "@/components/ui-kit";

const STATUSES = ["trial","active","past_due","suspended","cancelled"];
const NICHES = [["servicos","Serviços"],["marketing","Marketing e agências"],["engenharia","Engenharia e obras"],["industria","Indústria"],["comercio","Comércio"],["distribuicao","Distribuidores"],["locacao","Locação"],["financeiro","Financeiro e consultoria"]];
const ROLES = [["owner","Owner"],["admin","Administrador"],["manager","Gestor"],["sales","Comercial"],["operations","Operações"],["finance","Financeiro"],["support","Atendimento"],["member","Operador"],["client","Cliente"]];
const PERMISSION_GROUPS = [
  ["CRM","crm"],["Clientes","clients"],["Serviços","services"],["Projetos","projects"],["Tarefas","tasks"],
  ["Financeiro","finance"],["Estoque","inventory"],["Atendimento","support"],["Compras","purchases"],["Locação","rentals"],
  ["WhatsApp","whatsapp"],["Automação","automation"],["Formulários","forms"],["Planos e cobrança","billing"],
];

function Kpi({ icon: Icon, label, value }) { return <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between"><div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 font-display text-2xl font-bold">{value}</p></div><Icon size={18} className="text-primary" /></div></div>; }

function PermissionOverrides({ permissions = {}, onChange }) {
  const valueOf = (key) => Object.prototype.hasOwnProperty.call(permissions, key) ? String(permissions[key]) : "";
  return <div className="sm:col-span-2 rounded-lg border border-border bg-secondary/20 p-3">
    <div className="mb-3"><p className="text-xs font-semibold">Permissões personalizadas</p><p className="mt-1 text-[10px] text-muted-foreground">“Padrão do papel” usa a matriz segura do sistema. Permitir ou bloquear sobrescreve apenas este vínculo.</p></div>
    <div className="grid gap-2 md:grid-cols-2">{PERMISSION_GROUPS.map(([label,key]) => <div key={key} className="rounded-md border border-border bg-background p-2.5"><p className="mb-2 text-[11px] font-semibold">{label}</p><div className="grid grid-cols-2 gap-2"><label className="text-[9px] uppercase tracking-wide text-muted-foreground">Leitura<select aria-label={`${label} leitura`} value={valueOf(`${key}.read`)} onChange={(event) => onChange(`${key}.read`,event.target.value)} className="mt-1 h-8 w-full rounded border border-input bg-background px-2 text-[10px] normal-case tracking-normal text-foreground"><option value="">Padrão</option><option value="true">Permitir</option><option value="false">Bloquear</option></select></label><label className="text-[9px] uppercase tracking-wide text-muted-foreground">Escrita<select aria-label={`${label} escrita`} value={valueOf(`${key}.write`)} onChange={(event) => onChange(`${key}.write`,event.target.value)} className="mt-1 h-8 w-full rounded border border-input bg-background px-2 text-[10px] normal-case tracking-normal text-foreground"><option value="">Padrão</option><option value="true">Permitir</option><option value="false">Bloquear</option></select></label></div></div>)}</div>
  </div>;
}

export default function SuperAdmin() {
  const [overview, setOverview] = useState({});
  const [tenants, setTenants] = useState([]);
  const [users, setUsers] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState("");
  const [openTenant, setOpenTenant] = useState(false);
  const [openUser, setOpenUser] = useState(false);
  const [openMembership, setOpenMembership] = useState(false);
  const tenantForm = useForm({ name:"", niche_code:"servicos", status:"trial", legal_name:"", tax_id:"", email:"", phone:"" });
  const userForm = useForm({ tenant_id:"", name:"", email:"", password:"", role:"member", is_super_admin:false });
  const membershipForm = useForm({ tenant_id:"", user_id:"", role:"member", is_active:true, permissions:{} });

  const reload = async () => {
    try {
      const [overviewRes, tenantsRes, usersRes, membershipsRes] = await Promise.all([http.get("/admin/overview"), http.get("/admin/tenants"), http.get("/admin/users"), http.get("/admin/memberships")]);
      setOverview(overviewRes.data || {}); setTenants(tenantsRes.data || []); setUsers(usersRes.data || []); setMemberships(membershipsRes.data || []);
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível carregar o Super Admin.")); }
  };

  useEffect(() => {
    let active = true;
    Promise.all([http.get("/admin/overview"), http.get("/admin/tenants"), http.get("/admin/users"), http.get("/admin/memberships")]).then(([a,b,c,d]) => {
      if (!active) return; setOverview(a.data || {}); setTenants(b.data || []); setUsers(c.data || []); setMemberships(d.data || []);
    }).catch((err) => { if (active) toast.error(apiError(err.response?.data?.error, "Não foi possível carregar o Super Admin.")); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => { const term=query.toLowerCase().trim(); return tenants.filter((item) => !term || `${item.name} ${item.niche_code} ${item.status} ${item.email || ""}`.toLowerCase().includes(term)); }, [tenants,query]);
  const patchLocal = (id,key,value) => setTenants((list) => list.map((item) => item.id === id ? { ...item, [key]: value } : item));
  const setMembershipPermission = (key,value) => membershipForm.setForm((state) => { const permissions={...(state.permissions || {})}; if(value === "") delete permissions[key]; else permissions[key] = value === "true"; return {...state,permissions}; });

  const saveTenant = async (tenant) => {
    setSaving(tenant.id);
    try { const { data } = await http.put(`/admin/tenants/${tenant.id}`, { name:tenant.name,niche_code:tenant.niche_code,status:tenant.status,legal_name:tenant.legal_name || "",tax_id:tenant.tax_id || "",phone:tenant.phone || "",email:tenant.email || "" }); setTenants((list) => list.map((item) => item.id === tenant.id ? { ...item, ...data } : item)); toast.success("Empresa atualizada"); }
    catch (err) { toast.error(apiError(err.response?.data?.error,"Não foi possível atualizar a empresa.")); }
    finally { setSaving(""); }
  };

  const createTenant = async (event) => {
    event.preventDefault();
    try { await http.post("/admin/tenants", tenantForm.form); setOpenTenant(false); tenantForm.reset(); await reload(); toast.success("Empresa provisionada"); }
    catch (err) { toast.error(apiError(err.response?.data?.error,"Não foi possível criar a empresa.")); }
  };

  const createUser = async (event) => {
    event.preventDefault();
    try { await http.post("/admin/users", userForm.form); setOpenUser(false); userForm.reset(); await reload(); toast.success("Usuário criado e vinculado à empresa"); }
    catch (err) { toast.error(apiError(err.response?.data?.error,"Não foi possível criar o usuário.")); }
  };

  const saveMembership = async (event) => {
    event.preventDefault();
    try { await http.post("/admin/memberships", membershipForm.form); setOpenMembership(false); membershipForm.reset(); await reload(); toast.success("Acesso multiempresa atualizado"); }
    catch (err) { toast.error(apiError(err.response?.data?.error,"Não foi possível salvar o vínculo.")); }
  };

  return (
    <div className="rise space-y-6" data-testid="super-admin-page">
      <PageHeader title="Super Admin" subtitle="Controle global de empresas, usuários, memberships, nichos, assinaturas e operação." action={<div className="flex flex-wrap gap-2"><button type="button" onClick={() => setOpenMembership(true)} className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold hover:bg-secondary" data-testid="admin-new-membership"><Network size={15} /> Membership</button><button type="button" onClick={() => setOpenUser(true)} className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold hover:bg-secondary" data-testid="admin-new-user"><UserPlus size={15} /> Usuário</button><button type="button" onClick={() => setOpenTenant(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90" data-testid="admin-new-tenant"><Plus size={15} /> Empresa</button></div>} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6"><Kpi icon={Building2} label="Empresas" value={overview.tenants || 0} /><Kpi icon={Users} label="Usuários" value={overview.users || 0} /><Kpi icon={FolderKanban} label="Projetos" value={overview.projects || 0} /><Kpi icon={Headphones} label="Chamados" value={overview.tickets || 0} /><Kpi icon={MessageCircle} label="Mensagens" value={overview.messages || 0} /><Kpi icon={ShieldCheck} label="Assinaturas ativas" value={overview.active_subscriptions || 0} /></div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_.7fr]">
        <section className="rounded-xl border border-border bg-card"><div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center md:justify-between"><div><h2 className="font-display font-semibold">Empresas</h2><p className="text-xs text-muted-foreground">Nicho, status, plano e dados comerciais sob controle global.</p></div><div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar empresa" className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-2 text-xs md:w-56" data-testid="admin-search-tenants" /></div></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-sm"><thead><tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[.05em] text-muted-foreground"><th className="px-4 py-3">Empresa</th><th className="px-4 py-3">Nicho</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Plano</th><th className="px-4 py-3">Contato</th><th className="px-4 py-3" /></tr></thead><tbody>{filtered.map((tenant) => <tr key={tenant.id} className="border-b border-border/60 last:border-0"><td className="px-4 py-3"><input value={tenant.name} onChange={(event) => patchLocal(tenant.id,"name",event.target.value)} className="h-8 w-44 rounded border border-transparent bg-transparent px-2 font-semibold hover:border-input focus:border-input" /><p className="px-2 text-[10px] text-muted-foreground">{tenant.tax_id || "Sem documento"}</p></td><td className="px-4 py-3"><select value={tenant.niche_code} onChange={(event) => patchLocal(tenant.id,"niche_code",event.target.value)} className="h-8 rounded-md border border-input bg-background px-2 text-xs">{NICHES.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></td><td className="px-4 py-3"><select value={tenant.status} onChange={(event) => patchLocal(tenant.id,"status",event.target.value)} className="h-8 rounded-md border border-input bg-background px-2 text-xs capitalize">{STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}</select></td><td className="px-4 py-3 text-xs text-muted-foreground">{tenant.subscriptions?.[0]?.subscription_plans?.name || "Sem plano"}</td><td className="px-4 py-3 text-xs text-muted-foreground"><p>{tenant.email || "—"}</p><p>{tenant.phone || ""}</p></td><td className="px-4 py-3 text-right"><button type="button" disabled={saving === tenant.id} onClick={() => saveTenant(tenant)} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50" data-testid={`admin-save-tenant-${tenant.id}`}><Save size={13} />{saving === tenant.id ? "Salvando" : "Salvar"}</button></td></tr>)}</tbody></table></div>
        </section>

        <section className="rounded-xl border border-border bg-card"><div className="border-b border-border p-4"><h2 className="font-display font-semibold">Usuários</h2><p className="text-xs text-muted-foreground">Visão global de perfis e empresa principal.</p></div><div className="max-h-[620px] divide-y divide-border overflow-y-auto">{users.map((user) => <div key={user.id} className="p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{user.name}</p><p className="truncate text-xs text-muted-foreground">{user.email}</p></div><span className={`rounded-md px-2 py-1 text-[9px] font-semibold ${user.is_super_admin ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{user.is_super_admin ? "SUPER ADMIN" : user.role}</span></div><p className="mt-2 text-[11px] text-muted-foreground">{user.tenants?.name || "Sem empresa"} · {user.tenants?.status || "—"}</p></div>)}</div></section>
      </div>

      <section className="rounded-xl border border-border bg-card"><div className="border-b border-border p-4"><h2 className="font-display font-semibold">Acessos multiempresa</h2><p className="text-xs text-muted-foreground">Memberships ativos limitam empresa, papel e permissões de cada vínculo.</p></div><div className="grid gap-2 p-4 md:grid-cols-2 xl:grid-cols-3">{memberships.map((item) => <div key={item.id} className="rounded-lg border border-border p-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold">{item.profiles?.name || item.user_id}</p><span className={`rounded px-2 py-0.5 text-[9px] font-semibold ${item.is_active ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"}`}>{item.role}</span></div><p className="mt-1 truncate text-xs text-muted-foreground">{item.tenants?.name || item.tenant_id}</p><p className="mt-1 truncate text-[10px] text-muted-foreground">{item.profiles?.email || ""}</p><p className="mt-2 text-[10px] text-muted-foreground">{Object.keys(item.permissions || {}).length ? `${Object.keys(item.permissions).length} override(s) de permissão` : "Matriz padrão do papel"}</p></div>)}</div></section>

      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-muted-foreground"><strong className="text-foreground">Segurança:</strong> visão global só existe para Super Admin. Usuários comuns dependem de membership ativa, empresa selecionada e políticas RLS; clientes usam vínculo dedicado e API separada.</div>

      <Modal open={openTenant} onClose={() => setOpenTenant(false)} title="Provisionar empresa" onSubmit={createTenant} testId="admin-tenant-modal"><Field label="Nome da empresa" span><input required value={tenantForm.form.name} onChange={tenantForm.set("name")} className={inputCls} /></Field><Field label="Nicho"><select value={tenantForm.form.niche_code} onChange={tenantForm.set("niche_code")} className={inputCls}>{NICHES.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></Field><Field label="Status"><select value={tenantForm.form.status} onChange={tenantForm.set("status")} className={inputCls}>{STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}</select></Field><Field label="Razão social"><input value={tenantForm.form.legal_name} onChange={tenantForm.set("legal_name")} className={inputCls} /></Field><Field label="CNPJ / NIF"><input value={tenantForm.form.tax_id} onChange={tenantForm.set("tax_id")} className={inputCls} /></Field><Field label="E-mail"><input type="email" value={tenantForm.form.email} onChange={tenantForm.set("email")} className={inputCls} /></Field><Field label="Telefone"><input value={tenantForm.form.phone} onChange={tenantForm.set("phone")} className={inputCls} /></Field></Modal>

      <Modal open={openUser} onClose={() => setOpenUser(false)} title="Criar usuário" onSubmit={createUser} testId="admin-user-modal"><Field label="Empresa" span><select required value={userForm.form.tenant_id} onChange={userForm.set("tenant_id")} className={inputCls}><option value="">Selecione…</option>{tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name}</option>)}</select></Field><Field label="Nome"><input required value={userForm.form.name} onChange={userForm.set("name")} className={inputCls} /></Field><Field label="E-mail"><input required type="email" value={userForm.form.email} onChange={userForm.set("email")} className={inputCls} /></Field><Field label="Senha temporária"><input required minLength={8} type="password" value={userForm.form.password} onChange={userForm.set("password")} className={inputCls} /></Field><Field label="Papel"><select value={userForm.form.role} onChange={userForm.set("role")} className={inputCls}>{ROLES.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></Field><div className="sm:col-span-2 flex items-center gap-2"><input id="new-super-admin" type="checkbox" checked={userForm.form.is_super_admin} onChange={(event) => userForm.setForm((state) => ({ ...state, is_super_admin:event.target.checked }))} /><label htmlFor="new-super-admin" className="text-sm">Conceder Super Admin global</label></div></Modal>

      <Modal open={openMembership} onClose={() => setOpenMembership(false)} title="Vincular usuário a outra empresa" onSubmit={saveMembership} testId="admin-membership-modal"><Field label="Usuário" span><select required value={membershipForm.form.user_id} onChange={membershipForm.set("user_id")} className={inputCls}><option value="">Selecione…</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name} — {user.email}</option>)}</select></Field><Field label="Empresa"><select required value={membershipForm.form.tenant_id} onChange={membershipForm.set("tenant_id")} className={inputCls}><option value="">Selecione…</option>{tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name}</option>)}</select></Field><Field label="Papel"><select value={membershipForm.form.role} onChange={membershipForm.set("role")} className={inputCls}>{ROLES.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></Field><PermissionOverrides permissions={membershipForm.form.permissions} onChange={setMembershipPermission} /></Modal>
    </div>
  );
}
