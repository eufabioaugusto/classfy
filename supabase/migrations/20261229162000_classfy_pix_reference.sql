-- The payer's Asaas customer can differ from the subscriber on the first Pix.
alter table public.classfy_asaas_orders add column pix_reference text unique;
