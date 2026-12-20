-- A client with entries cannot be deleted, and nothing can be added to a deleted client.
-- Otherwise amounts would silently drop out of the totals. Run once, after 0001_init.sql.
begin;

create function private.keep_used_party() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null and (
    exists (select 1 from public.entries where shop_id = old.shop_id and party_id = old.id and deleted_at is null)
    or exists (select 1 from public.payments where shop_id = old.shop_id and party_id = old.id and deleted_at is null)
    or exists (select 1 from public.adjustments where shop_id = old.shop_id and party_id = old.id and deleted_at is null)
  ) then
    raise exception 'This client still has entries' using errcode = 'HZ001';
  end if;
  return new;
end $$;
create trigger keep_used before update on public.parties for each row execute function private.keep_used_party();

create function private.need_live_party() returns trigger
language plpgsql security definer set search_path = '' as $$
declare gone timestamptz;
begin
  if new.deleted_at is null then
    -- The lock makes this wait for a delete of the same client on another device.
    select deleted_at into gone from public.parties where shop_id = new.shop_id and id = new.party_id for share;
    if gone is not null then
      raise exception 'This client was deleted' using errcode = 'HZ002';
    end if;
  end if;
  return new;
end $$;
create trigger live_party before insert or update on public.entries for each row execute function private.need_live_party();
create trigger live_party before insert or update on public.payments for each row execute function private.need_live_party();
create trigger live_party before insert or update on public.adjustments for each row execute function private.need_live_party();

commit;
