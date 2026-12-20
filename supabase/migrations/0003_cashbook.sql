-- The shop's own money: expenses, and what the owner puts in or takes out.
-- Run once, after 0002_protect_clients.sql.
begin;

create type public.cash_type as enum ('expense', 'drawing', 'capital');

create table public.cashbook (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  type public.cash_type not null,
  entry_date date not null,
  category text not null default '', -- what an expense was for; each one is an account in the general ledger
  amount numeric(14, 2) not null check (amount > 0),
  method public.payment_method not null default 'cash',
  note text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (type <> 'expense' or btrim(category) <> '')
);
create index on public.cashbook (shop_id, entry_date);
create index on public.cashbook (shop_id, updated_at);

create trigger guard before insert or update on public.cashbook for each row execute function private.guard_row();
alter table public.cashbook enable row level security;
revoke all on public.cashbook from anon, authenticated;
grant select, insert, update on public.cashbook to authenticated;
create policy member_read on public.cashbook for select to authenticated using (shop_id in (select private.my_shops()));
create policy member_insert on public.cashbook for insert to authenticated with check (shop_id in (select private.my_shops()));
create policy member_update on public.cashbook for update to authenticated
  using (shop_id in (select private.my_shops())) with check (shop_id in (select private.my_shops()));

commit;
