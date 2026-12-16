update storage.buckets
set public = true
where id = 'character-photos';

drop policy if exists "character photos are readable" on storage.objects;

create policy "character photos are publicly readable"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'character-photos');
