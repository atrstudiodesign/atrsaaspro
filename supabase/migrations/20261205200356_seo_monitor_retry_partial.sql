create or replace function public.seo_monitor_due_sites()
returns setof public.seo_sites language sql stable security invoker set search_path=public as $$
select s.* from public.seo_sites s
where s.status='active' and s.monitor_config @> '{"scheduled":true}'
and not exists (
 select 1 from public.seo_monitor_runs r where r.site_id=s.id and r.site_domain=s.domain
 and r.hour_bucket=date_trunc('hour',now()) and r.status in ('running','complete')
)
order by (select max(r.created_at) from public.seo_monitor_runs r where r.site_id=s.id) nulls first,s.id
limit 4
$$;
