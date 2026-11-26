alter table public.service_report_items drop constraint if exists service_report_items_source_type_check;
alter table public.service_report_items add constraint service_report_items_source_type_check check (source_type in ('task','service_order','project','ticket','manual'));
