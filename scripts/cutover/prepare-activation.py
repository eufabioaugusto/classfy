"""Assemble review files only. Never connect to a DB or execute statements."""
from hashlib import sha256
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/cutover'
sources = {}
for line in (OUT / 'migrations.sha256').read_text().splitlines():
    digest, name = line.split()
    source = ROOT / name
    assert source.parent == ROOT / 'supabase/migrations'
    assert sha256(source.read_bytes()).hexdigest() == digest, source.name
    sources[source.name[:14]] = source.read_text()

def section(version, start, end):
    text = sources['20261228'+version]
    pos = text.index(start)
    return text[pos:text.index(end, pos)].strip()

parts = [
    section('173000','create table public.classfy_devices','create function public.classfy_device_session'),
    section('143000','create table public.classfy_creator_terms','grant select, insert on'),
    section('150000','create table public.classfy_prices','grant select on public.classfy_prices'),
    section('174000','create table public.classfy_profile_badges','-- Match the immutable checkout snapshot'),
    section('151000','create table public.classfy_point_rules','grant select on public.classfy_point_awards'),
    section('153000','create table public.classfy_creator_pieces','grant select on public.classfy_creator_pieces'),
    section('165000','create table public.classfy_points_reserves','grant select on public.classfy_points_reserves'),
    section('161000','create table public.classfy_invoice_payments','grant select on public.classfy_invoice_payments'),
]
columns = [
    'alter table public.waitlist add column pitch text;',
    'alter table public.creator_requests add column waitlist_id uuid, add column modality text;',
    'alter table public.contents add column sample_format text, add column minimum_tier text;',
    'alter table public.courses add column minimum_tier text;',
]
expansion = ['-- Rascunho de expansão. Aplicar apenas no ensaio isolado.',
             'begin;\nset local lock_timeout = \'2s\';\nset local statement_timeout = \'30s\';',
             '\n'.join(columns), *parts, 'commit;']
guard = """-- Revisar o alvo antes de qualquer execução. Este lote exige a expansão anterior.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '30s';
do $$
begin
  if (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r'
       and relname like 'classfy_%' and relrowsecurity) <> 18
    or (select count(*) from public.classfy_prices) <> 8
    or (select count(*) from public.classfy_point_rules) <> 4
    or exists(select 1 from pg_class where relnamespace='public'::regnamespace and relkind='r'
      and relname like 'classfy_%' and (has_table_privilege('anon',oid,'select,insert,update,delete')
      or has_table_privilege('authenticated',oid,'select,insert,update,delete')
      or has_table_privilege('service_role',oid,'select,insert,update,delete')))
  then raise exception 'expansion_missing_or_already_active'; end if;
  if exists (select 1 from public.creator_requests where status='pending' group by user_id having count(*)>1)
    then raise exception 'duplicate_pending_creators'; end if;
  if exists(select 1 from public.courses where visibility='free' and status<>'approved')
    or exists(select 1 from public.contents where visibility='free' and content_type not in ('short','podcast','aula')
      and status='approved')
    then raise exception 'legacy_free_catalog_requires_review'; end if;
  if exists(select 1 from public.economic_cycles where status='distributing')
    or exists(
      select 1 from public.economic_cycles c
      join (
        select cycle_id,user_id,cycle_points as balance,0::numeric as events from public.economic_cycle_users
        union all
        select cycle_id,user_id,0::numeric,cycle_points from public.reward_events
      ) entries on entries.cycle_id=c.id
      where c.status='open'
      group by c.id,entries.user_id
      having sum(balance)<>sum(events))
    then raise exception 'legacy_cycle_requires_reconciliation'; end if;
  if exists(select 1 from public.withdraw_requests where status='pending')
    then raise exception 'legacy_pix_requires_reconciliation'; end if;
end;
$$;"""
activation = [guard]
for version, source in sources.items():
    text = source
    for part in parts:
        if part in text:
            text = text.replace(part, '')
    if version.endswith('140000'):
        text = text.replace('alter table public.waitlist add column if not exists pitch text;', '')
    if version.endswith('153000'):
        text = text.replace('alter table public.creator_requests add column waitlist_id uuid unique references public.waitlist(id);',
            'alter table public.creator_requests add unique(waitlist_id), add foreign key(waitlist_id) references public.waitlist(id);')
        text = re.sub(r'alter table public\.(creator_requests|contents|courses) add column (sample_format|modality|minimum_tier) text check',
                      r'alter table public.\1 add constraint \1_\2_check check', text)
    if re.search(r'(?im)^create table |^alter table .*add column |^insert into public.classfy_(prices|point_rules)',text):
        raise ValueError('Unclassified expansion: '+version)
    activation.append('-- '+version+'\n'+text.strip())
activation.append('commit;')
for name, blocks in [('expansao',expansion),('ativacao',activation)]:
    (OUT / (name+'.sql')).write_text('\n\n'.join(blocks)+'\n')
