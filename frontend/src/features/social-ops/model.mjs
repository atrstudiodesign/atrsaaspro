export function summarizeEditorial(posts, statuses, now) {
  const counts = Object.fromEntries(statuses.map(([id]) => [id, 0]));
  let active = 0;
  for (const post of posts) {
    if (Object.hasOwn(counts, post.status)) counts[post.status]++;
    if (post.status !== "cancelled") active++;
  }
  const ready = counts.approved + counts.scheduled;
  const upcoming = posts
    .filter(post => post.status === "scheduled" && Date.parse(post.scheduled_at) >= now)
    .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at))
    .slice(0, 4);
  const recent = posts
    .filter(post => Number.isFinite(Date.parse(post.updated_at || post.created_at)))
    .sort((a, b) => Date.parse(b.updated_at || b.created_at) - Date.parse(a.updated_at || a.created_at))
    .slice(0, 4);
  return { counts, active, ready, progress: active ? Math.round(ready / active * 100) : null, upcoming, recent };
}
