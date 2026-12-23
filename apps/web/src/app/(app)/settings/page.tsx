"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Input, Segmented, Select, Tabs } from "@/components/ui/Form";
import { Button, Card, Notice, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { useMockLoading } from "@/lib/hooks";
import { usePref, writePref } from "@/lib/prefs";
import { useStore } from "@/lib/store";

type Tab = "profile" | "preferences" | "appearance";
const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export default function SettingsPage() {
  const loading = useMockLoading();
  const toast = useToast();
  const { profile, setProfile, preferences, setPreferences } = useStore();
  const [tab, setTab] = useState<Tab>("profile");
  const [p, setP] = useState(profile);
  const [pref, setPref] = useState({ ...preferences, defaultBalance: String(preferences.defaultBalance) });
  const [submitted, setSubmitted] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const theme = usePref("aura-theme", "light");
  const density = usePref("aura-density", "comfortable");
  const motion = usePref("aura-motion", "full");

  const profileErrors = {
    displayName: p.displayName.trim().length < 2 ? "Enter at least 2 characters." : "",
    email: emailOk(p.email) ? "" : "Enter a valid email address.",
  };
  const balance = Number(pref.defaultBalance);
  const prefError = balance >= 100 ? "" : "Default balance must be at least 100.";

  if (loading) return (<><PageHeader title="Settings" description="Profile and preferences." /><PageSkeleton cards={0} /></>);

  return (
    <>
      <PageHeader title="Settings" description="Profile, preferences and appearance. Profile and preferences are kept in this session only until accounts are connected (Stage 3 and 8)." />
      <Tabs tabs={[{ id: "profile", label: "Profile" }, { id: "preferences", label: "Preferences" }, { id: "appearance", label: "Appearance" }]} value={tab} onChange={setTab} />

      {tab === "profile" && (
        <Card className="max-w-2xl">
          <SectionTitle title="User profile" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Display name" value={p.displayName} onChange={(e) => setP({ ...p, displayName: e.target.value })} error={submitted ? profileErrors.displayName : undefined} />
            <Input label="Email" type="email" value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} error={submitted ? profileErrors.email : undefined} />
            <Select className="sm:col-span-2" label="Time zone" value={p.timeZone} onChange={(e) => setP({ ...p, timeZone: e.target.value })} options={["UTC", "Africa/Lagos", "Europe/London", "America/New_York", "Asia/Tokyo"].map((z) => ({ value: z, label: z }))} />
          </div>
          <div className="mt-5 flex justify-end">
            <Button variant="primary" onClick={() => { setSubmitted(true); if (profileErrors.displayName || profileErrors.email) return; setProfile({ ...p, displayName: p.displayName.trim() }); setSubmitted(false); toast("Profile saved for this session"); }}>Save profile</Button>
          </div>
        </Card>
      )}

      {tab === "preferences" && (
        <Card className="max-w-2xl">
          <SectionTitle title="Trading and display preferences" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Account currency" value={pref.currency} onChange={(e) => setPref({ ...pref, currency: e.target.value })} options={["USD", "EUR", "GBP"].map((c) => ({ value: c, label: c }))} />
            <Input label="Default starting balance" type="number" value={pref.defaultBalance} onChange={(e) => setPref({ ...pref, defaultBalance: e.target.value })} error={submitted ? prefError : undefined} hint="Used as the default on Backtesting" />
            <Select label="Date format" value={pref.dateFormat} onChange={(e) => setPref({ ...pref, dateFormat: e.target.value })} options={["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY"].map((c) => ({ value: c, label: c }))} />
            <Select label="Number format" value={pref.numberFormat} onChange={(e) => setPref({ ...pref, numberFormat: e.target.value })} options={["1,234.56", "1.234,56"].map((c) => ({ value: c, label: c }))} />
          </div>
          <Notice tone="info"><span className="block mt-4">Date and number format choices are stored but not yet applied to the pages.</span></Notice>
          <div className="mt-5 flex justify-end">
            <Button variant="primary" onClick={() => { setSubmitted(true); if (prefError) return; setPreferences({ ...pref, defaultBalance: balance }); setSubmitted(false); toast("Preferences saved for this session"); }}>Save preferences</Button>
          </div>
        </Card>
      )}

      {tab === "appearance" && (
        <div className="max-w-2xl space-y-4">
          <Card>
            <SectionTitle title="Appearance" />
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[13px] font-medium">Theme</p><p className="text-xs text-ink-3">Saved in this browser</p></div><Segmented label="Theme" value={theme as "light" | "dark" | "system"} onChange={(v) => writePref("aura-theme", v)} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]} /></div>
              <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[13px] font-medium">Density</p><p className="text-xs text-ink-3">Compact tightens cards and table rows</p></div><Segmented label="Density" value={density as "comfortable" | "compact"} onChange={(v) => writePref("aura-density", v)} options={[{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }]} /></div>
              <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[13px] font-medium">Motion</p><p className="text-xs text-ink-3">Reduce removes animations</p></div><Segmented label="Motion" value={motion as "full" | "reduce"} onChange={(v) => writePref("aura-motion", v)} options={[{ value: "full", label: "Full" }, { value: "reduce", label: "Reduced" }]} /></div>
            </div>
          </Card>
          <Card>
            <SectionTitle title="Reset" />
            <p className="text-[13px] text-ink-2">Clear saved theme, density and motion choices and reload with the defaults.</p>
            <Button className="mt-3" variant="danger" onClick={() => setConfirmReset(true)}>Reset appearance</Button>
          </Card>
        </div>
      )}
      <ConfirmDialog open={confirmReset} onClose={() => setConfirmReset(false)} onConfirm={() => { writePref("aura-theme", "light"); writePref("aura-density", "comfortable"); writePref("aura-motion", "full"); toast("Appearance reset", "info"); }} title="Reset appearance?" message="Theme returns to light, density to comfortable and motion to full." confirmLabel="Reset" />
    </>
  );
}
