import { PRODUCTS, EXTRA_SERVICES, fail, text, isAuthorized, normalizeProspect, productCatalog, sanitizeUpdate, discover, verifySignature } from './core.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uuid = value => { if (!UUID.test(String(value))) fail('Identificador inválido.'); return value; };
const enc = encodeURIComponent;
async function bodyOf(req) {
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body) > 65536) fail('Solicitação muito grande.', 413);
    return req.body;
  }
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.from(chunk); size += buffer.length;
    if (size > 65536) fail('Solicitação muito grande.', 413);
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}
export function createHandler({ env = process.env, fetchImpl = fetch } = {}) {
  async function db(path, method = 'GET', payload, token) {
    const base = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
    const service = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
    if (!base || !service) fail('Integração do módulo com o banco ainda não configurada.', 503);
    const response = await fetchImpl(`${base}${path}`, {
      method, signal: AbortSignal.timeout(12000), headers: {
        apikey: service, Authorization: `Bearer ${token || service}`, 'Content-Type': 'application/json', Prefer: 'return=representation',
      }, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (path === '/auth/v1/user') fail('Sessão inválida ou expirada.', 401);
      if (['42P01', 'PGRST202', 'PGRST205'].includes(data?.code)) fail('Estrutura do caçador pendente de instalação no banco.', 503);
      if (data?.message === 'hunter_daily_limit') fail('Limite diário de buscas atingido.', 429);
      if (data?.message === 'hunter_not_qualified') fail('Registre necessidade, prazo, preço aceito e pedido explícito antes de encaminhar.', 409);
      if (data?.message === 'hunter_not_found') fail('Empresa não encontrada.', 404);
      if (data?.message === 'hunter_signal_blocked') fail('A ficha não aceita acompanhamento automático neste estado.', 409);
      if (data?.message === 'hunter_event_conflict') fail('Evento de integração já utilizado em outra ficha.', 409);
      if (data?.message === 'hunter_already_handed_off') fail('Oportunidade já encaminhada. Atualize a negociação no CRM.', 409);
      if (data?.message === 'hunter_duplicate') fail('Empresa já cadastrada. Atualize a ficha existente.', 409);
      if (data?.code === '23505') fail('Este registro já existe.', 409);
      if (data?.code === '42501') fail('Acesso exclusivo do super admin da ATR Studio.', 403);
      fail('Não foi possível concluir a operação no banco.', 502);
    }
    return data;
  }
  const rpc = (name, payload) => db(`/rest/v1/rpc/${name}`, 'POST', payload);
  async function context(req) {
    const auth = String(req.headers.authorization || '');
    if (!auth.startsWith('Bearer ') || !auth.slice(7)) fail('Não autenticado.', 401);
    const user = await db('/auth/v1/user', 'GET', undefined, auth.slice(7));
    if (!user?.id) fail('Sessão inválida.', 401);
    const profiles = await db(`/rest/v1/profiles?id=eq.${enc(user.id)}&select=id,tenant_id,active_tenant_id,is_super_admin,role,name`);
    const profile = profiles?.[0];
    if (profile?.is_super_admin !== true || profile.role === 'client') fail('Acesso exclusivo do super admin da ATR Studio.', 403);
    const configs = await db('/rest/v1/atr_hunter_config?singleton=eq.true&select=*');
    const config = configs?.[0];
    if (!config?.tenant_id) fail('Empresa proprietária do módulo ainda não configurada.', 503);
    if (!isAuthorized(profile, config, profile.active_tenant_id || profile.tenant_id)) fail('Ative a empresa ATR Studio para acessar o caçador.', 403);
    return { user, profile, config, tid: config.tenant_id };
  }
  async function getProspect(ctx, id) {
    const rows = await db(`/rest/v1/atr_hunter_prospects?id=eq.${uuid(id)}&tenant_id=eq.${ctx.tid}&select=*`);
    if (!rows?.[0]) fail('Empresa não encontrada.', 404);
    return rows[0];
  }
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    try {
      const url = new URL(req.url, 'https://saas.atrstudio.com.br');
      const path = text(url.searchParams.get('path') || '/overview', 300).replace(/\/+$/, '') || '/overview';
      let body = {}, raw = '';
      if (['POST', 'PATCH', 'PUT'].includes(req.method)) {
        raw = await bodyOf(req);
        try { body = JSON.parse(raw || '{}'); } catch { fail('JSON inválido.'); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Corpo da solicitação inválido.');
      }
      if (path === '/webhook' && req.method === 'POST') {
        if (!verifySignature(raw, req.headers['x-hunter-timestamp'], req.headers['x-hunter-signature'], env.HUNTER_WEBHOOK_SECRET)) fail('Assinatura de integração inválida.', 401);
        const eventId = text(body.event_id, 160);
        if (!/^[a-zA-Z0-9:_-]{8,160}$/.test(eventId)) fail('Identificador único do evento obrigatório.');
        const changes = sanitizeUpdate({ qualification: body.qualification });
        const result = await rpc('atr_hunter_apply_signal', { p_id: uuid(body.prospect_id), p_event_id: eventId, p_changes: changes });
        return res.status(200).json(result);
      }
      const ctx = await context(req);
      const products = productCatalog(ctx.config.products?.length ? ctx.config.products : PRODUCTS);
      const providerConfigured = Boolean(env.HUNTER_DISCOVERY_URL && env.HUNTER_DISCOVERY_KEY);
      if (path === '/access' && req.method === 'GET') return res.status(200).json({ allowed: true });
      if (path === '/overview' && req.method === 'GET') return res.status(200).json({
        products, extras: EXTRA_SERVICES, provider_configured: providerConfigured,
        webhook_configured: Boolean(env.HUNTER_WEBHOOK_SECRET), daily_search_limit: ctx.config.daily_search_limit,
      });
      if (path === '/catalog' && req.method === 'PUT') {
        const catalog = productCatalog(body.products);
        await db(`/rest/v1/atr_hunter_config?singleton=eq.true&tenant_id=eq.${ctx.tid}`, 'PATCH', { products: catalog });
        return res.status(200).json({ products: catalog });
      }
      if (path === '/search' && req.method === 'POST') {
        const product = products.find(p => p.code === body.product_code);
        const niche = text(body.niche, 100), region = text(body.region, 160);
        if (!product || !product.niches.includes(niche) || !region) fail('Selecione produto, nicho e região.');
        if (!providerConfigured) fail('Conecte um fornecedor de dados empresariais para executar buscas reais.', 503);
        // Claim the quota atomically before the external request; failed calls also consume quota.
        await rpc('atr_hunter_claim_search', { p_actor: ctx.user.id, p_product: product.code, p_niche: niche, p_region: region });
        const result = await discover({ url: env.HUNTER_DISCOVERY_URL, key: env.HUNTER_DISCOVERY_KEY, product, niche, region, cursor: body.cursor, fetchImpl });
        const imported = result.rows.length ? await rpc('atr_hunter_import', { p_actor: ctx.user.id, p_rows: result.rows }) : [];
        return res.status(200).json({ results: imported, next_cursor: result.next_cursor, provider: result.provider });
      }
      if (path === '/prospects' && req.method === 'POST') {
        const product = products.find(p => p.code === body.product_code);
        if (!product || !product.niches.includes(body.niche)) fail('Selecione um produto e nicho válidos.');
        const row = normalizeProspect(body, product.code, body.niche, text(body.city, 160));
        const data = await rpc('atr_hunter_import', { p_actor: ctx.user.id, p_rows: [row] });
        return res.status(201).json(data?.[0]);
      }
      if (path === '/prospects' && req.method === 'GET') {
        const page = Math.min(1000, Math.max(0, Math.trunc(Number(url.searchParams.get('page')) || 0)));
        let filter = `tenant_id=eq.${ctx.tid}&archived=eq.${url.searchParams.get('archived') === 'true'}&order=updated_at.desc&limit=51&offset=${page * 50}`;
        const product = url.searchParams.get('product');
        if (product) { if (!products.some(p => p.code === product)) fail('Produto inválido.'); filter += `&product_codes=cs.${enc(`{${product}}`)}`; }
        const status = url.searchParams.get('status');
        if (status) { if (!['found','contacted','qualifying','qualified','discarded','handed_off'].includes(status)) fail('Situação inválida.'); filter += `&status=eq.${status}`; }
        const rows = await db(`/rest/v1/atr_hunter_prospects?${filter}&select=*`);
        return res.status(200).json({ results: rows.slice(0,50), has_more: rows.length > 50, page });
      }
      const match = path.match(/^\/prospects\/([^/]+)(?:\/(events|promote))?$/);
      if (match) {
        const prospect = await getProspect(ctx, match[1]);
        if (!match[2] && req.method === 'GET') return res.status(200).json(prospect);
        if (!match[2] && req.method === 'PATCH') {
          const changes = sanitizeUpdate(body);
          const result = await rpc('atr_hunter_update', { p_actor: ctx.user.id, p_id: prospect.id, p_changes: changes });
          return res.status(200).json(result);
        }
        if (match[2] === 'events' && req.method === 'GET') {
          const rows = await db(`/rest/v1/atr_hunter_events?tenant_id=eq.${ctx.tid}&prospect_id=eq.${prospect.id}&order=created_at.desc&limit=100&select=id,event_type,created_at,details`);
          return res.status(200).json(rows);
        }
        if (match[2] === 'promote' && req.method === 'POST') {
          const result = await rpc('atr_hunter_promote', { p_actor: ctx.user.id, p_id: prospect.id });
          return res.status(200).json(result);
        }
      }
      fail('Rota não encontrada.', 404);
    } catch (error) {
      const status = Number(error.status) || 500;
      return res.status(status).json({ error: status === 500 ? 'Não foi possível concluir a solicitação.' : error.message });
    }
  };
}
