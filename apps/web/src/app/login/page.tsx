"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/Form";
import { Button, Card, Notice } from "@/components/ui/primitives";
import { authConfigured, getSupabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "loss" | "gain" | "info"; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return;
    if (password.length < 8) { setMessage({ tone: "loss", text: "Password must be at least 8 characters." }); return; }
    setBusy(true); setMessage(null);
    const { error, data } = mode === "in" ? await supabase.auth.signInWithPassword({ email, password }) : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (error) { setMessage({ tone: "loss", text: error.message }); return; }
    if (mode === "up" && !data.session) { setMessage({ tone: "info", text: "Check your email to confirm your account, then sign in." }); return; }
    router.replace("/");
  }

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <Card className="w-full max-w-sm">
        <h1 className="text-lg font-semibold">AURA</h1>
        <p className="mt-1 text-[13px] text-ink-3">Algorithmic trading research. Paper only: no real orders can be placed.</p>
        {!authConfigured ? (
          <div className="mt-4 space-y-3">
            <Notice tone="warn"><strong>Demo mode.</strong> Supabase is not configured, so there are no accounts. Everything you do belongs to one shared demo user on this computer.</Notice>
            <Link href="/" className="focus-ring inline-flex h-9 w-full items-center justify-center rounded-[10px] bg-info px-4 text-[13px] font-medium text-white">Continue in demo mode</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-4">
            <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Password" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} required value={password} onChange={(e) => setPassword(e.target.value)} />
            {message && <Notice tone={message.tone}><span role="alert">{message.text}</span></Notice>}
            <Button variant="primary" type="submit" className="w-full" disabled={busy}>{busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}</Button>
            <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMessage(null); }} className="w-full text-center text-xs text-ink-3 underline">{mode === "in" ? "Need an account? Sign up" : "Have an account? Sign in"}</button>
          </form>
        )}
      </Card>
    </main>
  );
}
