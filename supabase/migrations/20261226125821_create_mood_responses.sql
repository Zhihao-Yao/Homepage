create table public.mood_responses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  mood text not null check (mood in ('groovy','curious','peaceful','inspired','other')),
  custom_mood text,
  constraint valid_custom_mood check (
    (mood = 'other' and custom_mood is not null and char_length(btrim(custom_mood)) between 1 and 100)
    or (mood <> 'other' and custom_mood is null)
  )
);

alter table public.mood_responses enable row level security;
revoke all on public.mood_responses from anon, authenticated;
grant select (created_at, mood, custom_mood), insert (mood, custom_mood)
  on public.mood_responses to anon, authenticated;

create policy "public read moods" on public.mood_responses
  for select to anon, authenticated using (true);
create policy "public submit moods" on public.mood_responses
  for insert to anon, authenticated with check (true);

create index mood_responses_created_at_idx on public.mood_responses (created_at);
