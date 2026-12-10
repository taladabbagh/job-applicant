"use client";

import { clsx, type ClassValue } from "clsx";
import { Loader2, X } from "lucide-react";
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { twMerge } from "tailwind-merge";
import type { Tone } from "@/lib/types";

export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

// ── Buttons ──────────────────────────────────────────────────────────────

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:bg-accent-hover shadow-sm",
  secondary: "bg-surface text-fg border border-border hover:bg-surface-2 hover:border-border-strong shadow-[var(--shadow-sm)]",
  outline: "border border-border-strong text-fg hover:bg-surface-2",
  ghost: "text-fg-2 hover:bg-surface-2 hover:text-fg",
  danger: "bg-danger-soft text-danger hover:brightness-95 border border-transparent",
};
const SIZES = { sm: "h-8 px-2.5 text-[13px] gap-1.5", md: "h-9 px-3.5 text-sm gap-2", lg: "h-11 px-5 text-[15px] gap-2" };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: keyof typeof SIZES;
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-[background,border,color,box-shadow,filter] duration-150 disabled:opacity-50 disabled:pointer-events-none select-none",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cn("inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg", className)}
      {...rest}
    >
      {children}
    </button>
  );
}

// ── Badges & pills ───────────────────────────────────────────────────────

const TONES: Record<Tone, string> = {
  neutral: "bg-surface-2 text-fg-2 border-border",
  info: "bg-info-soft text-info border-transparent",
  accent: "bg-accent-soft text-accent-ink border-transparent",
  warning: "bg-warning-soft text-warning border-transparent",
  success: "bg-success-soft text-success border-transparent",
  danger: "bg-danger-soft text-danger border-transparent",
  muted: "bg-transparent text-muted border-border",
};

export function Badge({ tone = "neutral", className, children, icon, title }: { tone?: Tone; className?: string; children: ReactNode; icon?: ReactNode; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11.5px] font-medium leading-4 whitespace-nowrap", TONES[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

export function Dot({ tone = "neutral" }: { tone?: Tone }) {
  const c: Record<Tone, string> = {
    neutral: "bg-faint", info: "bg-info", accent: "bg-accent", warning: "bg-warning", success: "bg-success", danger: "bg-danger", muted: "bg-border-strong",
  };
  return <span aria-hidden className={cn("inline-block size-1.5 shrink-0 rounded-full", c[tone])} />;
}

// ── Surfaces ─────────────────────────────────────────────────────────────

export function Card({ className, children, as: As = "section", ...rest }: { className?: string; children: ReactNode; as?: "section" | "div" | "article" } & Record<string, unknown>) {
  return (
    <As className={cn("rounded-xl border border-border bg-surface shadow-[var(--shadow-sm)]", className)} {...rest}>
      {children}
    </As>
  );
}

export function CardHeader({ title, description, actions, icon, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <header className={cn("flex items-start justify-between gap-3 px-5 pt-4 pb-3", className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && <span className="mt-0.5 text-muted">{icon}</span>}
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-fg">{title}</h2>
          {description && <p className="mt-0.5 text-[12.5px] text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </header>
  );
}

// ── Form controls ────────────────────────────────────────────────────────

const control =
  "w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg placeholder:text-faint transition-[border,box-shadow] hover:border-border-strong focus:border-accent focus:outline-none focus:ring-3 focus:ring-[var(--ring)] disabled:opacity-60";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(control, "h-9", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(control, "min-h-20 py-2 leading-relaxed", className)} {...rest} />;
});

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(control, "h-9 cursor-pointer pr-8", className)} {...rest}>
      {children}
    </select>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-[12.5px] font-medium text-fg-2">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-[12px] text-muted">{hint}</p>}
    </div>
  );
}

export function Switch({ checked, onChange, label, description, hideLabel }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; hideLabel?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className={hideLabel ? "sr-only" : "block text-sm font-medium text-fg"}>{label}</span>
        {description && <span className="mt-0.5 block text-[12.5px] text-muted">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors", checked ? "bg-accent" : "bg-surface-3")}
      >
        <span className={cn("absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform", checked && "translate-x-4")} />
      </button>
    </label>
  );
}

/** Tag/chip editor for string lists. Enter or comma to add. */
export function TagInput({ value, onChange, placeholder, label }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; label: string }) {
  const add = (raw: string) => {
    const items = raw.split(",").map((s) => s.trim()).filter(Boolean).filter((s) => !value.includes(s));
    if (items.length) onChange([...value, ...items]);
  };
  return (
    <div className={cn(control, "flex min-h-9 flex-wrap items-center gap-1.5 px-2 py-1.5 focus-within:border-accent focus-within:ring-3 focus-within:ring-[var(--ring)]")}>
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-md bg-surface-2 py-0.5 pr-1 pl-2 text-[12.5px] text-fg-2">
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="rounded p-0.5 text-faint hover:bg-surface-3 hover:text-fg">
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        aria-label={label}
        className="min-w-28 flex-1 bg-transparent py-0.5 text-sm outline-none placeholder:text-faint"
        placeholder={value.length ? "" : placeholder}
        onKeyDown={(e) => {
          const el = e.currentTarget;
          if ((e.key === "Enter" || e.key === ",") && el.value.trim()) {
            e.preventDefault();
            add(el.value);
            el.value = "";
          } else if (e.key === "Backspace" && !el.value && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={(e) => {
          if (e.currentTarget.value.trim()) {
            add(e.currentTarget.value);
            e.currentTarget.value = "";
          }
        }}
      />
    </div>
  );
}

// ── Feedback ─────────────────────────────────────────────────────────────

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 animate-spin text-muted", className)} aria-label="Loading" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-md", className)} aria-hidden />;
}

