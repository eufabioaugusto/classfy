grant select(paid_at, gross_cents, period_end, subscription_id) on public.classfy_invoices to authenticated;
create policy classfy_asaas_own_invoice on public.classfy_invoices for select to authenticated
using (subscription_id like 'asaas:%' and exists (
  select 1 from public.classfy_memberships m
  where m.subscription_id=classfy_invoices.subscription_id and m.subscriber_id=auth.uid()
));
