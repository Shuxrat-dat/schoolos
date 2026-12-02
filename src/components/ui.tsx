"use client";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { X, Check, AlertTriangle, Info, XCircle, Search, ChevronDown, Inbox, type LucideIcon } from "lucide-react";
import { cn, gradFor, initials } from "@/lib/utils";
import { useApp } from "@/lib/store";

/* ---------- Button ---------- */
type BtnV = "primary" | "secondary" | "ghost" | "danger" | "soft";
const BV: Record<BtnV, string> = {
  primary: "bg-brand text-white hover:bg-brand-600 shadow-sm",
  secondary: "bg-white text-ink border border-line hover:border-slate-300 hover:bg-slate-50",
  ghost: "text-ink2 hover:bg-slate-100",
  danger: "bg-bad text-white hover:bg-red-700",
  soft: "bg-brand-50 text-brand hover:bg-brand-100",
};
export function Button({ variant = "secondary", size = "md", icon: Icon, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnV; size?: "sm" | "md" | "lg"; icon?: LucideIcon }) {
  return (
    <button {...p} className={cn("inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold whitespace-nowrap transition active:scale-[.97] disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
      size === "sm" ? "h-9 px-3 text-[13px] sm:h-8" : size === "lg" ? "h-12 px-5 text-[15px] sm:h-11" : "h-11 px-4 text-sm sm:h-10", BV[variant], className)}>
      {Icon && <Icon size={size === "sm" ? 14 : 16} />}{children}
    </button>
  );
}
export function IconButton({ icon: Icon, label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <Tooltip text={label}>
      <button {...p} aria-label={label} className={cn("grid h-10 w-10 place-items-center rounded-lg text-ink2 sm:h-8 sm:w-8 transition hover:bg-slate-100 hover:text-ink active:scale-95", className)}><Icon size={16} /></button>
    </Tooltip>
  );
}

/* ---------- Layout bits ---------- */
export function Card({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={cn("min-w-0 rounded-2xl border border-line/80 bg-white shadow-card", className)}>{children}</div>;
}
export function CardHeader({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
      <div className="min-w-0"><h3 className="text-[15px] font-semibold text-ink">{title}</h3>{sub && <p className="mt-0.5 text-xs text-ink3">{sub}</p>}</div>
      {action}
    </div>
  );
}
export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-[22px] font-bold leading-tight text-ink sm:text-2xl">{title}</h1>{sub && <p className="mt-1 text-sm text-ink2">{sub}</p>}</div>
      {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
    </div>
  );
}

/* ---------- Badge ---------- */
export type Tone = "ok" | "warn" | "bad" | "brand" | "gray" | "sky";
const TONE: Record<Tone, string> = {
  ok: "bg-ok-50 text-ok ring-emerald-600/15", warn: "bg-warn-50 text-warn ring-amber-600/20", bad: "bg-bad-50 text-bad ring-red-600/15",
  brand: "bg-brand-50 text-brand ring-indigo-600/15", gray: "bg-slate-100 text-slate-600 ring-slate-500/10", sky: "bg-sky-50 text-sky ring-sky-600/15",
};
export function Badge({ tone = "gray", children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", TONE[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}{children}
    </span>
  );
}
export const PAY_TONE: Record<string, [Tone, string]> = { paid: ["ok", "Оплачено"], partial: ["warn", "Частично"], overdue: ["bad", "Просрочено"], pending: ["gray", "Ожидается"] };
export function PayBadge({ status }: { status: string }) { const [t, l] = PAY_TONE[status] ?? ["gray", status]; return <Badge tone={t} dot>{l}</Badge>; }

/* ---------- Avatar ---------- */
export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full font-semibold text-white select-none", className)}
      style={{ width: size, height: size, fontSize: size * 0.38, background: gradFor(name) }}>{initials(name)}</span>
  );
}

