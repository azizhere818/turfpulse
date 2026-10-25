import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck, UserPlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function AdminSignup() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error || !data.user) throw new Error(error?.message ?? 'Unable to create the account. Please try again.');
      if (!data.session) { setConfirmEmail(data.user.email ?? ''); return; } // Confirmation required path (currently off)
      const { data: allowed, error: roleError } = await supabase.rpc('has_role', { _user_id: data.user.id, _role: 'admin' });
      if (!roleError && allowed) {
        await navigate({ to: '/admin', search: { tab: 'overview', q: '', page: 0 }, replace: true });
        return;
      }
      // Account exists but owner access is not assigned yet — leave no standing session.
      await queryClient.cancelQueries(); queryClient.clear(); await supabase.auth.signOut();
      setPending(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create the account. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (confirmEmail) {
    return <StatusCard icon={ShieldCheck} title="Confirm your email" text={`We sent a confirmation link to ${confirmEmail}. Open it on this device, then sign in on the login page.`} />;
  }
  if (pending) {
    return <StatusCard icon={UserPlus} title="Account created" text={`Owner access for ${email.trim()} is being assigned. Please sign in again shortly — your dashboard unlocks once access is granted.`} />;
  }

  return <main className="admin-surface min-h-screen bg-background text-foreground">
    <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
      <Link to="/" className="flex items-center gap-2 text-lg font-semibold"><span className="grid size-8 place-items-center rounded-md bg-primary text-sm text-primary-foreground">TP</span>TurfPulse</Link>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-4"/>Owner portal</span>
    </div>
    <div className="mx-auto w-full max-w-md px-5 pb-16 pt-16 sm:pt-24">
      <div className="rounded-lg border bg-card p-7 shadow-soft sm:p-9">
        <div className="mb-6 grid size-11 place-items-center rounded-lg border bg-muted"><UserPlus className="size-5"/></div>
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">VENUE MANAGEMENT</p>
        <h1 className="mt-2 text-2xl font-semibold">Create owner account.</h1>
        <p className="mt-2 text-sm text-muted-foreground">The dashboard unlocks once owner access is assigned.</p>
        <form onSubmit={submit} className="mt-7 space-y-5">
          <div className="space-y-2"><Label htmlFor="signup-email">Admin email</Label><Input id="signup-email" type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@venue.com" className="h-11"/></div>
          <div className="space-y-2"><Label htmlFor="signup-password">Password</Label><div className="relative"><Input id="signup-password" type={visible ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" className="h-11 pr-11"/><Button type="button" variant="ghost" size="icon" title={visible ? 'Hide password' : 'Show password'} aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)} className="absolute right-1 top-1 size-9">{visible ? <EyeOff/> : <Eye/>}</Button></div></div>
          <div className="space-y-2"><Label htmlFor="signup-confirm">Confirm password</Label><Input id="signup-confirm" type={visible ? 'text' : 'password'} required autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className="h-11"/></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button className="h-11 w-full" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create Owner Account'}<ArrowRight className="size-4"/></Button>
        </form>
      </div>
      <Button asChild variant="ghost" className="mt-5 w-full text-muted-foreground"><Link to="/admin/login"><ArrowLeft className="size-4"/>Back to sign in</Link></Button>
      <p className="mt-8 text-center text-xs text-muted-foreground">TurfPulse · Venue owner access</p>
    </div>
  </main>;
}

function StatusCard({icon: Icon, title, text}: {icon: typeof ShieldCheck; title: string; text: string}) {
  return <main className="admin-surface min-h-screen bg-background text-foreground">
    <div className="mx-auto w-full max-w-md px-5 pb-16 pt-24">
      <div className="rounded-lg border bg-card p-8 text-center shadow-soft">
        <div className="mx-auto mb-5 grid size-11 place-items-center rounded-lg border bg-muted"><Icon className="size-5"/></div>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{text}</p>
        <Button asChild className="mt-6 w-full"><Link to="/admin/login">Go to sign in</Link></Button>
      </div>
    </div>
  </main>;
}
