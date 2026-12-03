export function shopCatalogRows(items, selectedIds) {
  const listed = new Set(selectedIds);
  const available = [], paused = [], candidates = [];
  for (const item of items) {
    if (!item?.id) continue;
    if (!listed.has(item.id)) {
      if (item.active === true) candidates.push(item);
    } else if (item.active === true) available.push(item);
    else paused.push(item);
  }
  return { available, paused, candidates };
}

export function shopSelectionsFromResponse(value) {
  if (!Array.isArray(value?.service_ids) || value.service_ids.some(id=>typeof id!=="string"||!id)) {
    throw new Error("Seleção da loja não confirmada");
  }
  return [...new Set(value.service_ids)];
}