/* ---------- Form controls ---------- */
const ctl = "w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink placeholder:text-ink3 transition focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15 disabled:bg-slate-50";
export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  // Подходящая клавиатура на телефоне: цифры для сумм, «телефонная» для номеров, «@» для e-mail.
  const phoneLike = !p.type && typeof p.placeholder === "string" && p.placeholder.trim().startsWith("+998");
  const kb: InputHTMLAttributes<HTMLInputElement> =
    p.type === "number" ? { inputMode: "decimal" } : p.type === "tel" || phoneLike ? { type: "tel", inputMode: "tel", autoComplete: "tel" } : p.type === "email" ? { inputMode: "email", autoComplete: "email", autoCapitalize: "none", spellCheck: false } : {};
  return <input {...kb} {...p} type={kb.type ?? p.type} className={cn(ctl, "h-11 sm:h-9", className)} />;
}
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea {...p} className={cn(ctl, "py-2", className)} />; }
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select {...p} className={cn(ctl, "h-11 appearance-none pr-8 sm:h-9", className)}>{children}</select>
      <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink3" />
    </div>
  );
}
export function SearchInput({ value, onChange, placeholder = "Поиск…", className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink3" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} type="search" enterKeyHint="search" className={cn(ctl, "h-11 pl-9 sm:h-10")} />
    </div>
  );
}
export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-xs font-medium text-ink2">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-bad">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink3">{hint}</span> : null}
    </label>
  );
}
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cn("relative h-5 w-9 shrink-0 rounded-full transition before:absolute before:-inset-3 before:content-['']", checked ? "bg-brand" : "bg-slate-300")}>
      <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", checked ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}
export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto rounded-lg bg-slate-100 p-0.5">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={cn("whitespace-nowrap rounded-md px-3 py-2 text-[13px] font-medium transition sm:py-1.5", value === o.value ? "bg-white text-ink shadow-sm" : "text-ink2 hover:text-ink")}>{o.label}</button>
      ))}
    </div>
  );
}
export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; icon?: LucideIcon; count?: number }[] }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button key={t.value} onClick={() => onChange(t.value)}
          className={cn("relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-3 text-sm sm:py-2.5 font-medium transition", value === t.value ? "text-brand" : "text-ink2 hover:text-ink")}>
          {t.icon && <t.icon size={15} />}{t.label}{t.count != null && <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-ink2">{t.count}</span>}
          {value === t.value && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded bg-brand" />}
        </button>
      ))}
    </div>
  );
}

