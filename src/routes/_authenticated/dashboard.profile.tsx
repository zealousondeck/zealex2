import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Camera, KeyRound, Lock, LogOut, Loader2, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/lib/dashboard-data";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ThemeToggle } from "@/components/dashboard/ThemeToggle";
import { clearDepositAttempts } from "@/lib/deposit-attempts";

export const Route = createFileRoute("/_authenticated/dashboard/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { data: profile } = useProfile();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saving, setSaving] = useState(false); const identityLocked = Boolean(profile?.full_name?.trim() && profile?.phone?.trim());
  const [newPassword, setNewPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [txPin, setTxPin] = useState("");
  const [hasPin, setHasPin] = useState(false);
  const [twoFaEnabled, setTwoFaEnabled] = useState(false);
  useEffect(() => {
    if (profile) { setFullName(profile.full_name ?? ""); setPhone(profile.phone ?? ""); }
    if (typeof window !== "undefined") {
      setAvatarUrl(window.localStorage.getItem("zealex_avatar_url") || "");
      void (supabase as any).rpc("has_user_tx_pin").then(({ data }: { data?: boolean }) => setHasPin(Boolean(data)));
      setTwoFaEnabled(window.localStorage.getItem("zealex_2fa_enabled") === "true");
    }
  }, [profile]);

  function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || "");
      setAvatarUrl(url);
      if (typeof window !== "undefined") window.localStorage.setItem("zealex_avatar_url", url);
      toast.success("Profile photo updated!");
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user?.id) throw new Error("Not signed in");
      const { error } = await supabase.from("profiles").update({ full_name: fullName, phone, updated_at: new Date().toISOString() }).eq("id", u.user.id);
      if (error) throw error;
      await supabase.auth.updateUser({ data: { full_name: fullName, phone } });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Profile details saved");
    } catch (err) { toast.error(err instanceof Error ? err.message : "Could not save profile"); }
    finally { setSaving(false); }
  }

  async function handlePasswordUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) return toast.error("Password must be at least 8 characters");
    setPwBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      toast.success("Password updated");
    } catch (err) { toast.error(err instanceof Error ? err.message : "Failed to update password"); }
    finally { setPwBusy(false); }
  }

  async function handleSavePin(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(txPin)) return toast.error("Enter a valid 4-digit PIN");
    const { error } = await (supabase as any).rpc("set_user_tx_pin", { _pin: txPin });
    if (error) return toast.error(error.message || "Could not save PIN");
    if (typeof window !== "undefined") window.localStorage.removeItem("zealex_tx_pin");
    setHasPin(true); setTxPin("");
    toast.success("4-Digit Transaction PIN saved securely!");
  }

  async function handleSignOut() {
    await queryClient.cancelQueries(); queryClient.clear();
    const { data } = await supabase.auth.getUser();
    if (data.user?.id) clearDepositAttempts(data.user.id);
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  const initials = (fullName || profile?.email || "Z").slice(0, 2).toUpperCase();
  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-12">
      <div className="liquid-glass flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar className="h-16 w-16 border-2 border-gold">{avatarUrl ? <AvatarImage src={avatarUrl} alt={fullName} /> : null}<AvatarFallback className="bg-gold-soft text-lg font-extrabold text-gold">{initials}</AvatarFallback></Avatar>
            <label className="absolute -bottom-1 -right-1 grid h-7 w-7 cursor-pointer place-items-center rounded-full bg-gold text-gold-foreground shadow-md"><Camera className="h-3.5 w-3.5" /><input type="file" accept="image/*" onChange={handleAvatarFile} className="hidden" /></label>
          </div>
          <div><h1 className="font-display text-xl font-extrabold">{fullName || "Zealex Member"}</h1><p className="text-xs text-muted-foreground">{profile?.email}</p></div>
        </div>
        <div className="flex items-center gap-2"><ThemeToggle /><Button type="button" variant="outline" size="sm" className="rounded-full text-destructive" onClick={handleSignOut}><LogOut className="mr-1.5 h-4 w-4" /> Sign out</Button></div>
      </div>
      <form onSubmit={handleSaveProfile} className="liquid-glass space-y-4 rounded-3xl p-6">
        <h2 className="font-display text-base font-bold">Personal Information &amp; Contact</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label>Full Name</Label><Input disabled={identityLocked} value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
          <div><Label>Phone Number</Label><Input disabled={identityLocked} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+2348012345678" /></div>
        </div>
        {identityLocked ? (<p className="text-xs font-semibold text-muted-foreground">Verified profile details are locked. Contact Support to request a legal name update.</p>) : (<Button type="submit" variant="gold" className="rounded-full px-6 font-bold" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save Forever</Button>)}
      </form>
      <form onSubmit={handleSavePin} className="liquid-glass space-y-4 rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5"><Lock className="h-5 w-5 text-gold" /><div><h2 className="font-display text-base font-bold">4-Digit Transaction PIN</h2><p className="text-xs text-muted-foreground">Required to authorize Withdrawals, Crypto, and Gift Card trades.</p></div></div>
          <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-[10px] font-bold uppercase text-gold">{hasPin ? "PIN Active" : "Not Set"}</span>
        </div>
        <div className="flex gap-2"><Input type="password" inputMode="numeric" maxLength={4} value={txPin} onChange={(e) => setTxPin(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="••••" className="max-w-xs font-mono tracking-widest" /><Button type="submit" variant="gold" className="rounded-full px-5 font-bold">{hasPin ? "Update PIN" : "Set PIN"}</Button></div>
      </form>
      <div className="liquid-glass space-y-5 rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5"><Smartphone className="h-5 w-5 text-gold" /><div><h2 className="font-display text-base font-bold">Two-Factor Authentication (2FA)</h2><p className="text-xs text-muted-foreground">Extra login &amp; withdrawal security verification.</p></div></div>
          <Switch checked={twoFaEnabled} onCheckedChange={(v) => { setTwoFaEnabled(v); if (typeof window !== "undefined") window.localStorage.setItem("zealex_2fa_enabled", String(v)); toast.success(v ? "2FA enabled" : "2FA disabled"); }} />
        </div>
        <form onSubmit={handlePasswordUpdate} className="space-y-3 border-t border-border/60 pt-4">
          <Label className="text-sm font-bold">Change Account Password</Label>
          <div className="flex gap-2"><Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (min 8 chars)" className="max-w-xs" /><Button type="submit" variant="outline" className="rounded-full px-5 font-bold" disabled={pwBusy}><KeyRound className="mr-1.5 h-4 w-4" /> Update</Button></div>
        </form>
      </div>
    </div>
  );
}