-- Optional destination for an internal, locally generated QR. No public reader.
alter table public.shop_service_areas
  add column google_review_url text not null default '',
  add constraint shop_service_areas_google_review_url
    check (google_review_url = '' or
      (google_review_url !~ '[[:space:]]' and
       google_review_url ~ '^https://(g[.]page/r/[A-Za-z0-9_-]{4,128}/review|search[.]google[.]com/local/writereview[?]placeid=[A-Za-z0-9_-]{4,255})$'));
grant insert (google_review_url), update (google_review_url) on public.shop_service_areas to authenticated;
