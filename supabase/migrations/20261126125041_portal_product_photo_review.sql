create or replace function public.portal_product_photo_changed() returns trigger
language plpgsql set search_path='' as $$
begin
 if TG_OP='DELETE' then
  if OLD.product_slot is not null and OLD.mime_type like 'image/%' then
   update public.project_portal_product_slots set completed=false,updated_at=clock_timestamp()
   where project_id=OLD.project_id and tenant_id=OLD.tenant_id and client_id=OLD.client_id and slot=OLD.product_slot;
  end if;
  return OLD;
 else
  if NEW.product_slot is not null and NEW.mime_type like 'image/%' then
   update public.project_portal_product_slots set completed=false,updated_at=clock_timestamp()
   where project_id=NEW.project_id and tenant_id=NEW.tenant_id and client_id=NEW.client_id and slot=NEW.product_slot;
  end if;
  return NEW;
 end if;
end $$;
create trigger portal_product_photo_review after insert or delete on public.project_portal_files for each row execute function public.portal_product_photo_changed();
