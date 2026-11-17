import { createFileRoute, Link, Outlet, redirect, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin Dashboard — TurfPass" },
      { name: "description", content: "Secure venue owner dashboard: analytics, bookings and gate activity." },
      { property: "og:title", content: "Admin Dashboard — TurfPass" },
      { property: "og:description", content: "Secure venue owner dashboard: analytics, bookings and gate activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: async ({ location }) => {
    const path = location.pathname;
    if (path === "/admin/login" || path === "/admin/signup") return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/admin/login", search: { redirect: path } });
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: data.session.user.id, _role: "admin" });
    if (!isAdmin) throw redirect({ to: "/admin/login", search: { redirect: path } });
  },
  component: AdminLayout,
});

function AdminLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const bare = pathname === "/admin/login" || pathname === "/admin/signup";
  return (
    <>
      {bare ? <Outlet /> : <AdminChrome />}
      <Toaster position="top-right" richColors />
    </>
  );
}

function AdminChrome() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
  }, []);

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/admin/login", replace: true });
  };

  const tabs = [
    { to: "/admin", label: "Overview & Analytics", exact: true },
    { to: "/admin/bookings", label: "Bookings Management", exact: false },
    { to: "/admin/gate", label: "Gate Activity", exact: false },
  ];

  const initial = email?.[0]?.toUpperCase() ?? "A";

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <Link to="/admin" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="grid h-6 w-6 place-items-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
              TP
            </span>
            TurfPass <span className="font-normal text-muted-foreground">Admin</span>
          </Link>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                aria-label="Admin account menu"
                className="flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 text-sm transition hover:bg-muted"
              >
                <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                  {initial}
                </span>
                <span className="hidden max-w-44 truncate sm:block">{email}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel>
                <p className="text-xs text-muted-foreground">Signed in as</p>
                <p className="truncate text-sm font-medium">{email}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut} className="text-destructive">
                <LogOut className="h-4 w-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <nav aria-label="Admin sections" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 text-sm">
          {tabs.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              {...(t.exact ? { activeOptions: { exact: true } } : {})}
              className="-mb-px border-b-2 border-transparent px-3 py-2.5 whitespace-nowrap text-muted-foreground transition hover:text-foreground"
              activeProps={{ className: "border-accent font-medium text-foreground" }}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
