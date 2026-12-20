"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { errorText, supabase } from "@/lib/supabase";
import { Centered, Field, Logo, Message } from "./ui";

type Result = { error?: string; info?: string } | void;

/** Form that handles the busy state, errors and messages. */
function AuthForm({ title, ur, button, onSubmit, children }: {
  title: string;
  ur: string;
  button: string;
  onSubmit: (data: FormData) => Promise<Result>;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setResult(undefined);
    try {
      setResult(await onSubmit(data));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <h1 className="flex justify-between text-xl font-bold">
        {title}
        <span lang="ur" dir="rtl">{ur}</span>
      </h1>
      {children}
      {result?.error && <Message error>{result.error}</Message>}
      {result?.info && <Message>{result.info}</Message>}
      <button className="btn w-full" disabled={busy}>{busy ? "Ruko…" : button}</button>
    </form>
  );
}

const text = (data: FormData, name: string) => String(data.get(name) ?? "");
const here = () => window.location.origin;

const MODES = {
  login: { title: "Login", ur: "لاگ ان", button: "Login" },
  signup: { title: "Naya account", ur: "نیا اکاؤنٹ", button: "Account banao" },
  forgot: { title: "Password bhool gaye", ur: "پاس ورڈ بھول گئے", button: "Link bhejo" },
} as const;

export function Login() {
  const [mode, setMode] = useState<keyof typeof MODES>("login");

  async function submit(data: FormData): Promise<Result> {
    const email = text(data, "email").trim();
    const password = text(data, "password");
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return error ? { error: errorText(error) } : undefined;
    }
    if (mode === "signup") {
      const { data: r, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: here() } });
      if (error) return { error: errorText(error) };
      return r.session ? undefined : { info: "Email check karein aur us mein diya gaya link kholein." };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: here() });
    return error ? { error: errorText(error) } : { info: "Agar is email ka account hai to link bhej diya gaya hai." };
  }

  return (
    <Centered>
      <Logo className="mx-auto h-28" />
      <AuthForm key={mode} {...MODES[mode]} onSubmit={submit}>
        <Field label="Email" ur="ای میل" name="email" type="email" autoComplete="email" required />
        {mode !== "forgot" && (
          <Field
            label={mode === "signup" ? "Password (8+)" : "Password"}
            ur="پاس ورڈ"
            name="password"
            type="password"
            minLength={mode === "signup" ? 8 : undefined}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            required
          />
        )}
      </AuthForm>
      {mode === "login" ? (
        <div className="flex gap-2">
          <button className="btn-outline flex-1" onClick={() => setMode("signup")}>Naya account</button>
          <button className="btn-outline flex-1" onClick={() => setMode("forgot")}>Password bhool gaye?</button>
        </div>
      ) : (
        <button className="btn-outline" onClick={() => setMode("login")}>Wapas login par</button>
      )}
    </Centered>
  );
}

export function NewPassword({ onDone }: { onDone: () => void }) {
  async function submit(data: FormData): Promise<Result> {
    const { error } = await supabase.auth.updateUser({ password: text(data, "password") });
    if (error) return { error: errorText(error) };
    onDone();
  }
  return (
    <Centered>
      <AuthForm title="Naya password" ur="نیا پاس ورڈ" button="Save" onSubmit={submit}>
        <Field label="Password (8+)" ur="پاس ورڈ" name="password" type="password" minLength={8} autoComplete="new-password" required />
      </AuthForm>
    </Centered>
  );
}

export function CreateShop({ onDone }: { onDone: () => Promise<void> }) {
  async function submit(data: FormData): Promise<Result> {
    const { error } = await supabase.rpc("create_shop", {
      shop_name: text(data, "name"),
      shop_name_ur: text(data, "name_ur"),
    });
    if (error) return { error: errorText(error) };
    await onDone();
  }
  return (
    <Centered>
      <AuthForm title="Apni dukan banayein" ur="اپنی دکان بنائیں" button="Dukan banao" onSubmit={submit}>
        <Field label="Dukan ka naam" ur="دکان کا نام" name="name" defaultValue="Haji Zakir Beef Shop" pattern=".*\S.*" required />
        <Field label="Urdu naam" ur="اردو نام" name="name_ur" dir="rtl" lang="ur" defaultValue="حاجی ذاکر بیف شاپ" />
      </AuthForm>
      <button className="btn-outline" onClick={() => supabase.auth.signOut({ scope: "local" })}>Logout</button>
    </Centered>
  );
}
