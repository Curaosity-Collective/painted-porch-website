-- Status: Applied 2026-08-16 via Lovable; recovered 2026-12-02 from supabase_migrations.schema_migrations (PPS-DEC-0029).
--
-- This change ran in production on 2026-08-16 (version 20260816013055, created_by apikey@lovable.dev)
-- but was never committed as a file. The SQL below is the single statement recorded in the
-- migration history, copied exactly. Committed so the repository matches the database; it is
-- not to be run again.
insert into public.page_status (path, status, category, note) values
  ('/blue-door-archive','draft','archived','Superseded v1 Blue Door landing kept for reference only.'),
  ('/home-v2','draft','internal','Epic ShIFt draft homepage — work in progress.'),
  ('/how-we-work','draft','internal','Epic ShIFt draft page — work in progress.'),
  ('/epic-shift','draft','internal','Epic ShIFt draft page — work in progress.'),
  ('/capabilities','draft','internal','Epic ShIFt draft page — work in progress.')
on conflict (path) do update set status = excluded.status, category = excluded.category;
