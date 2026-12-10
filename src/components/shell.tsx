"use client";

import { Briefcase, Compass, KanbanSquare, LayoutDashboard, Menu, Radar, Settings2, Sparkles, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { useFetch } from "@/lib/client";
import type { AppStatus } from "@/lib/types";
import { cn, Meter } from "./ui";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/jobs", label: "Jobs", icon: Compass },
  { href: "/pipeline", label: "Pipeline", icon: KanbanSquare },
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/sources", label: "Sources", icon: Radar },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

type Status = AppStatus & { profileName: string; completeness: number; missing: number };

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-2">
      <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-accent-fg shadow-sm">
        <Briefcase className="size-4" strokeWidth={2.25} />
      </span>
      <span className="leading-tight">
        <span className="block text-[14px] font-semibold tracking-[-0.01em]">Job Applicant</span>
        <span className="block text-[11px] text-muted">You decide. It does the legwork.</span>
      </span>
    </Link>
  );
}

function NavLinks(props: { onNavigate?: () => void }) {
  return (
    <Suspense fallback={<NavList path={null} {...props} />}>
      <ActiveNavLinks {...props} />
    </Suspense>
  );
}

function ActiveNavLinks(props: { onNavigate?: () => void }) {
  return <NavList path={usePathname()} {...props} />;
}

function NavList({ path, onNavigate }: { path: string | null; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = path !== null && (href === "/" ? path === "/" : path.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
              active ? "bg-surface text-fg shadow-[var(--shadow-sm)] ring-1 ring-border" : "text-muted hover:bg-surface-2 hover:text-fg",
            )}
          >
            <Icon className={cn("size-[17px]", active ? "text-accent" : "")} strokeWidth={active ? 2.2 : 1.9} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function StatusFooter() {
  const { data } = useFetch<Status>("/api/status");
  if (!data) return <div className="h-24" />;
  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface p-3 text-[12px]">
      <Link href="/profile" className="block space-y-1.5">
        <div className="flex justify-between">
          <span className="font-medium text-fg-2">Profile</span>
          <span className="tabular text-muted">{data.completeness}%</span>
        </div>
        <Meter value={data.completeness} tone="accent" />
        {data.missing > 0 && <div className="text-muted">{data.missing} question{data.missing > 1 ? "s" : ""} for you</div>}
      </Link>
      <Link href="/settings" className="flex items-center gap-2 border-t border-border pt-2.5">
        <Sparkles className={cn("size-3.5", data.aiConfigured ? "text-accent" : "text-faint")} />
        <span className={data.aiConfigured ? "text-fg-2" : "text-muted"}>{data.aiConfigured ? "AI analysis on" : "AI not configured"}</span>
      </Link>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-border px-3 py-4 lg:flex">
        <Brand />
        <NavLinks />
        <div className="mt-auto">
          <StatusFooter />
        </div>
      </aside>

      {/* Mobile header + drawer */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-bg/85 px-4 backdrop-blur lg:hidden">
        <Brand />
        <button aria-label="Open menu" onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-surface-2">
          <Menu className="size-5" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="animate-fade-up absolute inset-y-0 left-0 flex w-72 flex-col gap-6 border-r border-border bg-bg px-3 py-4">
            <div className="flex items-center justify-between">
              <Brand />
              <button aria-label="Close menu" onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-surface-2">
                <X className="size-5" />
              </button>
            </div>
            <NavLinks onNavigate={() => setOpen(false)} />
            <div className="mt-auto">
              <StatusFooter />
            </div>
          </div>
        </div>
      )}

      <main id="main" className="min-w-0 flex-1 pt-14 lg:pt-0">
        {children}
      </main>
    </div>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-[12px] font-medium text-muted">{eyebrow}</div>}
        <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.025em] text-fg">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[14px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9", className)}>{children}</div>;
}
