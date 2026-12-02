"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, ChevronDown, ChevronsLeft, ChevronsRight, GraduationCap, KeyRound, Languages, LogOut, Menu, Search, ShieldAlert, X } from "lucide-react";
import { useExtra } from "@/lib/extra";
import { AuthScreen, ChangePasswordModal } from "./Auth";
import { AssistantDock, AssistantPanel, RobotAvatar } from "./Assistant";
import { useApp } from "@/lib/store";
import { ACCESS, ALL_ITEMS, NAV, ROLES, canAccess, tr, type NavItem } from "@/lib/app";
import { Avatar, Dropdown, PageSkeleton, Popover, Select, Toaster, useClickOutside } from "./ui";
import { cn, longDate, TODAY } from "@/lib/utils";

export type Period = "today" | "week" | "month" | "quarter" | "year";
const PCtx = createContext<{ period: Period; setPeriod: (p: Period) => void }>({ period: "week", setPeriod: () => {} });
export const usePeriod = () => useContext(PCtx);
export const PERIODS: { value: Period; label: string }[] = [
  { value: "today", label: "Сегодня" }, { value: "week", label: "Эта неделя" }, { value: "month", label: "Этот месяц" }, { value: "quarter", label: "Квартал" }, { value: "year", label: "Учебный год" },
];

/* ---------- Темы оформления ---------- */
export type ThemeId = "olive" | "graphite" | "terracotta" | "indigo" | "light";
export const THEMES: { id: ThemeId; name: string; hint?: string; swatch: string[] }[] = [
  { id: "olive", name: "Оливковая", hint: "Рекомендуемая", swatch: ["#4f7d38", "#a9c48f", "#dce9d0"] },
  { id: "graphite", name: "Графитовая", swatch: ["#2f3640", "#8a929c", "#dde1e6"] },
  { id: "terracotta", name: "Терракотовая", swatch: ["#b4643f", "#dba486", "#f1dccf"] },
  { id: "indigo", name: "Индиго", swatch: ["#5059a8", "#9ea4d6", "#dcdff3"] },
  { id: "light", name: "Светлая", swatch: ["#3b8ee6", "#9cc8f3", "#d5e8fb"] },
];
const THEME_KEY = "schoolos:theme";
const themeSubs = new Set<() => void>();
function readTheme(): ThemeId { try { return (localStorage.getItem(THEME_KEY) as ThemeId) || "olive"; } catch { return "olive"; } }
export function setTheme(t: ThemeId) {
  try { localStorage.setItem(THEME_KEY, t); } catch { /* хранилище недоступно */ }
  document.documentElement.setAttribute("data-theme", t);
  themeSubs.forEach((f) => f());
}
export function useTheme(): ThemeId {
  return useSyncExternalStore((cb) => { themeSubs.add(cb); return () => { themeSubs.delete(cb); }; }, readTheme, () => "olive");
}

function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 px-5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-white"><GraduationCap size={20} /></span>
      {!collapsed && <div className="leading-tight"><p className="text-[17px] font-bold text-ink">SchoolOS</p><p className="text-[11px] text-ink3">Управление школой</p></div>}
    </div>
  );
}

const NAV_OPEN_KEY = "schoolos:nav-open";
function readOpen(): string[] { try { return JSON.parse(localStorage.getItem(NAV_OPEN_KEY) || "[]"); } catch { return []; } }

