create table public.github_snapshots (
  id bigint generated always as identity primary key,
  taken_at timestamptz not null default now(),
  body jsonb not null
);

create index github_snapshots_taken_at on public.github_snapshots (taken_at desc, id desc);

alter table public.github_snapshots enable row level security;

create function public.github_snapshot_save(snapshot jsonb, keep integer default 48) returns void
language sql volatile
as $$
  insert into public.github_snapshots (body) values (snapshot);
  delete from public.github_snapshots
  where id not in (select id from public.github_snapshots order by taken_at desc, id desc limit keep);
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.github_snapshots from anon, authenticated;
    revoke all on function public.github_snapshot_save(jsonb, integer) from public, anon, authenticated;
  end if;
end
$$;
