import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck, UserPlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({email: email.trim(), password});
      if (error || !data.user) throw new Error('Email or password is incorrect. Please try again.');
      const {data: allowed, error: roleError} = await supabase.rpc('has_role', {_user_id: data.user.id, _role: 'admin'});
      if (roleError || !allowed) {
        await queryClient.cancelQueries(); queryClient.clear(); await supabase.auth.signOut();
        throw new Error('This account does not have venue owner access. Contact your administrator.');
      }
      await navigate({to: '/admin', search: {tab: 'overview', q: '', page: 0}, replace: true});
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to sign in. Please try again.'); }
    finally { setBusy(false); }
  }
  return <main className="admin-surface min-h-screen bg-background text-foreground">
    <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
      <Link to="/" className="flex items-center gap-2 text-lg font-semibold"><span className="grid size-8 place-items-center rounded-md bg-primary text-sm text-primary-foreground">TP</span>TurfPulse</Link>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-4"/>Owner portal</span>
    </div>
    <div className="mx-auto w-full max-w-md px-5 pb-16 pt-16 sm:pt-24">
      <div className="rounded-lg border bg-card p-7 shadow-soft sm:p-9">
        <div className="mb-6 grid size-11 place-items-center rounded-lg border bg-muted"><LockKeyhole className="size-5"/></div>
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">VENUE MANAGEMENT</p>
        <h1 className="mt-2 text-2xl font-semibold">Welcome back.</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sign in to your admin account.</p>
        <form onSubmit={submit} className="mt-7 space-y-5">
          <div className="space-y-2"><Label htmlFor="admin-email">Admin email</Label><Input id="admin-email" type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@venue.com" className="h-11"/></div>
          <div className="space-y-2"><Label htmlFor="admin-password">Password</Label><div className="relative"><Input id="admin-password" type={visible ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className="h-11 pr-11"/><Button type="button" variant="ghost" size="icon" title={visible ? 'Hide password' : 'Show password'} aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)} className="absolute right-1 top-1 size-9">{visible ? <EyeOff/> : <Eye/>}</Button></div></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button className="h-11 w-full" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign In to Dashboard'}<ArrowRight className="size-4"/></Button>
        </form>
      </div>
      <div className="mt-5 flex gap-2">
        <Button asChild variant="ghost" className="flex-1 text-muted-foreground"><Link to="/"><ArrowLeft className="size-4"/>Back to venues</Link></Button>
        <Button asChild variant="ghost" className="flex-1 text-muted-foreground"><Link to="/admin/signup"><UserPlus className="size-4"/>Create account</Link></Button>
      </div>
      <p className="mt-8 text-center text-xs text-muted-foreground">TurfPulse · Venue owner access</p>
    </div>
  </main>;
}