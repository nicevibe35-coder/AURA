"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { authConfigured, getSupabase } from "@/lib/supabase";

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!authConfigured);
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return { session, ready };
}

export async function signOut() {
  await getSupabase()?.auth.signOut();
}

/** Demo mode (no Supabase env vars): everything is open and the API uses its fixed demo user.
 *  Configured mode: signed-out visitors are sent to /login. The API still verifies the token on every call. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { session, ready } = useSession();
  const router = useRouter();
  useEffect(() => { if (authConfigured && ready && !session) router.replace("/login"); }, [ready, session, router]);
  if (!authConfigured) return <>{children}</>;
  if (!ready || !session) return <p className="p-8 text-sm text-ink-3">Checking your session…</p>;
  return <>{children}</>;
}
