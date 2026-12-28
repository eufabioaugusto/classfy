-- Only the catalogue changes. Existing checkouts and invoices retain their original totals.
update public.classfy_prices
set cents = (case plan when 'fundador' then 990 when 'standard' then 990 when 'plus' then 1990 when 'premium' then 3990 end)
          * (case period when 'annual' then 10 else 1 end)
where plan in ('fundador','standard','plus','premium');
