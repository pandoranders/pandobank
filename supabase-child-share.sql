begin;

create table if not exists public.pandobank_share_links (
  account text primary key references public.pandobank_accounts(name),
  token uuid not null unique default gen_random_uuid()
);

alter table public.pandobank_share_links enable row level security;
revoke all on public.pandobank_share_links from public, anon, authenticated;
grant select on public.pandobank_share_links to authenticated;

drop policy if exists "Admins read share links" on public.pandobank_share_links;
create policy "Admins read share links" on public.pandobank_share_links
  for select to authenticated using (exists (
    select 1 from public.pandobank_access
    where user_id = (select auth.uid()) and role = 'admin'
  ));

insert into public.pandobank_share_links (account)
select name from public.pandobank_accounts
on conflict (account) do nothing;

create or replace function public.pandobank_read_shared_transactions(
  share_token uuid, account_name text, after_sequence bigint default 0
)
returns table (date date, note text, amount numeric, sequence bigint)
language sql stable security definer set search_path = ''
as $$
  select tx.date, tx.note, tx.amount, tx.sequence
  from public.pandobank_share_links as link
  join public.pandobank_transactions as tx on tx.child = link.account
  where link.token = share_token and link.account = account_name
    and tx.sequence > after_sequence
  order by tx.sequence
  limit 250;
$$;

create or replace function public.pandobank_valid_share_link(share_token uuid, account_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.pandobank_share_links
    where token = share_token and account = account_name
  );
$$;

revoke all on function public.pandobank_read_shared_transactions(uuid, text, bigint) from public, anon, authenticated;
revoke all on function public.pandobank_valid_share_link(uuid, text) from public, anon, authenticated;
grant execute on function public.pandobank_read_shared_transactions(uuid, text, bigint) to anon, authenticated;
grant execute on function public.pandobank_valid_share_link(uuid, text) to anon, authenticated;

commit;
