// Runs the real migration in an in-memory Postgres, with a small stand-in for Supabase auth.
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { lineAmount } from "@/lib/hisab";

const OWNER = "00000000-0000-0000-0000-000000000001";
const MUNSHI = "00000000-0000-0000-0000-000000000002";
const STRANGER = "00000000-0000-0000-0000-000000000003";
let db: PGlite;
let shop: string, otherShop: string, party: string, entry: string;

async function as(user: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; select set_config('test.uid', '${user ?? ""}', false); set role ${user ? "authenticated" : "anon"};`);
  try {
    return (await db.query<Record<string, unknown>>(sql, params)).rows;
  } finally {
    await db.exec("reset role; select set_config('test.uid', '', false);");
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    insert into auth.users values ('${OWNER}'), ('${MUNSHI}'), ('${STRANGER}');
  `);
  for (const f of readdirSync("supabase/migrations").sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));
  shop = (await as(OWNER, "select create_shop('Haji Zakir') id"))[0].id as string;
  otherShop = (await as(STRANGER, "select create_shop('Other') id"))[0].id as string;
  await db.query("insert into shop_members values ($1, $2, 'munshi')", [shop, MUNSHI]);
  party = (await as(OWNER, "insert into parties (shop_id, name) values ($1, 'Ali') returning id", [shop]))[0].id as string;
  entry = (await as(MUNSHI,
    "insert into entries (shop_id, party_id, kind, entry_date, weight, rate) values ($1, $2, 'maal', '2026-12-20', 12.5, 900) returning id",
    [shop, party]))[0].id as string;
}, 60_000);

describe("access", () => {
  it("hides a shop from other users", async () => {
    for (const t of ["parties", "entries"]) expect(await as(STRANGER, `select * from ${t}`)).toHaveLength(0);
    expect(await as(STRANGER, "select * from shops")).toHaveLength(1);
    expect(await as(STRANGER, "select * from shop_members")).toHaveLength(1);
  });
  it("blocks anonymous users", async () => {
    for (const t of ["shops", "parties", "entries", "payments"]) await expect(as(null, `select * from ${t}`)).rejects.toThrow(/permission denied/);
    await expect(as(null, "select create_shop('x')")).rejects.toThrow(/permission denied/);
  });
  it("blocks writing into another shop", async () => {
    await expect(as(STRANGER, "insert into parties (shop_id, name) values ($1, 'Hack')", [shop])).rejects.toThrow(/row-level security/);
    await expect(as(STRANGER,
      "insert into payments (shop_id, party_id, payment_date, amount) values ($1, $2, '2026-12-20', 5)", [otherShop, party],
    )).rejects.toThrow(/foreign key/);
    expect(await as(STRANGER, "update parties set name = 'Hack' returning id")).toHaveLength(0);
  });
  it("protects the cashbook the same way", async () => {
    const add = "insert into cashbook (shop_id, type, entry_date, category, amount) values ($1, $2, '2026-12-20', $3, $4) returning id";
    const [{ id }] = await as(MUNSHI, add, [shop, "expense", "Bijli", 500]);
    expect(await as(STRANGER, "select * from cashbook")).toHaveLength(0);
    await expect(as(null, "select * from cashbook")).rejects.toThrow(/permission denied/);
    await expect(as(STRANGER, add, [shop, "expense", "Hack", 5])).rejects.toThrow(/row-level security/);
    await expect(as(MUNSHI, "update cashbook set deleted_at = now() where id = $1", [id])).rejects.toThrow(/Only the owner/);
    await expect(as(OWNER, add, [shop, "expense", " ", 5])).rejects.toThrow(/check constraint/);
    await expect(as(OWNER, add, [shop, "drawing", "", -5])).rejects.toThrow(/check constraint/);
  });
  it("does not let anyone promote themselves", async () => {
    await expect(as(MUNSHI, "update shop_members set role = 'owner'")).rejects.toThrow(/permission denied/);
    await expect(as(STRANGER, "insert into shop_members values ($1, $2, 'owner')", [shop, STRANGER])).rejects.toThrow(/permission denied/);
  });
  it("lets the munshi edit, but only the owner delete or change the shop", async () => {
    expect(await as(MUNSHI, "update entries set rate = 950 where id = $1 returning id", [entry])).toHaveLength(1);
    await expect(as(MUNSHI, "update entries set deleted_at = now() where id = $1", [entry])).rejects.toThrow(/Only the owner/);
    await expect(as(OWNER, "delete from entries where id = $1", [entry])).rejects.toThrow(/permission denied/);
    expect(await as(MUNSHI, "update shops set name = 'x' returning id")).toHaveLength(0);
    expect(await as(OWNER, "update entries set deleted_at = now() where id = $1 returning id", [entry])).toHaveLength(1);
  });
});

describe("data", () => {
  it("records who made a row and ignores a forged value", async () => {
    const [r] = await as(MUNSHI, "insert into parties (shop_id, name, created_by) values ($1, 'Babar', $2) returning created_by", [shop, OWNER]);
    expect(r.created_by).toBe(MUNSHI);
  });
  it("saves once when the same row is sent again", async () => {
    const id = "00000000-0000-0000-0000-0000000000aa";
    for (const amount of [100, 250]) {
      await as(MUNSHI,
        `insert into payments (id, shop_id, party_id, payment_date, amount) values ($1, $2, $3, '2026-12-20', $4)
         on conflict (id) do update set amount = excluded.amount, shop_id = excluded.shop_id`, [id, shop, party, amount]);
    }
    expect(await as(MUNSHI, "select amount from payments where id = $1", [id])).toEqual([{ amount: "250.00" }]);
  });
  it("rejects the same party name twice", async () => {
    await expect(as(OWNER, "insert into parties (shop_id, name) values ($1, ' ALI ')", [shop])).rejects.toThrow(/parties_name_key/);
  });
  it("still lets a user account be removed", async () => {
    await db.query("delete from auth.users where id = $1", [MUNSHI]);
    expect((await db.query("select * from parties where name = 'Babar' and created_by is null")).rows).toHaveLength(1);
  });
  it("calculates amounts exactly as the app does", async () => {
    for (const [w, r] of [[12.5, 900], [0.335, 3], [1.005, 1], [33.333, 1234.56], [-0.001, 5], [1.115, 100.1]]) {
      const [row] = await as(OWNER,
        "insert into entries (shop_id, party_id, kind, entry_date, weight, rate) values ($1, $2, 'kachra', '2026-12-20', $3, $4) returning amount",
        [shop, party, w, r]);
      expect(Number(row.amount)).toBe(lineAmount(w, r));
    }
  });
});
