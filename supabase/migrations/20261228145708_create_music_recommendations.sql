create table public.music_recommendations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  song text not null check (char_length(song) between 1 and 160 and song ~ '[^[:space:]]')
);

alter table public.music_recommendations enable row level security;
revoke all on public.music_recommendations from public, anon, authenticated;
grant insert (song) on public.music_recommendations to anon;
create policy "Visitors can recommend a song"
  on public.music_recommendations for insert to anon
  with check (song ~ '[^[:space:]]' and char_length(song) <= 160);