export function EmptyState({ icon, title, children, action, className }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      {icon && <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-surface-2 text-muted">{icon}</div>}
      <h3 className="text-[15px] font-semibold text-fg">{title}</h3>
      {children && <div className="mt-1 max-w-md text-[13px] leading-relaxed text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Callout({ tone = "info", icon, title, children, className, action }: { tone?: Tone; icon?: ReactNode; title?: ReactNode; children?: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <div role={tone === "danger" ? "alert" : "note"} className={cn("flex gap-3 rounded-xl border px-4 py-3 text-[13px]", TONES[tone], tone === "neutral" ? "" : "border-transparent", className)}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1 leading-relaxed">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Callout tone="danger" title="Something went wrong" action={onRetry && <Button size="sm" onClick={onRetry}>Retry</Button>}>
      {message}
    </Callout>
  );
}

// ── Scores ───────────────────────────────────────────────────────────────

const SCORE_COLOR: Record<Tone, string> = {
  success: "var(--success)", accent: "var(--accent)", warning: "var(--warning)", danger: "var(--danger)",
  info: "var(--info)", neutral: "var(--muted)", muted: "var(--faint)",
};

export function scoreToneOf(score: number | null | undefined): Tone {
  if (score == null) return "muted";
  if (score >= 80) return "success";
  if (score >= 65) return "accent";
  if (score >= 50) return "warning";
  return "danger";
}

/** Score chip: solid = AI analysis, dashed outline + "~" = rule-based pre-score. */
export function ScoreChip({ ai, heuristic, size = "md" }: { ai: number | null; heuristic: number | null | undefined; size?: "sm" | "md" }) {
  const isAi = ai != null;
  const score = isAi ? ai : heuristic ?? null;
  const tone = scoreToneOf(score);
  return (
    <span
      title={isAi ? `AI match score ${ai}/100` : `Quick pre-score ${heuristic ?? "—"}/100 (rule-based, not AI)`}
      className={cn(
        "tabular inline-flex shrink-0 items-center justify-center rounded-lg font-semibold",
        size === "md" ? "h-10 w-11 text-[15px]" : "h-7 w-9 text-[12.5px]",
        isAi ? TONES[tone] : "border border-dashed border-border-strong text-fg-2",
      )}
      style={isAi ? undefined : { color: SCORE_COLOR[tone] }}
    >
      {score == null ? "—" : isAi ? score : `~${score}`}
    </span>
  );
}

export function ScoreRing({ score, size = 112, label }: { score: number; size?: number; label?: string }) {
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = SCORE_COLOR[scoreToneOf(score)];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label ?? "Score"} ${score} out of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} style={{ transition: "stroke-dasharray .6s ease" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tabular text-[28px] leading-none font-semibold tracking-tight">{score}</span>
        <span className="mt-1 text-[11px] text-muted">{label ?? "/ 100"}</span>
      </div>
    </div>
  );
}

export function Meter({ value, tone, className }: { value: number; tone?: Tone; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)} role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(2, Math.min(100, value))}%`, background: SCORE_COLOR[tone ?? scoreToneOf(value)] }} />
    </div>
  );
}

// ── Dialog (native <dialog>) ─────────────────────────────────────────────

export function Dialog({ open, onClose, title, description, children, footer, wide }: { open: boolean; onClose: () => void; title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn("m-auto w-[calc(100%-2rem)] rounded-2xl border border-border bg-surface p-0 text-fg shadow-[var(--shadow-lg)] backdrop:bg-black/40", wide ? "max-w-3xl" : "max-w-lg")}
    >
      {open && (
        <div className="flex max-h-[85vh] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div>
              <h2 className="text-base font-semibold">{title}</h2>
              {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
            </div>
            <IconButton label="Close" onClick={onClose}>
              <X className="size-4" />
            </IconButton>
          </header>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <footer className="flex justify-end gap-2 border-t border-border bg-surface-2/50 px-5 py-3">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}

// ── Tabs ─────────────────────────────────────────────────────────────────

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; badge?: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b border-border">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            "relative -mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13.5px] font-medium whitespace-nowrap transition-colors",
            value === t.id ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg",
          )}
        >
          {t.label}
          {t.badge}
        </button>
      ))}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">{children}</kbd>;
}
