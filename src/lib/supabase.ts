import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error("Supabase keys missing: copy .env.example to .env.local and fill it in.");

export const supabase = createClient(url, key);

/** Turns a Supabase error into something the shop can act on. */
export function errorText(e: { code?: string; message: string }) {
  switch (e.code) {
    case "PGRST202":
    case "PGRST205":
      return "Database abhi tayyar nahi. Supabase SQL Editor mein supabase/migrations ki files tarteeb se chalayein.";
    case "invalid_credentials":
      return "Email ya password ghalat hai.";
    case "email_not_confirmed":
      return "Pehle email mein aaya hua link kholein, phir login karein.";
    case "user_already_exists":
      return "Is email ka account pehle se hai. Login karein.";
    case "weak_password":
      return "Password kamzor hai. Lamba password rakhein.";
    case "over_email_send_rate_limit":
      return "Bohat zyada emails bheji gayi hain. Thori der baad koshish karein.";
    case "23505":
      return "Ye naam pehle se maujood hai.";
    case "HZ001":
      return "Is client ki entries maujood hain, is liye ye mit nahi sakta.";
    case "HZ002":
      return "Ye client mitaya ja chuka hai. App refresh karein.";
    case "22003":
      return "Raqam bohat bari hai. Dobara check karein.";
    case "42501":
      return "Is kaam ki ijazat nahi hai.";
  }
  if (/fetch|network/i.test(e.message)) return "Internet ka masla hai. Dobara koshish karein.";
  return e.message;
}
