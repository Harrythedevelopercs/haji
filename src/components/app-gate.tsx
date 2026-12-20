"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { errorText, supabase } from "@/lib/supabase";
import type { Role, Shop } from "@/lib/types";
import { CreateShop, Login, NewPassword } from "./auth-forms";
import { Centered, Message } from "./ui";

const ShopContext = createContext<{ shop: Shop; role: Role; reloadShop: () => Promise<void> } | null>(null);

/** The open shop. Only usable inside AppGate. */
export function useShop() {
  const value = useContext(ShopContext);
  if (!value) throw new Error("useShop must be used inside AppGate");
  return value;
}

type Membership =
  | { state: "none"; userId: string }
  | { state: "error"; userId: string; message: string }
  | { state: "ready"; userId: string; shop: Shop; role: Role };

async function fetchMembership(userId: string): Promise<Membership> {
  const { data, error } = await supabase
    .from("shop_members")
    .select("role, shops(id, name, name_ur, tagline, tagline_ur, address, phone, theme, week_start)")
    .eq("user_id", userId)
    .order("created_at")
    .limit(1)
    .maybeSingle<{ role: Role; shops: Shop }>();
  if (error) return { state: "error", userId, message: errorText(error) };
  if (!data) return { state: "none", userId };
  return { state: "ready", userId, shop: data.shops, role: data.role };
}

/** Shows login or shop setup until there is a user with a shop, then the app. */
export function AppGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovering, setRecovering] = useState(false);
  const [membership, setMembership] = useState<Membership | null>(null);
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") setRecovering(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    fetchMembership(userId).then((m) => current && setMembership(m));
    return () => {
      current = false;
    };
  }, [userId]);

  const reload = useCallback(async () => {
    if (userId) setMembership(await fetchMembership(userId));
  }, [userId]);

  if (session === null) return <Login />;
  if (session && recovering) return <NewPassword onDone={() => setRecovering(false)} />;
  // A membership left over from a previous login must not be shown to the next user.
  if (!session || membership?.userId !== userId || !membership) {
    return <Centered><p role="status" className="text-center text-muted">Khul raha hai…</p></Centered>;
  }
  if (membership.state === "error") {
    return (
      <Centered>
        <Message error>{membership.message}</Message>
        <button className="btn" onClick={reload}>Dobara koshish</button>
        <button className="btn-outline" onClick={() => supabase.auth.signOut({ scope: "local" })}>Logout</button>
      </Centered>
    );
  }
  if (membership.state === "none") return <CreateShop onDone={reload} />;

  const { shop, role } = membership;
  return (
    <ShopContext value={{ shop, role, reloadShop: reload }}>
      <div data-theme={shop.theme}>{children}</div>
    </ShopContext>
  );
}