function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { role, lang } = useApp();
  const x = useExtra();
  const path = usePathname();
  const allowed = ACCESS[role];
  // Счётчик только там, где он требует действия: новые заявки на приём.
  const counts: Record<string, number> = { "/admissions": x.leads.filter((l) => l.stage !== "enrolled" && l.stage !== "lost").length };
  const isActive = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  const sections = NAV.map((sec) => ({ ...sec, items: sec.items.filter((i) => allowed.includes(i.href)) })).filter((sec) => sec.items.length);
  const total = sections.reduce((n, sec) => n + sec.items.length, 0);
  const activeSec = sections.find((sec) => sec.items.some((i) => isActive(i.href)))?.ru;
  const [open, setOpen] = useState<string[]>(readOpen);
  const toggle = (ru: string) => setOpen((o) => { const next = o.includes(ru) ? o.filter((v) => v !== ru) : [...o, ru]; try { localStorage.setItem(NAV_OPEN_KEY, JSON.stringify(next)); } catch { /* без сохранения */ } return next; });

  const link = (i: NavItem, nested = false) => {
    const active = isActive(i.href);
    const label = role === "parent" && i.href === "/" ? "Мой ребёнок" : i.ru;
    const n = counts[i.href] ?? 0;
    return (
      <Link key={i.href} href={i.href} onClick={onNavigate} title={collapsed ? tr(lang, label) : undefined} aria-current={active ? "page" : undefined}
        className={cn("group relative my-px flex items-center gap-3 rounded-xl py-2 text-[13.5px] font-medium transition", collapsed ? "justify-center px-3" : "px-3",
          active ? "bg-brand text-white shadow-sm" : "text-ink2 hover:bg-slate-100 hover:text-ink")}>
        {(!nested || collapsed) && <i.icon size={18} className={cn("shrink-0", active ? "text-white" : "text-ink3 group-hover:text-ink2")} />}
        {!collapsed && <span className="flex-1 truncate">{tr(lang, label)}</span>}
        {!collapsed && n > 0 && <span className={cn("tnum rounded-full px-2 py-0.5 text-[11px] font-semibold", active ? "bg-white/20 text-white" : "bg-brand-50 text-brand")}>{n}</span>}
      </Link>
    );
  };

  // Свёрнутое меню (только значки): разделы отделены тонкой линией.
  if (collapsed) return (
    <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Главное меню">
      {sections.map((sec, k) => <div key={sec.ru}>{k > 0 && <div className="mx-2 my-2 h-px bg-line" />}{sec.items.map((i) => link(i))}</div>)}
    </nav>
  );
  // Короткое меню (охрана, кухня, родитель…): простой список без разделов.
  if (total <= 9) return <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Главное меню">{sections.flatMap((sec) => sec.items).map((i) => link(i))}</nav>;

  return (
    <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Главное меню">
      {sections.map((sec) => {
        // Раздел из одного доступного пункта — сразу ссылка, без заголовка.
        if (sec.items.length === 1) return link(sec.items[0]);
        const isOpen = open.includes(sec.ru) || sec.ru === activeSec;
        const hasActive = sec.ru === activeSec;
        return (
          <div key={sec.ru} className="mt-1">
            <button onClick={() => toggle(sec.ru)} aria-expanded={isOpen}
              className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] font-semibold transition hover:bg-slate-100", hasActive ? "text-ink" : "text-ink2")}>
              <sec.icon size={18} className={cn("shrink-0", hasActive ? "text-brand" : "text-ink3")} />
              <span className="flex-1 truncate">{tr(lang, sec.ru)}</span>
              <ChevronDown size={15} className={cn("shrink-0 text-ink3 transition-transform duration-200", isOpen ? "rotate-180" : "")} />
            </button>
            {isOpen && <div className="anim-fade mb-1 ml-[21px] border-l border-line pl-2">{sec.items.map((i) => link(i, true))}</div>}
          </div>
        );
      })}
    </nav>
  );
}

