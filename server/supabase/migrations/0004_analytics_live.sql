create function public.analytics_live(viewer uuid default null) returns jsonb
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
          case when ev.name = 'project_open' and ev.props->>'project' in ('qizhub', 'crm', 'netverse') then ev.props->>'project' end as project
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
    revoke all on function public.analytics_live(uuid) from public, anon, authenticated;
  end if;
end
$$;
