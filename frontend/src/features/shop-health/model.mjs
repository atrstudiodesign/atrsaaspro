const definitions = [
  { key:"catalog", title:"Catálogo interno", section:"catalogo", endpoints:["/services", "/shop-catalog"],
    valid:([services, selected])=>Array.isArray(services)&&Array.isArray(selected?.service_ids) },
  { key:"orders", title:"Pedidos e onboarding", section:"pedidos", endpoints:["/shop-orders"],
    valid:([data])=>Array.isArray(data?.orders) },
  { key:"demands", title:"Triagem de demandas", section:"demandas", endpoints:["/shop-site-demands"],
    valid:([data])=>Array.isArray(data?.demands) },
  { key:"portfolio", title:"Portfólio do site", section:"clientes-site", endpoints:["/shop-portfolio"],
    valid:([data])=>Array.isArray(data?.entries) },
];

export const healthSources = access => definitions.filter(({ key })=>access?.[key]===true);

export async function checkShopSource(source, read, now = () => performance.now()) {
  const start = now();
  try {
    const responses = await Promise.all(source.endpoints.map(read));
    return source.valid(responses)
      ? { state:"confirmed", elapsed:Math.max(0,Math.round(now()-start)) }
      : { state:"invalid" };
  } catch (error) {
    const status=error?.response?.status;
    return { state:status===401||status===403?"restricted":"unavailable" };
  }
}