function GlobalSearch({ mobile, onDone }: { mobile?: boolean; onDone?: () => void }) {
  const { db, role, lang } = useApp();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  // Ctrl+K / Cmd+K — перейти к поиску
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); } };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, []);
  const res = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const pages = ALL_ITEMS.filter((i) => ACCESS[role].includes(i.href) && (tr(lang, i.ru).toLowerCase().includes(s) || i.ru.toLowerCase().includes(s))).slice(0, 3).map((i) => ({ k: i.href, t: tr(lang, i.ru), s: "Раздел", href: i.href, n: "" }));
    const st = role === "parent" || !ACCESS[role].includes("/students") ? [] : db.students.filter((x) => x.fullName.toLowerCase().includes(s) || x.id.toLowerCase().includes(s) || x.rfid.toLowerCase().includes(s)).slice(0, 5).map((x) => ({ k: x.id, t: x.last + " " + x.first, s: `Ученик · ${x.classId}`, href: `/students/${x.id}`, n: x.fullName }));
    const te = ACCESS[role].includes("/teachers") ? db.teachers.filter((x) => x.name.toLowerCase().includes(s)).slice(0, 3).map((x) => ({ k: x.id, t: x.name, s: "Учитель", href: `/teachers/${x.id}`, n: "" })) : [];
    return [...pages, ...st, ...te];
  }, [q, db, role, lang]);
  return (
    <div ref={ref} className={cn("relative w-full", mobile ? "" : "hidden max-w-md md:block")}>
      <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink3" />
      <input ref={input} autoFocus={mobile} type="search" enterKeyHint="search" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} placeholder={lang === "uz" ? "O‘quvchi, o‘qituvchi, guruhni qidirish…" : "Поиск ученика, учителя, группы…"} aria-label="Глобальный поиск"
        className={cn("h-10 w-full rounded-xl border border-line bg-white pl-10 text-sm transition focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15", mobile ? "h-11 pr-3" : "pr-16")} />
      {!mobile && <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-line bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-ink3">Ctrl K</kbd>}
      {open && q.trim().length >= 2 && (
        <div className="anim-pop absolute left-0 top-12 z-40 w-full overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-card">
          {res.length === 0 ? <p className="px-3 py-6 text-center text-sm text-ink3">Ничего не найдено</p> : res.map((r) => (
            <button key={r.k} onClick={() => { router.push(r.href); setOpen(false); setQ(""); onDone?.(); }} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left hover:bg-slate-50">
              <Avatar name={r.t} size={28} /><div className="min-w-0"><p className="truncate text-sm font-medium text-ink">{r.t}</p><p className="truncate text-xs text-ink3">{r.s}</p></div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Notifications() {
  const { db, unread, markRead, stats } = useApp();
  const items = [
    ...db.gates.filter((g) => !g.online).map((g) => ({ k: g.id, tone: "bad" as const, t: `Турникет «${g.name}» не отвечает`, s: `Последняя связь · ${g.lastPing}` })),
    ...(stats.debtors ? [{ k: "d", tone: "warn" as const, t: `${stats.debtors} учеников с просроченной оплатой`, s: "Финансы · сегодня" }] : []),
    ...db.notifications.filter((n) => n.status === "failed").slice(0, 2).map((n) => ({ k: n.id, tone: "bad" as const, t: `Не доставлено: ${n.kind.toLowerCase()}`, s: `${n.to} · ${n.time}` })),
    ...db.events.slice(0, 3).flatMap((e) => { const s = db.students.find((x) => x.id === e.studentId); return s ? [{ k: e.id, tone: "ok" as const, t: `${s.last} ${s.first} — ${e.type === "in" ? "вход" : "выход"}`, s: `${db.gates.find((g) => g.id === e.gate)?.name ?? "—"} · ${e.time.slice(0, 5)}` }] : []; }),
  ];
  return (
    <Popover width={360} trigger={
      <button aria-label="Уведомления" onClick={markRead} className="relative grid h-10 w-10 place-items-center rounded-xl text-ink2 transition hover:bg-slate-100">
        <Bell size={19} />{unread > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[10px] font-semibold text-white">{Math.min(unread, 99)}</span>}
      </button>}>
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-line px-4 py-3"><p className="text-sm font-semibold">Уведомления</p><button onClick={close} className="text-ink3"><X size={15} /></button></div>
          <div className="max-h-96 overflow-y-auto p-1.5">
            {items.map((i) => (
              <div key={i.k} className="flex gap-3 rounded-lg px-2.5 py-2.5 hover:bg-slate-50">
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", i.tone === "bad" ? "bg-bad" : i.tone === "warn" ? "bg-warn" : "bg-ok")} />
                <div className="min-w-0"><p className="text-sm text-ink">{i.t}</p><p className="text-xs text-ink3">{i.s}</p></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Popover>
  );
}

/** Быстрый выбор темы в меню профиля. */
function ThemeDots() {
  const cur = useTheme();
  return (
    <div className="mt-2.5 flex items-center gap-1.5" role="radiogroup" aria-label="Тема оформления">
      {THEMES.map((t) => <button key={t.id} role="radio" aria-checked={cur === t.id} title={t.name} aria-label={t.name} onClick={(e) => { e.stopPropagation(); setTheme(t.id); }}
        className={cn("h-6 w-6 rounded-full border-2 transition", cur === t.id ? "border-ink scale-110" : "border-white shadow")} style={{ background: t.swatch[0] }} />)}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { role, me: user, logout, lang, setLang, db, sidebarCollapsed, setSidebarCollapsed, toast, hydrated } = useApp();
  const path = usePathname();
  const router = useRouter();
  const [mobile, setMobile] = useState(false);
  const [period, setPeriod] = useState<Period>("week");
  const [pwOpen, setPwOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const me = ROLES.find((r) => r.id === role)!;
  // ИИ-помощник — для сотрудников (родители пользуются Telegram-ботом).
  const aiOn = role !== "parent" && role !== "student";
  const allowed = canAccess(role, path);

  useEffect(() => { if (hydrated && user && !allowed) router.replace(me.home); }, [allowed, hydrated, user, me.home, router]);
  useEffect(() => { document.documentElement.lang = lang === "uz" ? "uz" : "ru"; }, [lang]);

  const w = sidebarCollapsed ? "lg:w-[72px]" : "lg:w-[256px]";

  // Без входа — только экран авторизации (или мастер первого запуска).
  if (!user) return (<><AuthScreen /><Toaster /></>);

  return (
    <PCtx.Provider value={{ period, setPeriod }}>
      <div className="min-h-screen min-h-dvh bg-bg">
        {mobile && <div className="anim-fade fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setMobile(false)} />}
        <aside className={cn("fixed inset-y-0 left-0 z-40 flex w-[min(264px,85vw)] flex-col border-r border-line bg-white pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] transition-all duration-200 print:hidden", w, mobile ? "translate-x-0" : "-translate-x-full lg:translate-x-0")}>
          <div className="flex h-[72px] shrink-0 items-center justify-between"><Logo collapsed={sidebarCollapsed} />{mobile && <button className="mr-2 grid h-10 w-10 place-items-center text-ink3 lg:hidden" onClick={() => setMobile(false)} aria-label="Закрыть меню"><X size={18} /></button>}</div>
          <SidebarNav collapsed={sidebarCollapsed && !mobile} onNavigate={() => setMobile(false)} />
          {aiOn && <AssistantDock collapsed={sidebarCollapsed && !mobile} onOpen={() => { setMobile(false); setAiOpen(true); }} />}
          <div className="hidden border-t border-line p-3 lg:block">
            <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-ink2 hover:bg-slate-100" aria-label="Свернуть меню">
              {sidebarCollapsed ? <ChevronsRight size={17} className="mx-auto" /> : <><ChevronsLeft size={17} />Свернуть</>}
            </button>
          </div>
        </aside>

        <div className={cn("transition-all duration-200", sidebarCollapsed ? "lg:pl-[72px]" : "lg:pl-[256px]")}>
          <header className="sticky top-0 z-20 flex h-[64px] items-center gap-2 border-b border-line bg-white/90 pl-[max(12px,env(safe-area-inset-left))] pr-[max(12px,env(safe-area-inset-right))] backdrop-blur-md sm:h-[72px] sm:gap-3 sm:px-6 print:hidden">
            {searchOpen && (
              <div className="anim-fade absolute inset-0 z-30 flex items-center gap-2 bg-white px-3 md:hidden">
                <GlobalSearch mobile onDone={() => setSearchOpen(false)} />
                <button onClick={() => setSearchOpen(false)} className="h-11 shrink-0 px-2 text-sm font-semibold text-ink2">Отмена</button>
              </div>
            )}
            <button className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line lg:hidden" onClick={() => setMobile(true)} aria-label="Открыть меню"><Menu size={18} /></button>
            <GlobalSearch />
            <div className="min-w-0 leading-tight md:hidden">
              <p className="truncate text-sm font-bold text-ink">{db.settings.school}</p>
              <p className="truncate text-xs text-ink3">{longDate(TODAY)}</p>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              <button onClick={() => setSearchOpen(true)} aria-label="Поиск" className="grid h-10 w-10 place-items-center rounded-xl text-ink2 hover:bg-slate-100 md:hidden"><Search size={19} /></button>
              {aiOn && <button onClick={() => setAiOpen(true)} aria-label="ИИ-помощник" className="grid h-10 w-10 place-items-center rounded-xl lg:hidden"><RobotAvatar size={34} /></button>}
              <div className="hidden sm:block w-36"><Select value={period} onChange={(e) => setPeriod(e.target.value as Period)} aria-label="Период">{PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select></div>
              <button onClick={() => setLang(lang === "ru" ? "uz" : "ru")} aria-label="Язык" className="hidden h-10 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-semibold text-ink2 hover:bg-slate-100 sm:flex"><Languages size={15} />{lang === "ru" ? "RU" : "UZ"}</button>
              <Notifications />
              <Dropdown align="right" trigger={
                <button className="flex items-center gap-2.5 rounded-xl py-1 pl-1 pr-2 transition hover:bg-slate-100" aria-label="Профиль">
                  <Avatar name={user.name} size={36} /><div className="hidden text-left leading-tight sm:block"><p className="text-[13.5px] font-bold text-ink">{user.name}</p><p className="text-[11.5px] text-ink3">{me.ru}</p></div>
                </button>}
                header={<div className="border-b border-line px-2.5 pb-2.5 pt-1.5"><p className="text-sm font-bold text-ink">{user.name}</p><p className="text-xs text-ink3">{user.email} · {me.ru}</p><ThemeDots /></div>}
                items={[
                  { label: "Сменить пароль", icon: KeyRound, onClick: () => setPwOpen(true) },
                  { label: lang === "ru" ? "Переключить на O‘zbekcha" : "Русский тилига ўтиш", icon: Languages, onClick: () => setLang(lang === "ru" ? "uz" : "ru") },
                  { label: tr(lang, "Выйти"), icon: LogOut, onClick: () => { logout(); router.push("/"); toast("Вы вышли из системы", "info"); } },
                ]} />
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1480px] px-[max(16px,env(safe-area-inset-left))] py-5 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-8 sm:py-7">
            {path === "/" && role !== "parent" && role !== "teacher" && <div className="mb-4 sm:hidden"><Select value={period} onChange={(e) => setPeriod(e.target.value as Period)} aria-label="Период">{PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select></div>}
            {!hydrated ? <PageSkeleton /> : !allowed ? (
              <div className="grid place-items-center py-24 text-center"><div><span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-bad-50 text-bad"><ShieldAlert size={22} /></span><p className="font-medium">Нет доступа к разделу</p><p className="text-sm text-ink2">Роль «{me.ru}» не имеет прав. Перенаправляем…</p></div></div>
            ) : <div key={path + role} className="anim-up">{children}</div>}
          </main>
        </div>
        <Toaster />
        {aiOn && <AssistantPanel open={aiOpen} onClose={() => setAiOpen(false)} />}
        <ChangePasswordModal open={pwOpen || !!user.mustChangePassword} forced={!!user.mustChangePassword} onClose={() => setPwOpen(false)} />
      </div>
    </PCtx.Provider>
  );
}
