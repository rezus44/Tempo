-- Install after siri.sql. The reader and creator credentials are independent.
begin;
create table tempo_siri.readers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  fingerprint bytea unique not null,
  revoked_at timestamptz
);
alter table tempo_siri.readers enable row level security;
revoke all on tempo_siri.readers from public, anon, authenticated, service_role;
create unique index one_reader_per_owner on tempo_siri.readers(owner_id) where revoked_at is null;
create function tempo_siri.creer_jeton_bilan()
returns table(id uuid, token text)
language plpgsql security invoker set search_path = '' as $$
declare
  account uuid;
begin
  select user_id into strict account from public.tempo_settings;
  perform pg_advisory_xact_lock(hashtextextended(account::text, 0));
  if exists (select from tempo_siri.readers where owner_id=account and revoked_at is null) then
    raise exception 'Un jeton de bilan est déjà actif. Révoquez-le avant de le remplacer.';
  end if;
  token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into tempo_siri.readers as d(owner_id, fingerprint)
    values (account, sha256(convert_to(token, 'UTF8'))) returning d.id into id;
  return next;
end;
$$;
revoke all on function tempo_siri.creer_jeton_bilan() from public, anon, authenticated, service_role;

create function public.tempo_bilan() returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  token text := current_setting('request.headers',true)::jsonb->>'x-tempo-token';
  account uuid;
  today text := to_char(now() at time zone 'Europe/Paris','YYYY-MM-DD');
  report text;
begin
  if token ~ '^[0-9a-f]{64}$' then
    select owner_id into account from tempo_siri.readers
      where fingerprint=sha256(convert_to(token,'UTF8')) and revoked_at is null;
  end if;
  if account is null then return null; end if;
  with tasks as (
    select item_id, coalesce(nullif(btrim(data->>'title'),''),'Sans titre') as title,
      case when data->>'dueDate' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then data->>'dueDate' end as due,
      case data->>'priority' when 'Haute' then 1 when 'Basse' then 3 else 2 end as priority
    from public.tempo_items
    where user_id=account and not deleted and data->>'destination'='internal'
      and coalesce(data->>'completed','false')='false'
  ), groups as (
    select coalesce(due<today,false) as late, count(*) as n,
      string_agg('• '||regexp_replace(title,'[[:cntrl:]]+',' ','g')||
        coalesce(' ('||right(due,2)||'/'||substr(due,6,2)||'/'||left(due,4)||')',''),
        chr(10) order by due nulls last, priority, title, item_id) as lines
    from tasks group by 1
  )
  select coalesce(string_agg(
    case when late then '🔴 En retard' else '🟠 En cours' end ||' ('||n||')'||chr(10)||lines,
    chr(10)||chr(10) order by late desc),'Toutes les tâches sont terminées.')
  into report from groups;
  return report;
end;
$$;
revoke all on function public.tempo_bilan() from public, authenticated, service_role;
grant execute on function public.tempo_bilan() to anon;
commit;
