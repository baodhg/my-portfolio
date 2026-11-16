create table public.visits (
  id uuid primary key,
  visitor_id uuid not null,
  started_at timestamptz not null default now(),
  ip inet,
  country text,
  region text,
  city text,
  timezone text,
  asn integer,
  as_org text,
  colo text,
  user_agent text,
  browser text,
  os text,
  device text,
  language text,
  screen text,
  referrer text,
  referrer_host text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_term text,
  utm_content text,
  zarsrc text,
  landing_path text,
  query text,
  is_bot boolean not null default false
);

create index visits_started_at on public.visits (started_at);
create index visits_visitor_id on public.visits (visitor_id);

create table public.events (
  id bigint generated always as identity primary key,
  visit_id uuid not null references public.visits (id) on delete cascade,
  at timestamptz not null default now(),
  name text not null check (name in ('view', 'enter_room', 'mode_change', 'project_open', 'link_click', 'leave')),
  props jsonb not null default '{}'::jsonb
);

create index events_visit_id on public.events (visit_id);
create index events_name_at on public.events (name, at);

alter table public.visits enable row level security;
alter table public.events enable row level security;

create function public.visit_source(utm_source text, zarsrc text, referrer_host text) returns text
language sql immutable
as $$
  select coalesce(utm_source, case when zarsrc is not null then 'zalo' end, referrer_host, 'direct')
$$;

create view public.daily_views with (security_invoker = true) as
select
  (v.started_at at time zone 'Asia/Ho_Chi_Minh')::date as day,
  count(*) as views,
  count(distinct v.visitor_id) as visitors
from public.visits v
where not v.is_bot
group by 1
order by 1 desc;

create view public.traffic_sources with (security_invoker = true) as
select
  public.visit_source(v.utm_source, v.zarsrc, v.referrer_host) as source,
  count(*) as views,
  count(distinct v.visitor_id) as visitors
from public.visits v
where not v.is_bot
group by 1
order by 2 desc, 1;

create view public.link_clicks with (security_invoker = true) as
select
  e.props ->> 'href' as href,
  count(*) as clicks,
  count(distinct v.visitor_id) as visitors
from public.events e
join public.visits v on v.id = e.visit_id
where e.name = 'link_click' and not v.is_bot
group by 1
order by 2 desc, 1;

create view public.project_opens with (security_invoker = true) as
select
  e.props ->> 'project' as project,
  count(*) as opens,
  count(distinct v.visitor_id) as visitors
from public.events e
join public.visits v on v.id = e.visit_id
where e.name = 'project_open' and not v.is_bot
group by 1
order by 2 desc, 1;

create view public.countries with (security_invoker = true) as
select
  coalesce(v.country, 'unknown') as country,
  count(*) as views,
  count(distinct v.visitor_id) as visitors
from public.visits v
where not v.is_bot
group by 1
order by 2 desc, 1;

create function public.analytics_summary() returns jsonb
language sql stable
as $$
  select jsonb_build_object(
    'views', (select count(*) from public.visits where not is_bot),
    'visitors', (select count(distinct visitor_id) from public.visits where not is_bot),
    'since', (select min(started_at) from public.visits where not is_bot),
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object('country', c.country, 'views', c.views) order by c.views desc, c.country)
      from (select country, views from public.countries limit 10) c
    ), '[]'::jsonb)
  )
$$;

create function public.analytics_stats(range_from timestamptz, range_to timestamptz) returns jsonb
language sql stable
as $$
  with picked as (
    select * from public.visits
    where not is_bot and started_at >= range_from and started_at < range_to
  ),
  picked_events as (
    select e.*, p.visitor_id from public.events e join picked p on p.id = e.visit_id
  )
  select jsonb_build_object(
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'views', d.views, 'visitors', d.visitors) order by d.day)
      from (
        select (started_at at time zone 'Asia/Ho_Chi_Minh')::date as day, count(*) as views, count(distinct visitor_id) as visitors
        from picked group by 1
      ) d
    ), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object('source', s.source, 'views', s.views) order by s.views desc, s.source)
      from (select public.visit_source(p.utm_source, p.zarsrc, p.referrer_host) as source, count(*) as views from picked p group by 1) s
    ), '[]'::jsonb),
    'links', coalesce((
      select jsonb_agg(jsonb_build_object('href', l.href, 'clicks', l.clicks) order by l.clicks desc, l.href)
      from (select props ->> 'href' as href, count(*) as clicks from picked_events where name = 'link_click' group by 1) l
    ), '[]'::jsonb),
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object('country', c.country, 'views', c.views) order by c.views desc, c.country)
      from (select coalesce(country, 'unknown') as country, count(*) as views from picked group by 1) c
    ), '[]'::jsonb),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object('project', o.project, 'opens', o.opens) order by o.opens desc, o.project)
      from (select props ->> 'project' as project, count(*) as opens from picked_events where name = 'project_open' group by 1) o
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('name', n.name, 'count', n.count) order by n.count desc, n.name)
      from (select name, count(*) as count from picked_events group by 1) n
    ), '[]'::jsonb)
  )
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.visits, public.events from anon, authenticated;
    revoke all on public.daily_views, public.traffic_sources, public.link_clicks, public.project_opens, public.countries from anon, authenticated;
    revoke all on function public.analytics_summary() from public, anon, authenticated;
    revoke all on function public.analytics_stats(timestamptz, timestamptz) from public, anon, authenticated;
    revoke all on function public.visit_source(text, text, text) from public, anon, authenticated;
  end if;
end
$$;
