begin;
create function tempo_siri.creer_jeton()
returns table(id uuid, token text)
language plpgsql security invoker set search_path = '' as $$
declare
  account uuid;
begin
  select user_id into strict account from public.tempo_settings;
  perform pg_advisory_xact_lock(hashtextextended(account::text, 0));
  if exists (select from tempo_siri.devices where owner_id=account and revoked_at is null) then
    raise exception 'Un jeton est déjà actif. Révoquez-le avant de le remplacer.';
  end if;
  token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into tempo_siri.devices as d(owner_id, fingerprint)
    values (account, sha256(convert_to(token, 'UTF8'))) returning d.id into id;
  return next;
end;
$$;
revoke all on function tempo_siri.creer_jeton() from public, anon, authenticated, service_role;
commit;
