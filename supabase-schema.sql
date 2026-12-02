begin;

create table public.pandobank_accounts (
  name text primary key
);

create table public.pandobank_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null,
  account text references public.pandobank_accounts(name),
  check ((role = 'admin' and account is null) or (role = 'reader' and account is not null))
);

create table public.pandobank_transactions (
  id uuid primary key default gen_random_uuid(),
  child text not null references public.pandobank_accounts(name),
  date date,
  note text not null default '',
  amount numeric(14,2) not null check (amount <> 0 and amount <> 'NaN'::numeric),
  import_ref text unique,
  sequence bigint generated always as identity
);

create index pandobank_transactions_account_date
  on public.pandobank_transactions (child, date, sequence);

alter table public.pandobank_accounts enable row level security;
alter table public.pandobank_access enable row level security;
alter table public.pandobank_transactions enable row level security;

revoke all on public.pandobank_accounts, public.pandobank_access, public.pandobank_transactions from public, anon, authenticated;
grant select on public.pandobank_access, public.pandobank_transactions to authenticated;
grant insert (id, child, date, note, amount), update (child, date, note, amount)
  on public.pandobank_transactions to authenticated;

create policy "Read own membership" on public.pandobank_access
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Read permitted transactions" on public.pandobank_transactions
  for select to authenticated using (exists (
    select 1 from public.pandobank_access as access
    where access.user_id = (select auth.uid())
      and (access.role = 'admin' or access.account = pandobank_transactions.child)
  ));

create policy "Admins add transactions" on public.pandobank_transactions
  for insert to authenticated with check (exists (
    select 1 from public.pandobank_access
    where user_id = (select auth.uid()) and role = 'admin'
  ));

create policy "Admins edit transactions" on public.pandobank_transactions
  for update to authenticated using (exists (
    select 1 from public.pandobank_access
    where user_id = (select auth.uid()) and role = 'admin'
  )) with check (exists (
    select 1 from public.pandobank_access
    where user_id = (select auth.uid()) and role = 'admin'
  ));

commit;
