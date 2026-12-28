-- Distinguish events in the same database transaction for closed-cycle reconciliation.
alter table public.classfy_invoice_reversals alter column created_at set default clock_timestamp();
create or replace function public.classfy_close_funds() returns trigger language plpgsql security definer set search_path=public as $$
declare paid numeric; royalty jsonb;
begin
 if old.status='closed' or new.status<>'closed' then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('classfy-points:'||new.year_month,0));
 select points_net/100.0 into paid from public.classfy_fund_reconciliation where year_month=new.year_month;
 paid:=coalesce(paid,0);
 if paid>new.prm then raise exception 'points_over_fund'; end if;
 new.closed_at:=clock_timestamp();
 new.distributed_amount:=paid;
 royalty:=public.classfy_close_royalties(new.year_month);
 new.settings_snapshot:=jsonb_build_object('pool_percentage',25,'distribution','verified_events','royalties',royalty);
 return new;
end;
$$;
