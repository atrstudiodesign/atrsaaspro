revoke execute on function public.update_commercial_proposal(uuid,text,text,uuid,uuid,date,numeric,text,text,text,text,integer,date,integer,text,text,uuid,jsonb) from anon;
revoke execute on function public.update_commercial_proposal(uuid,text,text,uuid,uuid,date,numeric,text,text,text,text,integer,date,integer,text,text,uuid,jsonb) from public;
grant execute on function public.update_commercial_proposal(uuid,text,text,uuid,uuid,date,numeric,text,text,text,text,integer,date,integer,text,text,uuid,jsonb) to authenticated;
