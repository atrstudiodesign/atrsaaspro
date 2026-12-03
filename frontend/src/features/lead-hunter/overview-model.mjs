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
