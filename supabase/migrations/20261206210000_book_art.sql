-- Book art: pictures the whole-book importer cuts out of the DM's own PDFs (monster art,
-- item drawings, scenes). Private to the DM who imported them, like the book's entries.
-- Files live in the private Storage bucket "book-art" under "<owner_id>/<source_id>/<id>.webp".

create table public.book_art (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_id uuid not null references public.content_sources (id) on delete cascade,
  -- The entry it was matched to, when the importer found one near it.
  entry_id uuid references public.compendium_entries (id) on delete set null,
  queue_id uuid references public.import_queue (id) on delete set null,
  -- The matched entry's name, or "<book>, page N" when it stands alone. Searched by the picker.
  title text not null check (length(title) between 1 and 200),
  pdf_page int check (pdf_page > 0),
  book_page int check (book_page > 0),
  path text not null unique check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'),
  width int check (width between 1 and 10000),
  height int check (height between 1 and 10000),
  bytes int not null default 0 check (bytes >= 0),
  created_at timestamptz not null default now(),
  -- Re-importing a page doesn't pile up copies of the same picture.
  unique (source_id, pdf_page, title)
);
create index book_art_owner_idx on public.book_art (owner_id);
create index book_art_entry_idx on public.book_art (entry_id);
create index book_art_queue_idx on public.book_art (queue_id);
create index book_art_title_trgm_idx on public.book_art using gin (title extensions.gin_trgm_ops);

alter table public.book_art enable row level security;
create policy book_art_owner on public.book_art for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.content_sources s where s.id = source_id and s.owner_id = (select auth.uid()))
  );
revoke all on public.book_art from anon;
grant select, insert, update, delete on public.book_art to authenticated;

-- Storage: private bucket, WebP only, 5 MB per picture. The first folder is the owner.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-art', 'book-art', false, 5242880, array['image/webp'])
on conflict (id) do nothing;

create policy book_art_bucket_select on storage.objects for select to authenticated
  using (bucket_id = 'book-art' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy book_art_bucket_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'book-art' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy book_art_bucket_update on storage.objects for update to authenticated
  using (bucket_id = 'book-art' and split_part(name, '/', 1) = (select auth.uid())::text)
  with check (bucket_id = 'book-art' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy book_art_bucket_delete on storage.objects for delete to authenticated
  using (bucket_id = 'book-art' and split_part(name, '/', 1) = (select auth.uid())::text);
