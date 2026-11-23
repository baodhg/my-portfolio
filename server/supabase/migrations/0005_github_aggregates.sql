create table public.github_aggregates (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  body jsonb not null
);

create index github_aggregates_received_at on public.github_aggregates (received_at desc, id desc);

alter table public.github_aggregates enable row level security;

create function public.github_aggregate_save(aggregate jsonb, keep integer default 30) returns void
language sql volatile
as $$
  insert into public.github_aggregates (body) values (aggregate);
  delete from public.github_aggregates
  where id not in (select id from public.github_aggregates order by received_at desc, id desc limit keep);
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.github_aggregates from anon, authenticated;
    revoke all on function public.github_aggregate_save(jsonb, integer) from public, anon, authenticated;
  end if;
end
$$;
