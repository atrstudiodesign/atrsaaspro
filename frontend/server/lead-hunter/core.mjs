import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const PRODUCTS = [
  { code: 'adegapro', name: 'Adega Pro', niches: ['Adegas', 'Distribuidoras de bebidas', 'Bares', 'Mercadinhos', 'Bombonieres'] },
  { code: 'bellapdv', name: 'BellaPDV', niches: ['Salões de beleza', 'Barbearias', 'Estética', 'Manicure', 'Massoterapia'] },
  { code: 'atr-saas', name: 'ATR SaaS', niches: ['Agências de marketing', 'Prestadores de serviços', 'Consultorias', 'Empresas de manutenção'] },
  { code: 'atr-os', name: 'ATR OS', niches: ['Assistências técnicas', 'Oficinas', 'Manutenção de equipamentos', 'Climatização'] },
  { code: 'atr-tec', name: 'ATR TEC Suite', niches: ['Assistências de informática', 'Assistências de celulares', 'Serviços técnicos'] },
  { code: 'atr-sites', name: 'Sites & Landing Pages', niches: ['Clínicas e consultórios', 'Óticas', 'Restaurantes e lanchonetes', 'Lojas e varejo', 'Prestadores de serviços', 'Imobiliárias', 'Escolas e cursos', 'Academias', 'Oficinas', 'Empresas B2B'] },
  { code: 'atr-ecommerce', name: 'E-commerce & Catálogo', niches: ['Lojas físicas', 'Moda e acessórios', 'Cosméticos', 'Alimentos', 'Distribuidoras', 'Autopeças', 'Bike shops', 'Pet shops'] },
  { code: 'atr-growth', name: 'SEO, Google & Tráfego', niches: ['Clínicas e consultórios', 'Óticas', 'Serviços locais', 'Restaurantes', 'Imobiliárias', 'Escritórios', 'Academias', 'Lojas e varejo'] },
  { code: 'atr-automation', name: 'Automação & Integrações', niches: ['Agências de marketing', 'Clínicas e consultórios', 'Prestadores de serviços', 'E-commerce', 'Distribuidoras', 'Empresas de manutenção', 'Escritórios'] },
];
export const PRODUCT_PLAYBOOKS = {
  adegapro: {
    name:'Adega Pro',
    signals:[['pedido-online','pedido online|compre online|delivery|entrega'],['catalogo','catálogo|catalogo|produtos'],['whatsapp','whatsapp|wa.me'],['estoque','estoque|disponibilidade']],
    questions:['Como controla estoque e inventário hoje?','Como registra vendas, caixa e operadores?','Existe controle de validade, compras e fechamento por turno?']
  },
  bellapdv: {
    name:'BellaPDV',
    signals:[['agendamento','agendamento|agende|agenda online|marque seu horário|marque seu horario'],['profissionais','profissionais|equipe|especialistas'],['servicos','serviços|servicos|procedimentos'],['portfolio','portfólio|portfolio|galeria']],
    questions:['Como controla agenda e conflitos de horários?','Como calcula comissão por profissional?','Clientes conseguem agendar online sem intervenção manual?']
  },
  'atr-saas': {
    name:'ATR SaaS',
    signals:[['propostas','proposta|orçamento|orcamento'],['clientes','clientes|crm|relacionamento'],['projetos','projetos|tarefas|entregas'],['contratos','contratos|assinatura|renovação|renovacao'],['cobranca','cobrança|cobranca|fatura|financeiro']],
    questions:['Cliente, proposta, contrato e cobrança estão conectados no mesmo fluxo?','Como acompanha follow-up e oportunidades paradas?','Como controla projetos, entregas e financeiro por cliente?']
  },
  'atr-os': {
    name:'ATR OS',
    signals:[['assistencia','assistência técnica|assistencia tecnica|manutenção|manutencao|reparo'],['orcamento','orçamento|orcamento'],['ordem-servico','ordem de serviço|ordem de servico|os nº|os n'],['equipamentos','equipamentos|máquinas|maquinas|aparelhos']],
    questions:['Como abre e acompanha ordens de serviço hoje?','Cliente consegue acompanhar status, orçamento e aprovação?','Como controla peças, estoque, técnicos e histórico do equipamento?']
  },
  'atr-tec': {
    name:'ATR TEC Suite',
    signals:[['diagnostico','diagnóstico|diagnostico'],['reparo','reparo|conserto|assistência técnica|assistencia tecnica'],['pecas','peças|pecas|componentes'],['orcamento','orçamento|orcamento']],
    questions:['Como registra diagnóstico e histórico técnico?','Como controla orçamento, peças e aprovação do cliente?','Existe acompanhamento de bancada, técnico responsável e prazo?']
  },
  'atr-sites': {
    name:'Sites & Landing Pages',
    signals:[['contato','contato|whatsapp|telefone'],['servicos','serviços|servicos'],['localizacao','endereço|endereco|localização|localizacao'],['conversao','agende|orçamento|orcamento|solicite|fale conosco']],
    questions:['O site gera contatos mensuráveis hoje?','As páginas explicam serviços e diferenciais com CTA claro?','O site está atualizado, responsivo e conectado ao Google?']
  },
  'atr-ecommerce': {
    name:'E-commerce & Catálogo',
    signals:[['catalogo','catálogo|catalogo|produtos'],['carrinho','carrinho|comprar|checkout'],['entrega','entrega|frete|retirada'],['pagamento','pix|cartão|cartao|pagamento']],
    questions:['Os produtos podem ser comprados online hoje?','Estoque, preço e catálogo ficam sincronizados?','Frete, pagamento e atendimento estão integrados?']
  },
  'atr-growth': {
    name:'SEO, Google & Tráfego',
    signals:[['seo-local','cidade|bairro|unidade|localização|localizacao'],['conversao','agende|orçamento|orcamento|contato|whatsapp'],['conteudo','blog|notícias|noticias|artigos'],['analytics','gtag|googletagmanager|google analytics']],
    questions:['A empresa aparece para buscas locais relevantes?','Google, site e campanhas medem contatos reais?','Existem páginas específicas para serviços e regiões atendidas?']
  },
  'atr-automation': {
    name:'Automação & Integrações',
    signals:[['formularios','formulário|formulario|cadastro'],['agenda','agenda|agendamento'],['portal','portal|área do cliente|area do cliente'],['integracao','api|integração|integracao|webhook']],
    questions:['Quais tarefas repetitivas ainda dependem de digitação manual?','Leads, atendimento, cobrança e pós-venda conversam entre si?','Quais sistemas precisam trocar dados automaticamente?']
  }
};
export function productPlaybook(productCodes=[]){
  for(const code of Array.isArray(productCodes)?productCodes:[]) if(PRODUCT_PLAYBOOKS[code]) return {code,...PRODUCT_PLAYBOOKS[code]};
  return null;
}

