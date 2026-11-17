import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { safeRedirect } from "@/lib/admin";

export const Route = createFileRoute("/admin/login")({
  ssr: false,
  validateSearch: z.object({ redirect: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Admin Sign In — TurfPass" },
      { name: "description", content: "Sign in to the TurfPass venue owner dashboard." },
      { property: "og:title", content: "Admin Sign In — TurfPass" },
      { property: "og:description", content: "Sign in to the TurfPass venue owner dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: data.session.user.id, _role: "admin" });
      if (isAdmin) throw redirect({ to: "/admin" });
    }
  },
  component: Login,
});

const field =
  "h-11 w-full rounded-lg border bg-card px-3 text-sm outline-none transition focus:border-accent focus:ring-2 focus:ring-ring/20";

function Login() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSubmitting(false);
    if (error) {
      setError(error.message);
      return;
    }
    await navigate({ to: safeRedirect(redirect) });
  };

  return (
    <div className="grid min-h-screen place-items-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="mx-auto grid h-10 w-10 place-items-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
            TP
          </span>
          <h1 className="mt-4 text-xl font-semibold tracking-tight">Admin sign in</h1>
          <p className="mt-1 text-sm text-muted-foreground">Venue owner access only</p>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-6 shadow-soft">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Admin email</span>
            <input
              className={field}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@venue.com"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Password</span>
            <input
              className={field}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Signing in…
              </>
            ) : (
              "Sign In to Dashboard"
            )}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          First time setting up the portal?{" "}
          <Link to="/admin/signup" className="text-accent underline">
            Create owner account
          </Link>
        </p>
      </div>
    </div>
  );
}
