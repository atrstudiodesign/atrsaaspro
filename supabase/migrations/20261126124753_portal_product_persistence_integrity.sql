alter table public.project_portal_product_slots add column if not exists request_id uuid;
create unique index if not exists project_portal_product_request_unique on public.project_portal_product_slots(project_id,request_id) where request_id is not null;
alter table public.project_portal_product_slots add constraint project_portal_product_data_object check (jsonb_typeof(product_data)='object') not valid;
alter table public.project_portal_product_slots validate constraint project_portal_product_data_object;
create index if not exists project_portal_files_product_idx on public.project_portal_files(project_id,product_slot);
alter table public.project_portal_files add constraint project_portal_files_product_fk foreign key (project_id,product_slot) references public.project_portal_product_slots(project_id,slot) on delete restrict not valid;
alter table public.project_portal_files validate constraint project_portal_files_product_fk;
