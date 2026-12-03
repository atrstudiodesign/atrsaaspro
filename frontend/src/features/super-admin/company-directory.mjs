const fold = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

export function filterCompanies(companies, query, status) {
  const term = fold(query);
  return companies
    .filter((row) => row?.id && (!status || row.status === status)
      && (!term || [row.name, row.legal_name, row.email, row.niche_code].some((value) => fold(value).includes(term))))
    .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""), "pt-BR"));
}

export function companyMemberships(memberships, companyId) {
  const counts = { active: 0, inactive: 0, unknown: 0 };
  if (!companyId) return counts;
  for (const row of memberships) {
    if (row?.tenant_id !== companyId) continue;
    if (row.is_active === true) counts.active++;
    else if (row.is_active === false) counts.inactive++;
    else counts.unknown++;
  }
  return counts;
}
