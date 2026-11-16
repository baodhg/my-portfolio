create table public.profile_views (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  page text not null default 'github',
  user_agent text,
  colo text
);

create index profile_views_page_at on public.profile_views (page, at);

alter table public.profile_views enable row level security;

create function public.profile_card() returns jsonb
language sql stable
as $$
  select jsonb_build_object(
    'profileViews', (select count(*) from public.profile_views where page = 'github'),
    'profileViewsToday', (
      select count(*) from public.profile_views
      where page = 'github' and (at at time zone 'Asia/Ho_Chi_Minh')::date = (now() at time zone 'Asia/Ho_Chi_Minh')::date
    ),
    'portfolioViews', (select count(*) from public.visits where not is_bot),
    'visitors', (select count(distinct visitor_id) from public.visits where not is_bot),
    'fromGithub', (select count(*) from public.visits where not is_bot and (utm_source = 'github' or referrer_host = 'github.com')),
    'countries', (select count(distinct country) from public.visits where not is_bot and country is not null)
  )
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.profile_views from anon, authenticated;
    revoke all on function public.profile_card() from public, anon, authenticated;
  end if;
end
$$;
