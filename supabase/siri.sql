begin;
create schema tempo_siri;
revoke all on schema tempo_siri from public, anon, authenticated;

create table tempo_siri.devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  fingerprint bytea unique not null,
  revoked_at timestamptz
);
create table tempo_siri.receipts (
  owner_id uuid references auth.users(id) on delete cascade,
  request_id text,
  payload_hash bytea not null,
  primary key(owner_id, request_id)
);
alter table tempo_siri.devices enable row level security;
alter table tempo_siri.receipts enable row level security;
revoke all on all tables in schema tempo_siri from public, anon, authenticated;

-- Called with the public Supabase key. Enforce all permissions here even
-- when a caller skips the Edge Function and uses PostgREST directly.
create function public.siri_create_task(task jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  token text := current_setting('request.headers',true)::jsonb->>'x-tempo-token';
  account uuid;
  rid text := task->>'requestId';
  fingerprint_input bytea := sha256(convert_to(task::text,'UTF8'));
  previous_hash bytea;
  label text := btrim(task->>'title');
  day_text text := task->>'date';
  due text := coalesce(task->>'dueDate','');
  minutes integer;
  category_id text;
  item uuid := gen_random_uuid();
begin
  if token ~ '^[0-9a-f]{64}$' then
    select owner_id into account from tempo_siri.devices
      where fingerprint=sha256(convert_to(token,'UTF8')) and revoked_at is null
      for share;
  end if;
  if account is null then return 'unauthorized'; end if;

  if jsonb_typeof(task) is distinct from 'object' or length(task::text)>4096 then
    return 'invalid';
  end if;
  if task->'confirmed' is distinct from 'true'::jsonb then return 'unconfirmed'; end if;
  if not (task ?& array['requestId','title','date','start','duration','category'])
    or exists (select from jsonb_each(task - 'confirmed') e
      where case when key='duration' then jsonb_typeof(value)<>'number'
        else key not in ('requestId','title','date','start','category','dueDate')
          or jsonb_typeof(value)<>'string' end)
    or rid !~ '^[a-zA-Z0-9_-]{16,80}$'
    or length(label) not between 1 and 200 or label ~ '[[:cntrl:]<>]'
    or day_text !~ '^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$'
    or (due<>'' and due !~ '^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$')
    or task->>'start' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or task->>'duration' !~ '^[0-9]{1,4}$'
    or btrim(task->>'category')='' then return 'invalid';
  end if;
  begin
    perform day_text::date, nullif(due,'')::date;
  exception when datetime_field_overflow or invalid_datetime_format then return 'invalid';
  end;
  minutes := (task->>'duration')::integer;
  if minutes not between 5 and 1440 or minutes%5<>0 then return 'invalid'; end if;

  -- Serialize retries across devices, including after task deletion.
  perform pg_advisory_xact_lock(hashtextextended(account::text || rid,0));
  select payload_hash into previous_hash from tempo_siri.receipts
    where owner_id=account and request_id=rid;
  if found then
    return case when previous_hash=fingerprint_input then 'duplicate' else 'conflict' end;
  end if;

  select min(c->>'id') into category_id from public.tempo_settings s
    cross join lateral jsonb_array_elements(s.data->'categories') c
    where s.user_id=account and lower(c->>'name')=lower(btrim(task->>'category'))
    having count(*)=1;
  if category_id is null then return 'category'; end if;

  insert into tempo_siri.receipts values(account,rid,fingerprint_input);
  insert into public.tempo_items(user_id,item_id,data,deleted,updated_at)
  values(account,item,jsonb_build_object(
    'id',item,'title',label,'destination','internal','category',category_id,
    'date',day_text,'start',task->>'start','duration',minutes,'dueDate',due,
    'priority','Normale','notes','','location','','photo','','reminder',0,
    'completed',false,'notifyOnComplete',false,'notifyEmail','',
    'completionComment','','completedAt',null,'completionCycle',0,'lastNotifiedCycle',0
  ),false,now());
  return 'created';
end;
$$;
revoke all on function public.siri_create_task(jsonb) from public, authenticated;
grant execute on function public.siri_create_task(jsonb) to anon;
commit;