export const EXTRA_SERVICES = [
  { code: 'website', name: 'Criação de site' }, { code: 'redesign', name: 'Reformulação de site' },
  { code: 'seo', name: 'SEO' }, { code: 'google-business', name: 'Perfil da Empresa no Google' },
  { code: 'ads', name: 'Gestão de anúncios' }, { code: 'branding', name: 'Identidade visual' },
  { code: 'automation', name: 'Automação e integrações' },
];
export function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
export const text = (value, max = 500) => String(value ?? '').trim().slice(0, max);
export function httpUrl(value, required = false) {
  const raw = text(value, 2048);
  if (!raw && !required) return '';
  try {
    const u = new URL(raw);
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) throw new Error();
    return u.href;
  } catch { fail('Informe uma URL pública válida com http ou https.'); }
}
export function productCatalog(value) {
  if (!Array.isArray(value) || !value.length || value.length > 30) fail('Cadastre de 1 a 30 produtos.');
  const codes = new Set();
  return value.map(p => {
    const code = text(p.code, 40), name = text(p.name, 80);
    if (!/^[a-z0-9-]+$/.test(code) || codes.has(code) || !name) fail('Código de produto inválido ou repetido.');
    codes.add(code);
    const niches = [...new Set((Array.isArray(p.niches) ? p.niches : []).map(n => text(n, 100)).filter(Boolean))];
    if (!niches.length || niches.length > 30) fail('Informe de 1 a 30 nichos por produto.');
    return { code, name, niches };
  });
}
export function isAuthorized(profile, config, currentTenant) {
  return profile?.is_super_admin === true && profile.role !== 'client' && Boolean(config?.tenant_id)
    && profile.tenant_id === config.tenant_id && currentTenant === config.tenant_id;
}
export function normalizeProspect(raw, productCode, niche, region, provider = 'manual') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('Empresa inválida.');
  const name = text(raw.name, 200), source_url = httpUrl(raw.source_url, true);
  if (!name) fail('Nome da empresa é obrigatório.');
  const website = httpUrl(raw.website), phone = text(raw.phone, 40);
  let phoneDigits = phone.replace(/\D/g, '');
  if ([10, 11].includes(phoneDigits.length)) phoneDigits = `55${phoneDigits}`;
  const email = text(raw.email, 200).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('E-mail comercial inválido.');
  const taxId = text(raw.tax_id, 30).toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (taxId && !/^[0-9A-Z]{12}\d{2}$/.test(taxId)) fail('Informe o CNPJ completo, com 14 caracteres.');
  const domain = website ? new URL(website).hostname.replace(/^www\./, '').toLowerCase() : '';
  const city = text(raw.city || region, 160), address = text(raw.address, 500);
  if (!city) fail('Cidade ou região é obrigatória.');
  const latitude = raw.latitude === '' || raw.latitude == null ? null : Number(raw.latitude);
  const longitude = raw.longitude === '' || raw.longitude == null ? null : Number(raw.longitude);
  if ((latitude != null || longitude != null) && (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180)) fail('Coordenadas geográficas inválidas.');
  // Prefer business identifiers. Names are only a fallback, always scoped to location.
  const identity = taxId ? `tax:${taxId}` : phoneDigits.length >= 10 ? `phone:${phoneDigits}`
    : domain ? `domain:${domain}|${city.toLowerCase()}|${address.toLowerCase()}`
      : `name:${name.toLowerCase()}|${city.toLowerCase()}|${address.toLowerCase()}`;
  return {
    name, phone, email, website, tax_id: taxId, city, address, latitude, longitude, niche: text(niche, 100),
    product_codes: [productCode], provider, source_url,
    source_id: text(raw.source_id, 200), checked_at: new Date().toISOString(),
    website_status: website ? 'found' : 'not_located',
    dedupe_key: createHash('sha256').update(identity.normalize('NFKC')).digest('hex'),
  };
}
export function qualification(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('Qualificação inválida.');
  const evidence = text(raw.evidence, 3000), need = text(raw.need, 1000), timeframe = text(raw.timeframe, 200);
  const action = ['proposal', 'demo', 'subscribe'].includes(raw.requested_action) ? raw.requested_action : '';
  const priceAccepted = raw.price_accepted === true, fit = raw.product_fit === true;
  const quotedPriceRaw=Number(raw.quoted_price);
  const quotedPrice=Number.isFinite(quotedPriceRaw)&&quotedPriceRaw>0&&quotedPriceRaw<=10000000?Math.round(quotedPriceRaw*100)/100:0;
  const qualified = Boolean(need && timeframe && evidence && action && priceAccepted && quotedPrice>0 && fit);
  return { need, timeframe, evidence, requested_action: action, price_accepted: priceAccepted, quoted_price: quotedPrice,
    product_fit: fit, qualified, score: [Boolean(need), Boolean(timeframe), Boolean(evidence && action), priceAccepted&&quotedPrice>0, fit].filter(Boolean).length * 20 };
}
export function sanitizeUpdate(body = {}) {
  const out = {};
  if ('notes' in body) out.notes = text(body.notes, 5000);
  if ('archived' in body) {
    if (typeof body.archived !== 'boolean') fail('Arquivo inválido.');
    out.archived = body.archived;
  }
  if ('contact_permission' in body) {
    if (!['unknown', 'granted', 'denied'].includes(body.contact_permission)) fail('Permissão de contato inválida.');
    out.contact_permission = body.contact_permission;
    out.permission_evidence = text(body.permission_evidence, 2000);
    if (body.contact_permission !== 'unknown' && !out.permission_evidence) fail('Registre a evidência da permissão ou recusa.');
  }
  if ('extras' in body) {
    if (!Array.isArray(body.extras) || body.extras.length > EXTRA_SERVICES.length) fail('Serviços extras inválidos.');
    out.extras = body.extras.map(e => {
      if (!EXTRA_SERVICES.some(s => s.code === e.code) || !text(e.reason, 1000)) fail('Extra exige serviço e motivo verificado.');
      return { code: e.code, reason: text(e.reason, 1000), evidence_url: httpUrl(e.evidence_url) };
    });
    if (new Set(out.extras.map(e => e.code)).size !== out.extras.length) fail('Serviço extra repetido.');
  }
  if ('qualification' in body) {
    out.qualification = qualification(body.qualification);
    out.status = out.qualification.qualified ? 'qualified' : 'qualifying';
  }
  if ('status' in body && !('qualification' in body)) {
    if (!['found', 'contacted', 'qualifying', 'discarded'].includes(body.status)) fail('Use a qualificação para confirmar interesse.');
    out.status = body.status;
  }
  if (!Object.keys(out).length) fail('Nenhuma alteração válida.');
  return out;
}
export async function discover({ url, key, product, niche, region, cursor = '', fetchImpl = fetch }) {
  let endpoint;
  try { endpoint = new URL(url); } catch { fail('Fornecedor de busca não configurado.', 503); }
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || !key) fail('Fornecedor de busca não configurado.', 503);
  const response = await fetchImpl(endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ product: product.code, niche, region, cursor: text(cursor, 500), limit: 20 }),
  });
  if (!response.ok) fail('O fornecedor de busca não respondeu corretamente. Tente novamente.', 502);
  // Bound streamed responses too: Content-Length may be absent or misleading.
  const reader = response.body.getReader(); let bytes = 0; const chunks = [];
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    bytes += value.byteLength;
    if (bytes > 1_000_000) { await reader.cancel(); fail('Resposta do fornecedor excedeu o limite.', 502); }
    chunks.push(Buffer.from(value));
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { fail('Resposta inválida do fornecedor.', 502); }
  if (data?.storage_allowed !== true || !text(data?.provider)) fail('A fonte deve autorizar o uso dos dados no CRM.', 502);
  if (!Array.isArray(data.results) || data.results.length > 20) fail('Resultados inválidos do fornecedor.', 502);
  // Never accept provider assertions of purchase intent, consent, score or WhatsApp.
  const rows = data.results.map(r => normalizeProspect(r, product.code, niche, region, text(data.provider, 80)));
  return { rows, next_cursor: text(data.next_cursor, 500), provider: text(data.provider, 80) };
}
export function verifySignature(raw, timestamp, signature, secret, now = Date.now()) {
  if (!secret || !/^\d{10}$/.test(String(timestamp)) || Math.abs(now - Number(timestamp) * 1000) > 300000) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
  const supplied = String(signature || '').replace(/^sha256=/, '');
  return /^[0-9a-f]{64}$/.test(supplied) && timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(supplied, 'hex'));
}
