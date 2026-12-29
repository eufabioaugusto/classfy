-- A single delivery record per settled Asaas invoice, including installments.
create table public.classfy_billing_mail (
  invoice_id text primary key references public.classfy_invoices(invoice_id),
  activation boolean not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  resend_id text unique
);
alter table public.classfy_billing_mail enable row level security;
revoke all on public.classfy_billing_mail from public,anon,authenticated,service_role;
grant select,update(sent_at,resend_id) on public.classfy_billing_mail to service_role;

create function public.classfy_queue_billing_mail() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  insert into public.classfy_billing_mail(invoice_id,activation)
  values(new.invoice_id,not exists (
    select 1 from public.classfy_invoices
    where subscription_id=new.subscription_id and invoice_id<>new.invoice_id
  ));
  return new;
end;
$$;
revoke all on function public.classfy_queue_billing_mail() from public,anon,authenticated;
create trigger classfy_queue_billing_mail after insert on public.classfy_invoices
for each row when (new.invoice_id like 'asaas:%') execute function public.classfy_queue_billing_mail();
