create table public.npm_downloads (
  package text not null,
  day date not null,
  downloads integer not null check (downloads >= 0),
  primary key (package, day)
);

alter table public.npm_downloads enable row level security;

create function public.npm_downloads_save(batch jsonb) returns void
language sql volatile
as $$
  insert into public.npm_downloads (package, day, downloads)
  select batch->>'package', (d->>'day')::date, (d->>'downloads')::int
  from jsonb_array_elements(batch->'days') d
  on conflict (package, day) do update set downloads = excluded.downloads;
$$;

create function public.npm_summary(pkg text, as_of date default (now() at time zone 'Asia/Ho_Chi_Minh')::date) returns jsonb
language sql stable
as $$
  select jsonb_build_object(
    'total', coalesce((select sum(downloads)::int from public.npm_downloads where package = pkg and day <= as_of), 0),
    'last30', coalesce((select sum(downloads)::int from public.npm_downloads where package = pkg and day > as_of - 30 and day <= as_of), 0),
    'since', (select min(day)::text from public.npm_downloads where package = pkg and downloads > 0),
    'weeks', (
      select jsonb_agg(jsonb_build_object('week', w.week::date::text, 'downloads', coalesce(n.downloads, 0)) order by w.week)
      from generate_series(date_trunc('week', as_of)::date - 25 * 7, date_trunc('week', as_of)::date, interval '7 days') as w(week)
      left join (
        select date_trunc('week', day)::date as week, sum(downloads)::int as downloads
        from public.npm_downloads
        where package = pkg and day <= as_of
        group by 1
      ) n on n.week = w.week::date
    )
  )
$$;

create table public.flow_snapshots (
  id bigint generated always as identity primary key,
  taken_at timestamptz not null default now(),
  body jsonb not null
);

create index flow_snapshots_taken_at on public.flow_snapshots (taken_at desc, id desc);

alter table public.flow_snapshots enable row level security;

create function public.flow_snapshot_save(snapshot jsonb, keep integer default 48) returns void
language sql volatile
as $$
  insert into public.flow_snapshots (body) values (snapshot);
  delete from public.flow_snapshots
  where id not in (select id from public.flow_snapshots order by taken_at desc, id desc limit keep);
$$;

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  happened_on date not null,
  project text not null check (project ~ '^[a-z0-9-]{1,40}$'),
  title text not null check (length(title) between 1 and 160),
  metric text check (metric is null or length(metric) <= 60),
  value numeric,
  unit text check (unit is null or length(unit) <= 16),
  link text check (link is null or (link ~ '^https://' and length(link) <= 512)),
  created_at timestamptz not null default now()
);

create index achievements_happened_on on public.achievements (happened_on desc, created_at desc);

alter table public.achievements enable row level security;

create or replace function public.analytics_live(viewer uuid default null) returns jsonb
language sql stable
as $$
  with firsts as (
    select visitor_id, min(started_at) as first_seen
    from public.visits
    where not is_bot
    group by visitor_id
  )
  select jsonb_build_object(
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object('country', c.country, 'views', c.views) order by c.views desc, c.country)
      from (
        select country, count(*)::int as views
        from public.visits
        where not is_bot and country is not null
        group by country
        order by views desc, country
        limit 10
      ) c
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('name', e.name, 'country', e.country, 'minutesAgo', e.minutes_ago, 'project', e.project) order by e.at desc)
      from (
        select ev.name, v.country, ev.at,
          greatest(0, floor(extract(epoch from (now() - ev.at)) / 60))::int as minutes_ago,
          case when ev.name = 'project_open' and ev.props->>'project' in ('flow', 'qizhub', 'crm', 'netverse') then ev.props->>'project' end as project
        from public.events ev
        join public.visits v on v.id = ev.visit_id
        where not v.is_bot and ev.name in ('enter_room', 'project_open', 'mode_change', 'link_click')
        order by ev.at desc
        limit 20
      ) e
    ), '[]'::jsonb),
    'visitors', (select count(*)::int from firsts),
    'you', case
      when viewer is null then null
      when exists (select 1 from firsts where visitor_id = viewer) then
        jsonb_build_object('number', (select count(*)::int + 1 from firsts f, firsts mine where mine.visitor_id = viewer and f.first_seen < mine.first_seen))
      else jsonb_build_object('number', (select count(*)::int + 1 from firsts))
    end
  )
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.npm_downloads, public.flow_snapshots, public.achievements from anon, authenticated;
    revoke all on function public.npm_downloads_save(jsonb), public.npm_summary(text, date), public.flow_snapshot_save(jsonb, integer), public.analytics_live(uuid) from public, anon, authenticated;
  end if;
end
$$;
