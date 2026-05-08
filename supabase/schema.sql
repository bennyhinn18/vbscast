create table if not exists public.vbs_days (
  id text primary key,
  title text not null,
  verse_reference text not null,
  verse_text text not null,
  theme_color text not null default '#ff4f8b',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_state (
  id text primary key default 'live',
  state jsonb not null default '{
    "mode": "game",
    "sub_mode": "verse_reveal",
    "scores": { "daniel": 0, "ruth": 0 },
    "animation": null,
    "sound_enabled": true,
    "lyrics": { "url": "https://example.com" },
    "active_day": "day-1",
    "verse_reveal": { "revealed_count": 0 }
  }'::jsonb,
  updated_at timestamptz not null default now(),
  constraint single_live_state check (id = 'live')
);

alter table public.game_state replica identity full;
alter table public.vbs_days replica identity full;

alter publication supabase_realtime add table public.game_state;
alter publication supabase_realtime add table public.vbs_days;

insert into public.vbs_days (id, title, verse_reference, verse_text, theme_color)
values
  ('day-1', 'Come To Jesus', 'Matthew 11:28', 'Come to me, all you who are weary and burdened, and I will give you rest.', '#ff4f8b'),
  ('day-2', 'Brave Hearts', 'Joshua 1:9', 'Be strong and courageous. Do not be afraid; do not be discouraged, for the Lord your God will be with you wherever you go.', '#24b8ff'),
  ('day-3', 'Shine Bright', 'Matthew 5:16', 'Let your light shine before others, that they may see your good deeds and glorify your Father in heaven.', '#ffc928')
on conflict (id) do update
set
  title = excluded.title,
  verse_reference = excluded.verse_reference,
  verse_text = excluded.verse_text,
  theme_color = excluded.theme_color,
  updated_at = now();

insert into public.game_state (id)
values ('live')
on conflict (id) do nothing;

update public.game_state
set
  state = jsonb_set(
    state #- '{scores,david}',
    '{scores,daniel}',
    coalesce(state #> '{scores,daniel}', state #> '{scores,david}', '0'::jsonb),
    true
  ),
  updated_at = now()
where id = 'live'
  and state #> '{scores,david}' is not null;

alter table public.game_state enable row level security;
alter table public.vbs_days enable row level security;

create policy "Allow anon read game state"
  on public.game_state for select
  to anon
  using (true);

create policy "Allow anon write game state"
  on public.game_state for insert
  to anon
  with check (id = 'live');

create policy "Allow anon update game state"
  on public.game_state for update
  to anon
  using (id = 'live')
  with check (id = 'live');

create policy "Allow anon read VBS days"
  on public.vbs_days for select
  to anon
  using (true);