/* ---------- Tooltip / Dropdown ---------- */
export function Tooltip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <span className="group/tt relative inline-flex">
      {children}
      <span role="tooltip" className="pointer-events-none absolute hidden [@media(hover:hover)]:block -top-8 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] font-medium text-white opacity-0 transition delay-300 group-hover/tt:opacity-100">{text}</span>
    </span>
  );
}
export function useClickOutside(ref: React.RefObject<HTMLElement | null>, fn: () => void, on: boolean) {
  useEffect(() => {
    if (!on) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) fn(); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") fn(); };
    document.addEventListener("mousedown", h); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [ref, fn, on]);
}
export interface MenuItem { label: string; icon?: LucideIcon; onClick: () => void; danger?: boolean; hidden?: boolean }
export function Dropdown({ trigger, items, align = "right", header }: { trigger: ReactNode; items: MenuItem[]; align?: "left" | "right"; header?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  return (
    <div ref={ref} className="relative inline-block">
      <div onClick={() => setOpen((o) => !o)}>{trigger}</div>
      {open && (
        <div className={cn("anim-pop absolute z-40 mt-1.5 min-w-48 max-w-[calc(100vw-24px)] rounded-xl border border-line bg-white p-1 shadow-xl shadow-slate-900/10", align === "right" ? "right-0" : "left-0")}>
          {header}
          {items.filter((i) => !i.hidden).map((i) => (
            <button key={i.label} onClick={() => { setOpen(false); i.onClick(); }}
              className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-3 text-left text-sm transition sm:py-2 hover:bg-slate-50", i.danger ? "text-bad hover:bg-bad-50" : "text-ink")}>
              {i.icon && <i.icon size={15} className={i.danger ? "" : "text-ink3"} />}{i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Popover({ trigger, children, align = "right", width = 340 }: { trigger: ReactNode; children: (close: () => void) => ReactNode; align?: "left" | "right"; width?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  return (
    <div ref={ref} className="relative">
      <div onClick={() => setOpen((o) => !o)}>{trigger}</div>
      {open && <div style={{ width }} className={cn("anim-pop absolute z-40 mt-2 max-w-[calc(100vw-24px)] rounded-xl border border-line bg-white shadow-xl shadow-slate-900/10", align === "right" ? "right-0" : "left-0")}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, sub, children, footer, size = "md" }: { open: boolean; onClose: () => void; title: string; sub?: string; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl" }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; };
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" }[size];
  // Портал в body: анимация страницы (transform) не должна сдвигать окно относительно экрана.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="anim-fade absolute inset-0 bg-[#1f2722]/30" onClick={onClose} />
      <div className={cn("anim-pop relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-white shadow-[0_24px_64px_rgba(31,39,34,.18)] sm:rounded-3xl", w)}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div><h2 className="text-base font-semibold text-ink">{title}</h2>{sub && <p className="mt-0.5 text-sm text-ink2">{sub}</p>}</div>
          <button onClick={onClose} aria-label="Закрыть" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-slate-100 sm:h-8 sm:w-8"><X size={17} /></button>
        </div>
        <div className="overscroll-contain overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-slate-50/60 px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:rounded-b-2xl [&>button]:max-sm:flex-1">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
export function ConfirmDialog({ open, onClose, onConfirm, title, text, confirmLabel = "Удалить" }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; text: string; confirmLabel?: string }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm"
      footer={<><Button onClick={onClose}>Отмена</Button><Button variant="danger" onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</Button></>}>
      <div className="flex gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-bad-50 text-bad"><AlertTriangle size={18} /></span><p className="text-sm text-ink2">{text}</p></div>
    </Modal>
  );
}

/* ---------- Stat / progress / empty / skeleton ---------- */
const STONE: Record<Tone, string> = { ok: "bg-ok-50 text-ok", warn: "bg-warn-50 text-warn", bad: "bg-bad-50 text-bad", brand: "bg-brand-50 text-brand", gray: "bg-slate-100 text-slate-600", sky: "bg-sky-50 text-sky" };
export function StatCard({ label, value, sub, icon: Icon, tone = "brand", delay = 0 }: { label: string; value: ReactNode; sub?: ReactNode; icon: LucideIcon; tone?: Tone; delay?: number }) {
  return (
    <Card className="anim-up flex min-w-0 flex-col items-start gap-3 p-4 transition hover:-translate-y-0.5 sm:flex-row sm:gap-3.5" style={{ animationDelay: `${delay}ms` }}>
      <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full", STONE[tone])}><Icon size={20} /></span>
      <div className="min-w-0">
        <div className="tnum break-words text-[22px] font-bold leading-tight text-ink sm:text-[24px]">{value}</div>
        <p className="mt-0.5 text-[13px] font-medium text-ink2">{label}</p>
        {sub && <p className="mt-1.5 text-xs text-ink3">{sub}</p>}
      </div>
    </Card>
  );
}
export function Progress({ value, tone = "brand", className }: { value: number; tone?: Tone; className?: string }) {
  const c = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", brand: "bg-brand", gray: "bg-slate-400", sky: "bg-sky" }[tone];
  return <div className={cn("h-1.5 overflow-hidden rounded-full bg-slate-100", className)}><div className={cn("h-full rounded-full transition-all duration-500", c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}
export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-ink3"><Inbox size={22} /></span>
      <p className="font-medium text-ink">{title}</p>{text && <p className="mt-1 max-w-xs text-sm text-ink2">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export const Skeleton = ({ className }: { className?: string }) => <div className={cn("skel", className)} />;
export function PageSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Загрузка">
      <div className="flex items-end justify-between"><div className="space-y-2"><Skeleton className="h-6 w-56" /><Skeleton className="h-4 w-80" /></div><Skeleton className="h-9 w-32" /></div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[104px] rounded-xl" />)}</div>
      <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72 rounded-xl" /><Skeleton className="h-72 rounded-xl" /></div>
    </div>
  );
}

/* ---------- Toaster ---------- */
export function Toaster() {
  const { toasts, dismissToast } = useApp();
  const ic = { success: [Check, "bg-ok"], error: [XCircle, "bg-bad"], warn: [AlertTriangle, "bg-warn"], info: [Info, "bg-brand"] } as const;
  return (
    <div className="pointer-events-none fixed bottom-[max(16px,env(safe-area-inset-bottom))] right-3 z-[60] flex w-[min(calc(100vw-24px),380px)] sm:right-4 flex-col gap-2" aria-live="polite">
      {toasts.map((t) => {
        const [I, bg] = ic[t.kind];
        return (
          <div key={t.id} className="anim-slide pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-white p-3.5 shadow-xl shadow-slate-900/10">
            <span className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-white", bg)}><I size={12} strokeWidth={3} /></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-medium text-ink">{t.msg}</p>{t.sub && <p className="mt-0.5 text-xs text-ink2">{t.sub}</p>}</div>
            <button onClick={() => dismissToast(t.id)} aria-label="Закрыть" className="text-ink3 hover:text-ink"><X size={14} /></button>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- chart helpers ---------- */
export const CHART = { brand: "var(--brand)", ok: "#2f8f4e", warn: "#d9822b", bad: "#d64545", sky: "#3478c6", grid: "#eef0ec", axis: "#98a19c", violet: "#7c6bb8" };
export const tooltipStyle = { borderRadius: 10, border: "1px solid #e5e7eb", boxShadow: "0 8px 24px rgba(15,23,42,.10)", fontSize: 12, padding: "8px 10px" };
