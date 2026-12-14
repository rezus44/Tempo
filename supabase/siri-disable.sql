-- Emergency stop. Keep Tempo items and receipts intact.
begin;
revoke execute on function public.siri_create_task(jsonb) from public, anon, authenticated;
update tempo_siri.devices set revoked_at = now() where revoked_at is null;
commit;
