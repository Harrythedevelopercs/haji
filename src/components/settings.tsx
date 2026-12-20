"use client";

import { useState, type FormEvent } from "react";
import { dayNames } from "@/lib/hisab";
import { errorText, supabase } from "@/lib/supabase";
import { useShop } from "./app-gate";
import { Field, Message, Title } from "./ui";

const COLOURS = [["red", "Laal"], ["blue", "Neela"], ["green", "Hara"], ["black", "Kala"]];

export function Settings() {
  const { shop, role, reloadShop } = useShop();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ error?: string } | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    if (!text("shop")) return setResult({ error: "Dukan ka naam likhein." });
    setBusy(true);
    const { error } = await supabase.from("shops").update({
      name: text("shop"), name_ur: text("shop_ur"), tagline: text("tagline"), tagline_ur: text("tagline_ur"),
      address: text("place"), phone: text("phone"), theme: text("theme"), week_start: Number(text("week_start")),
    }).eq("id", shop.id).select("id").single();
    if (!error) await reloadShop();
    setBusy(false);
    setResult(error ? { error: errorText(error) } : {});
  }

  return (
    <div className="space-y-4">
      <Title icon="settings" ur="سیٹنگز">Dukan ki settings</Title>
      {role === "owner" && (
        <form onSubmit={submit} onChange={() => setResult(null)} className="card space-y-4">
          <p className="text-sm text-muted">Ye maloomat bill par chhapti hai.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Dukan ka naam" ur="دکان کا نام" name="shop" defaultValue={shop.name} />
            <Field label="Urdu naam" ur="اردو نام" name="shop_ur" lang="ur" dir="rtl" defaultValue={shop.name_ur} />
            <Field label="Phone" ur="فون" name="phone" type="tel" defaultValue={shop.phone} />
            <Field label="Pata" ur="پتہ" name="place" defaultValue={shop.address} />
            <Field label="Bill ki line" ur="بل کی لائن" name="tagline" placeholder="Beef, Mutton, Chicken" defaultValue={shop.tagline} />
            <Field label="Bill ki line (Urdu)" ur="بل کی لائن" name="tagline_ur" lang="ur" dir="rtl" defaultValue={shop.tagline_ur} />
            <label className="block text-sm text-muted">
              <span className="mb-1 block">Rang</span>
              <select name="theme" className="field text-text" defaultValue={shop.theme}>{COLOURS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <label className="block text-sm text-muted">
              <span className="mb-1 block">Hafta kis din se shuru</span>
              <select name="week_start" className="field text-text" defaultValue={shop.week_start}>{dayNames.map(([n, ur], i) => <option key={n} value={i}>{n} · {ur}</option>)}</select>
            </label>
          </div>
          {result && (result.error ? <Message error>{result.error}</Message> : <Message>✓ Save ho gaya</Message>)}
          <button className="btn w-full" disabled={busy}>{busy ? "Save ho raha hai…" : "Save karo"}</button>
        </form>
      )}
      <button className="btn-outline w-full" onClick={() => window.confirm("Logout karein?") && supabase.auth.signOut({ scope: "local" })}>Logout · <span lang="ur">لاگ آؤٹ</span></button>
    </div>
  );
}
