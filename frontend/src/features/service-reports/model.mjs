export const reportStatuses = { draft:"Rascunho", issued:"Emitido", delivered:"Entregue ao cliente", archived:"Arquivado" };

const fold = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function filterServiceReports(reports, names, { query = "", clientId = "", status = "" } = {}) {
  const term = fold(query);
  return reports.filter(report => (!clientId || report.client_id === clientId)
    && (!status || report.status === status)
    && (!term || fold([report.title, report.report_number, names.get(report.client_id)].join(" ")).includes(term)));
}

export function summarizeServiceReports(reports) {
  const stages = Object.fromEntries(Object.keys(reportStatuses).map(key => [key, 0]));
  let items = 0;
  let other = 0;
  for (const report of reports) {
    if (Object.hasOwn(stages, report.status)) stages[report.status] += 1;
    else other += 1;
    const count = Number(report.total_items);
    if (Number.isSafeInteger(count) && count >= 0) items += count;
  }
  return { total: reports.length, stages, other, items };
}

export function toggleReportStatus(current, selected) {
  if (!Object.hasOwn(reportStatuses, selected)) return current;
  return current === selected ? "" : selected;
}
