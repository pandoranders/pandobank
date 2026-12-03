begin;

grant delete on public.pandobank_transactions to authenticated;

drop policy if exists "Admins delete transactions" on public.pandobank_transactions;
create policy "Admins delete transactions" on public.pandobank_transactions
  for delete to authenticated using (exists (
    select 1 from public.pandobank_access
    where user_id = (select auth.uid()) and role = 'admin'
  ));

commit;
