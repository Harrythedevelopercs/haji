-- Haji Hisab: base schema. Run once in Supabase > SQL Editor.
begin;

create schema private;
create type public.member_role as enum ('owner', 'munshi');
create type public.goods_kind as enum ('maal', 'kachra');
create type public.payment_method as enum ('cash', 'bank', 'online');

-- ---------- tables ----------
create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  name_ur text not null default '',
  tagline text not null default '',
  tagline_ur text not null default '',
  address text not null default '',
  phone text not null default '',
  logo_url text,
  theme text not null default 'red' check (theme in ('red', 'blue', 'green', 'black')),
  week_start smallint not null default 5 check (week_start between 0 and 6), -- 0 = Sunday, 5 = Friday
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.shop_members (
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'munshi',
  created_at timestamptz not null default now(),
  primary key (shop_id, user_id)
);
create index on public.shop_members (user_id);

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  name_ur text not null default '',
  phone text not null default '',
  address text not null default '',
  opening_balance numeric(14, 2) not null default 0, -- positive = party owes the shop
  opening_date date not null default current_date,
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (shop_id, id)
);
create unique index parties_name_key on public.parties (shop_id, lower(btrim(name))) where deleted_at is null;

create table public.items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  kind public.goods_kind not null,
  name text not null check (btrim(name) <> ''),
  name_ur text not null default '',
  default_rate numeric(10, 2),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (shop_id, id)
);
create unique index items_name_key on public.items (shop_id, kind, lower(btrim(name))) where deleted_at is null;

-- Goods and scrap. Composite keys stop a row pointing at another shop's party or item.
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  party_id uuid not null,
  item_id uuid,
  kind public.goods_kind not null,
  entry_date date not null,
  weight numeric(10, 3) not null,
  rate numeric(10, 2) not null,
  amount numeric(14, 2) generated always as (round(weight * rate, 2)) stored,
  note text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (shop_id, party_id) references public.parties (shop_id, id),
  foreign key (shop_id, item_id) references public.items (shop_id, id)
);
create index on public.entries (shop_id, entry_date);
create index on public.entries (shop_id, party_id, entry_date);
create index on public.entries (shop_id, updated_at);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  party_id uuid not null,
  payment_date date not null,
  amount numeric(14, 2) not null check (amount <> 0),
  method public.payment_method not null default 'cash',
  note text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (shop_id, party_id) references public.parties (shop_id, id)
);
create index on public.payments (shop_id, party_id, payment_date);
create index on public.payments (shop_id, updated_at);

-- Corrections only (positive = party owes more). Money received belongs in payments.
create table public.adjustments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  party_id uuid not null,
  adjustment_date date not null,
  amount numeric(14, 2) not null check (amount <> 0),
  reason text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (shop_id, party_id) references public.parties (shop_id, id)
);
create index on public.adjustments (shop_id, party_id, adjustment_date);
create index on public.adjustments (shop_id, updated_at);

-- ---------- who can see what ----------
-- security definer so policies on shop_members do not recurse.
create function private.my_shops(owner_only boolean default false) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select shop_id from public.shop_members
  where user_id = (select auth.uid()) and (not owner_only or role = 'owner')
$$;
revoke all on function private.my_shops(boolean) from public;
grant usage on schema private to authenticated;
grant execute on function private.my_shops(boolean) to authenticated;

-- ---------- triggers ----------
create function private.touch_shop() returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;
create trigger touch before update on public.shops for each row execute function private.touch_shop();

-- Stamps rows, pins shop_id, and lets only the owner delete or restore.
create function private.guard_row() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := coalesce(auth.uid(), new.created_by);
    return new;
  end if;
  new.shop_id := old.shop_id;
  new.created_at := old.created_at;
  new.created_by := case when new.created_by is null then null else old.created_by end;
  if new.deleted_at is distinct from old.deleted_at and auth.uid() is not null
     and not exists (select 1 from private.my_shops(true) s where s = old.shop_id) then
    raise exception 'Only the owner can delete' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------- row level security ----------
alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
revoke all on public.shops, public.shop_members from anon, authenticated;
grant select, update on public.shops to authenticated;
grant select on public.shop_members to authenticated;

create policy member_read on public.shops for select to authenticated
  using (id in (select private.my_shops()));
create policy owner_update on public.shops for update to authenticated
  using (id in (select private.my_shops(true))) with check (id in (select private.my_shops(true)));
create policy member_read on public.shop_members for select to authenticated
  using (shop_id in (select private.my_shops()));

do $$
declare t text;
begin
  foreach t in array array['parties', 'items', 'entries', 'payments', 'adjustments'] loop
    execute format('create trigger guard before insert or update on public.%I for each row execute function private.guard_row()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    -- No delete grant: rows are removed by setting deleted_at.
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy member_read on public.%I for select to authenticated using (shop_id in (select private.my_shops()))', t);
    execute format('create policy member_insert on public.%I for insert to authenticated with check (shop_id in (select private.my_shops()))', t);
    execute format('create policy member_update on public.%I for update to authenticated using (shop_id in (select private.my_shops())) with check (shop_id in (select private.my_shops()))', t);
  end loop;
end $$;

-- ---------- create a shop and become its owner ----------
create function public.create_shop(shop_name text, shop_name_ur text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Login required' using errcode = '42501';
  end if;
  insert into public.shops (name, name_ur) values (btrim(shop_name), btrim(shop_name_ur)) returning id into new_id;
  insert into public.shop_members (shop_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end $$;
revoke all on function public.create_shop(text, text) from public, anon;
grant execute on function public.create_shop(text, text) to authenticated;

commit;
