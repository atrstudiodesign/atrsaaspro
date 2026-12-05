export function robotsAllowed(text, path) {
  const groups = [];
  let group;
  for (const line of text.split(/\r?\n/)) {
    const entry = line.split("#", 1)[0].match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!entry) continue;
    const [, directive, value] = entry;
    const key = directive.toLowerCase();
    if (key === "user-agent") {
      if (!group || group.rules.length) groups.push(group = { agents: [], rules: [] });
      group.agents.push(value.toLowerCase());
    } else if (group && /^(allow|disallow)$/.test(key) && value) {
      group.rules.push({ allow: key === "allow", value });
    }
  }
  const specific = groups.filter(({ agents }) => agents.includes("atrstudioseo"));
  const relevant = specific.length ? specific : groups.filter(({ agents }) => agents.includes("*"));
  const rules = relevant.flatMap(group => group.rules).filter(({ value }) => {
    const end = value.endsWith("$");
    const pattern = (end ? value.slice(0, -1) : value).split("*")
      .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*");
    return new RegExp("^" + pattern + (end ? "$" : "")).test(path);
  });
  rules.sort((a, b) => b.value.length - a.value.length || Number(b.allow) - Number(a.allow));
  return rules[0]?.allow ?? true;
}

export function changedFields(before, after) {
  const stable = value => JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
      : item);
  return [...new Set([...Object.keys(before||{}),...Object.keys(after)])].filter(key => stable(before?.[key]) !== stable(after[key]));
}

export function estimateImpact({ observation, points, channel, completeThrough, unstableUrls }) {
  const shift = (date, days) => new Date(Date.parse(date + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);
  const day = observation.observed_at.slice(0, 10);
  const beforeStart = shift(day, -28), afterEnd = shift(day, 14);
  const period = { beforeStart, beforeEnd: shift(day, -1), afterStart: shift(day, 1), afterEnd };
  if (!completeThrough || completeThrough < afterEnd) return { status: "measuring", period };
  const byPage = new Map();
  for (const point of points) {
    if (point.channel !== channel || point.date < beforeStart || point.date > afterEnd || point.date === day) continue;
    if (!byPage.has(point.url)) byPage.set(point.url, { before: 0, after: 0, beforeDays: 0, afterDays: 0 });
    const tally = byPage.get(point.url);
    const key = point.date < day ? "before" : "after";
    tally[key] += point.clicks;
    tally[key + "Days"]++;
  }
  const target = byPage.get(observation.url);
  const insufficient = reason => ({ status: "insufficient", period, reason });
  if (!target || target.beforeDays !== 28 || target.afterDays !== 14 || target.before < 28) return insufficient("Série da página incompleta ou baixo volume.");
  const controls = [...byPage.entries()].filter(([url, row]) => url !== observation.url && !unstableUrls.includes(url) &&
    row.beforeDays === 28 && row.afterDays === 14 && row.before >= target.before / 2 && row.before <= target.before * 2);
  if (controls.length < 3) return insufficient("Menos de três páginas comparáveis com histórico completo.");
  const rates = controls.map(([, row]) => row.after / row.before).sort((a, b) => a - b);
  const expected = Math.round(target.before * rates[Math.floor(rates.length / 2)]);
  const margin = Math.max(5, Math.sqrt(expected) * 2, expected * .15);
  const lower = Math.max(0, Math.floor(Math.min(expected - margin, target.before * rates[0])));
  const upper = Math.ceil(Math.max(expected + margin, target.before * rates.at(-1)));
  return { period, observed: target.after, expected, lower, upper, controls: controls.length,
    status: target.after > upper ? "increase" : target.after < lower ? "decrease" : "unclear" };
}
