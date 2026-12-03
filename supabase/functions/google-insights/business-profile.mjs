// Public API metric identifiers. The Google response omits value for a dated zero.
export const businessProvider = "google_business_profile";
export const businessScope = "https://www.googleapis.com/auth/business.manage";
export const locationPattern = /^locations\/[0-9]{1,30}$/;
const metricGroups = {
  search_views: ["BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH"],
  maps_views: ["BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_MAPS"],
  website_clicks: ["WEBSITE_CLICKS"],
  call_clicks: ["CALL_CLICKS"],
  directions: ["BUSINESS_DIRECTION_REQUESTS"],
};
const metrics = Object.values(metricGroups).flat();

export function businessMetricsUrl(location, start, end) {
  if (!locationPattern.test(location)) throw new Error("Ficha inválida.");
  const url = new URL("https://businessprofileperformance.googleapis.com/v1/" + location + ":fetchMultiDailyMetricsTimeSeries");
  for (const metric of metrics) url.searchParams.append("dailyMetrics", metric);
  for (const [which, date] of [["start", start], ["end", end]]) {
    const [year, month, day] = date.split("-");
    for (const [field, value] of Object.entries({ year, month, day }))
      url.searchParams.set("dailyRange." + which + "_date." + field, String(Number(value)));
  }
  return url.toString();
}

export function readBusinessMetrics(response, start, end) {
  const rows = new Map();
  for (const group of response?.multiDailyMetricTimeSeries ?? []) {
    for (const item of group.dailyMetricTimeSeries ?? []) {
      if (!metrics.includes(item.dailyMetric) || item.dailySubEntityType) continue;
      for (const observation of item.timeSeries?.datedValues ?? []) {
        const { year, month, day } = observation.date ?? {};
        if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1 || day > 31) continue;
        const date = [year, String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
        if (date < start || date > end) continue;
        const value = observation.value === undefined ? 0 : Number(observation.value);
        if (!Number.isSafeInteger(value) || value < 0 || observation.value === null) continue;
        if (!rows.has(date)) rows.set(date, {});
        rows.get(date)[item.dailyMetric] = value;
      }
    }
  }
  const daily = [...rows].sort(([a], [b]) => a.localeCompare(b)).map(([date, values]) => {
    const row = { date };
    for (const [key, parts] of Object.entries(metricGroups)) {
      if (parts.every(part => Object.hasOwn(values, part))) row[key] = parts.reduce((sum, part) => sum + values[part], 0);
    }
    return row;
  }).filter(row => Object.keys(row).length > 1);
  const totals = {};
  for (const key of Object.keys(metricGroups)) {
    const values = daily.filter(row => Object.hasOwn(row, key));
    if (values.length) totals[key] = values.reduce((sum, row) => sum + row[key], 0);
  }
  return { ...totals, daily };
}
