function buckets(rows, labels, select) {
  const counts = new Map(Object.keys(labels).map((key) => [key, 0]));
  let other = 0;
  for (const row of rows) {
    const key = select(row);
    if (counts.has(key)) counts.set(key, counts.get(key) + 1);
    else other++;
  }
  return [...counts].map(([key, count]) => [labels[key], count]).concat(other ? [["Não informado", other]] : []);
}

export function summarizeProspects(rows, status, quality) {
  return {
    count: rows.length,
    verified: rows.filter((row) => row.data_quality === "verified").length,
    qualified: rows.filter((row) => row.status === "qualified").length,
    handedOff: rows.filter((row) => row.status === "handed_off").length,
    status: buckets(rows, status, (row) => row.status),
    quality: buckets(rows, quality, (row) => row.data_quality),
  };
}

export function leadCoordinates({ latitude, longitude }) {
  if ([latitude, longitude].some((v) => !["string", "number"].includes(typeof v) || !String(v).trim())) return null;
  const lat = Number(latitude), lng = Number(longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

const SOURCE_LABELS = {
  osm: 'OpenStreetMap', openstreetmap: 'OpenStreetMap', places: 'Google Places',
  gateway: 'Busca web', tavily: 'Tavily', custom: 'Fornecedor externo',
};

export function describeHunterSearch(data, requestedProvider) {
  const candidates = Array.isArray(data?.candidates) ? data.candidates.length : 0;
  const linked = new Set((data?.results || []).map((row) => row.id).filter(Boolean)).size;
  return {
    outcome: candidates || linked ? 'results' : 'empty',
    source: SOURCE_LABELS[data?.provider] || SOURCE_LABELS[requestedProvider] || 'Fonte de busca',
    candidates, linked,
    previouslySaved: Number.isInteger(data?.previously_saved) ? data.previously_saved : null,
    excluded: Number(data?.excluded) || 0,
    auditsPending: Number(data?.audits_pending) || 0,
    auditsFailed: (data?.audits || []).filter((audit) => audit.state === 'failed').length,
    fallback: data?.fallback_reason === 'google_places_unavailable',
  };
}

export function hunterSearchError(status, code) {
  if (code === 'daily_limit') return 'Limite diário de buscas atingido';
  if (code === 'provider_unavailable') return 'A fonte de busca não respondeu';
  if (code === 'provider_rate_limit') return 'A fonte de busca atingiu um limite temporário';
  if (code === 'connection_required') return 'A fonte de busca não está configurada';
  if (code === 'storage_unavailable') return 'A busca não pôde concluir o salvamento';
  if (status === 401 || status === 403) return 'A busca não foi autorizada';
  return 'Busca não concluída';
}

export function commercialReviewQueue(rows, now = Date.now()) {
  const entries = [];
  for (const row of rows) {
    if (!row?.id || row.archived || row.contact_permission === 'denied'
      || ['handed_off', 'discarded'].includes(row.status)) continue;
    const auditTime = Date.parse(row.last_audit_at);
    const recent = row.data_quality === 'verified' && Number.isFinite(auditTime)
      && auditTime <= now && now - auditTime <= 30 * 86400000;
    const verifiedSource = typeof row.source_url === 'string' && /^https?:\/\//i.test(row.source_url);
    const qualified = row.status === 'qualified' && row.qualification?.qualified === true;
    const fit = row.qualification?.product_fit === true;
    const rank = qualified && recent && verifiedSource ? 0
      : recent && verifiedSource ? (fit ? 1 : 2)
      : verifiedSource ? 3 : 4;
    const action = rank === 0 ? 'Revisar encaminhamento ao Comercial'
      : rank <= 2 ? 'Confirmar necessidade, prazo e interesse'
      : rank === 3 ? 'Conferir fonte e atualizar auditoria' : 'Registrar uma fonte verificável';
    entries.push({ row, action, rank });
  }
  return entries.sort((a, b) => a.rank - b.rank || a.row.name.localeCompare(b.row.name, 'pt-BR'));
}
