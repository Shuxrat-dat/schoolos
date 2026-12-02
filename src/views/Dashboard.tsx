"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { AlertCircle, ArrowRight, Banknote, BookPlus, GraduationCap, LogIn, LogOut, Send, UserCheck, UserPlus, UserX, Users, UtensilsCrossed, Wallet, ScanLine } from "lucide-react";
import { useApp, remaining } from "@/lib/store";
import { Avatar, Badge, Button, Card, CardHeader, CHART, EmptyState, PageHeader, PayBadge, Progress, Select, StatCard, tooltipStyle } from "@/components/ui";
import { usePeriod, PERIODS } from "@/components/Shell";
import { uzs, num, fmtDate, TODAY, longDate, isoLocal, todayDow, monthLabel, DOW } from "@/lib/utils";
import { canAccess, myChildId, tr } from "@/lib/app";
import { SLOT_TIMES } from "@/lib/seed";
import { useMaps } from "./Students";
import { TeacherCabinet } from "./Apps";

const NOTIF_TONE: Record<string, "ok" | "warn" | "bad" | "gray"> = { delivered: "ok", sent: "sky" as never, failed: "bad", pending: "warn" };
export const NOTIF_LABEL: Record<string, string> = { delivered: "Доставлено", sent: "Отправлено", failed: "Ошибка", pending: "В очереди" };
export const notifTone = (s: string) => (NOTIF_TONE[s] ?? "gray") as "ok" | "warn" | "bad" | "gray";

const SHORT_DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const MONTH_SHORT = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];
/** Последние n учебных дней (пн–пт) до сегодняшнего включительно, ISO-даты. */
function schoolDays(n: number) {
  const out: string[] = [];
  const d = new Date(TODAY + "T12:00:00");
  while (out.length < n) { if (d.getDay() >= 1 && d.getDay() <= 5) out.unshift(isoLocal(d)); d.setDate(d.getDate() - 1); }
  return out;
}
const dayLabel = (iso: string) => { const d = new Date(iso + "T12:00:00"); return `${SHORT_DAYS[(d.getDay() + 6) % 7]} ${iso.slice(8, 10)}`; };
/** Последние n месяцев (YYYY-MM), включая текущий. */
function lastMonths(n: number) {
  const y = parseInt(TODAY.slice(0, 4)), m = parseInt(TODAY.slice(5, 7)) - 1;
  return Array.from({ length: n }, (_, i) => { const d = new Date(y, m - (n - 1 - i), 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; });
}

/** Имя для приветствия: в записи «Фамилия Имя» берём имя, в «Имя Фамилия» — первое слово. */
function firstName(full: string) {
  const p = full.trim().split(/\s+/);
  if (p.length > 1 && /(ов|ев|ёв|ин|ова|ева|ина|ий|ая|uly|qizi|ov|ev|ova|eva)$/i.test(p[0])) return p[1];
  return p[0] ?? "";
}

/** Иллюстрация здания школы для приветственного баннера (векторная, без внешних файлов). */
function SchoolIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 190" className={className} aria-hidden="true">
      <ellipse cx="190" cy="182" rx="170" ry="8" fill="var(--brand-100)" />
      <circle cx="40" cy="132" r="26" fill="var(--brand)" opacity=".35" /><rect x="38" y="140" width="4" height="40" rx="2" fill="#8b7a5c" />
      <circle cx="330" cy="120" r="30" fill="var(--brand)" opacity=".45" /><circle cx="312" cy="138" r="20" fill="var(--brand)" opacity=".3" /><rect x="328" y="132" width="5" height="48" rx="2" fill="#8b7a5c" />
      <rect x="78" y="70" width="230" height="110" rx="6" fill="#ffffff" stroke="#dfe4dc" />
      <rect x="78" y="62" width="230" height="14" rx="4" fill="#e9ede6" />
      <rect x="150" y="34" width="86" height="46" rx="6" fill="#ffffff" stroke="#dfe4dc" />
      <rect x="160" y="44" width="66" height="12" rx="3" fill="var(--brand)" />
      <text x="193" y="53.5" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff">SCHOOL</text>
      {[0, 1, 2].map((r) => [0, 1, 2, 3, 4, 5].map((c) => c !== 2 && c !== 3 || r === 0 ? <rect key={`${r}-${c}`} x={92 + c * 34} y={86 + r * 30} width="22" height="18" rx="3" fill="#cfe0f0" stroke="#b8cde2" /> : null))}
      <rect x="170" y="128" width="46" height="52" rx="4" fill="#d9e6d1" stroke="#bccdb1" /><line x1="193" y1="128" x2="193" y2="180" stroke="#bccdb1" />
      <rect x="150" y="176" width="86" height="6" rx="2" fill="#e9ede6" />
      <rect x="188" y="14" width="2" height="22" fill="#9aa39d" /><path d="M190 14h16l-4 5 4 5h-16z" fill="var(--brand)" />
    </svg>
  );
}

export function Dashboard() {
  const { role } = useApp();
  if (role === "teacher") return <TeacherCabinet />;
  if (role === "parent") return <ParentHome />;
  return <AdminDashboard />;
}

function AdminDashboard() {
  const { db, stats, lang, me, role } = useApp();
  const { period } = usePeriod();
  // Финансовые блоки — только тем, у кого есть доступ к оплатам; кнопки — только в доступные разделы.
  const fin = canAccess(role, "/payments");
  const can = (h: string) => canAccess(role, h);
  const { stu, gate } = useMaps();
  const [cls, setCls] = useState(db.classes[0]?.id ?? "");

  // Посещаемость: доля учеников, прошедших турникет на вход, по каждому учебному дню. Дни без событий не показываются.
  const attData = useMemo(() => {
    const n = period === "today" ? 1 : period === "week" ? 7 : period === "month" ? 22 : 66;
    const entered: Record<string, Set<string>> = {};
    db.events.forEach((e) => { if (e.type === "in") (entered[e.date] ??= new Set()).add(e.studentId); });
    return schoolDays(n).map((d) => {
      const cnt = d === TODAY ? stats.present : entered[d]?.size ?? 0;
      return { d: dayLabel(d), v: (cnt || d === TODAY) && stats.total ? Math.round((cnt / stats.total) * 1000) / 10 : null };
    }).filter((x) => x.v !== null);
  }, [period, db.events, stats.present, stats.total]);

  // Поступления: из журнала транзакций (возвраты вычитаются).
  const cash = useMemo(() => {
    const sum = (pred: (date: string) => boolean) => db.txns.filter((t) => pred(t.date)).reduce((a, t) => a + (t.kind === "refund" ? -t.amount : t.amount), 0);
    if (period === "quarter" || period === "year") {
      return lastMonths(period === "year" ? 12 : 3).map((m) => ({ d: MONTH_SHORT[parseInt(m.slice(5)) - 1], v: Math.round((sum((x) => x.startsWith(m)) / 1e6) * 10) / 10 }));
    }
    const days = period === "today" ? 1 : period === "week" ? 7 : parseInt(TODAY.slice(8, 10));
    return Array.from({ length: days }, (_, i) => { const d = new Date(TODAY + "T12:00:00"); d.setDate(d.getDate() - (days - 1 - i)); const key = isoLocal(d); return { d: `${key.slice(8, 10)}.${key.slice(5, 7)}`, v: Math.round((sum((x) => x === key) / 1e6) * 10) / 10 }; });
  }, [db.txns, period]);

  // Контингент на конец каждого месяца — по датам зачисления активных учеников.
  const growth = useMemo(() => lastMonths(12).map((m) => {
    const end = `${m}-31`;
    return { d: MONTH_SHORT[parseInt(m.slice(5)) - 1], v: db.students.filter((s) => s.status === "active" && s.enrolled <= end).length };
  }), [db.students]);
  const growthDelta = growth.length ? growth[growth.length - 1].v - growth[0].v : 0;

  const byClass = useMemo(() => db.classes.map((c) => {
    const st = db.students.filter((s) => s.classId === c.id);
    const p = st.filter((s) => s.today.state !== "absent").length;
    return { c: c.id, v: st.length ? Math.round((p / st.length) * 100) : 0, p, t: st.length };
  }), [db.classes, db.students]);

  const dow = todayDow();
  const sched = db.schedule.filter((s) => s.classId === cls && s.day === dow).sort((a, b) => a.slot - b.slot);
  const kStat = { prepared: Object.values(db.kitchen.prepared).reduce((a, b) => a + b, 0), served: Object.values(db.kitchen.served).reduce((a, b) => a + b, 0) };
  const debtors = db.students.filter((s) => s.payStatus === "overdue").sort((a, b) => remaining(b) - remaining(a)).slice(0, 6);
  const t = (s: string) => tr(lang, s);
  const periodLabel = PERIODS.find((p) => p.value === period)!.label.toLowerCase();

  return (
    <>
      <div className="mb-5 grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card className="anim-up relative overflow-hidden bg-gradient-to-r from-brand-50 via-white to-white p-6 sm:p-7">
          <div className="relative z-10 max-w-[60%] max-sm:max-w-full">
            <p className="text-sm font-medium text-ink2">{longDate(TODAY)}</p>
            <h1 className="mt-1.5 text-[26px] font-bold leading-tight text-ink sm:text-[28px]">{lang === "uz" ? "Xush kelibsiz" : "Добро пожаловать"}, {firstName(me?.name ?? "")}!</h1>
            <p className="mt-1.5 text-sm text-ink2">{db.settings.school} · обзор работы школы, период: {periodLabel}</p>
            <div className="mt-4 flex flex-wrap gap-2">{can("/turnstiles") && <Link href="/turnstiles"><Button variant="primary" icon={ScanLine}>Турникеты</Button></Link>}{can("/kitchen") && <Link href="/kitchen"><Button icon={UtensilsCrossed}>Кухня</Button></Link>}{!can("/turnstiles") && can("/schedule") && <Link href="/schedule"><Button variant="primary" icon={BookPlus}>Расписание</Button></Link>}</div>
          </div>
          <SchoolIllustration className="pointer-events-none absolute -bottom-2 right-0 hidden h-[170px] w-auto sm:block" />
        </Card>
        <Card className="anim-up p-5" style={{ animationDelay: "60ms" }}>
          <p className="text-[15px] font-bold">Быстрые действия</p>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {[["/students", UserPlus, "Новый ученик"], ["/admissions", Users, "Новая заявка"], ["/lessons", BookPlus, "Создать урок"]].filter(([h]) => can(String(h))).map(([href, I, t]) => { const Ic = I as typeof Users; return (
              <Link key={String(href)} href={String(href)} className="flex flex-col items-center gap-2 rounded-2xl border border-line px-2 py-3.5 text-center text-xs font-semibold text-ink2 transition hover:border-brand-100 hover:bg-brand-50 hover:text-brand">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-50 text-brand"><Ic size={18} /></span>{String(t)}</Link>); })}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 min-[1700px]:grid-cols-6">
        <StatCard label={t("Всего учеников")} value={num(stats.total)} sub={`${db.classes.length} классов`} icon={GraduationCap} tone="brand" />
        <StatCard label={t("Сегодня пришли")} value={num(stats.present)} sub={`${stats.total ? Math.round((stats.present / stats.total) * 100) : 0}% · сейчас в школе ${stats.inSchool}`} icon={UserCheck} tone="ok" delay={40} />
        <StatCard label={t("Отсутствуют")} value={num(stats.absent)} sub={`${stats.excusedAbs} по уважительной причине`} icon={UserX} tone="warn" delay={80} />
        <StatCard label={t("Учителей")} value={num(stats.teachers)} sub={`${db.classes.length} классов`} icon={Users} tone="sky" delay={120} />
        {fin && <StatCard label={t("Оплата за текущий месяц")} value={<span className="text-[22px]">{uzs(stats.monthPaid)}</span>} sub={`Собираемость ${stats.rate}%`} icon={Wallet} tone="ok" delay={160} />}
        {fin && <StatCard label={t("Задолженность")} value={<span className="text-[22px]">{uzs(stats.debt)}</span>} sub={`${stats.debtors} учеников с просрочкой`} icon={AlertCircle} tone="bad" delay={200} />}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card className="anim-up" style={{ animationDelay: "120ms" }}>
          <CardHeader title={t("Посещаемость за последние 7 дней")} sub="Физическое присутствие по турникетам, % от списочного состава" action={<Badge tone="ok" dot>Сегодня {stats.total ? Math.round((stats.present / stats.total) * 1000) / 10 : 0}%</Badge>} />
          <div className="h-60 px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%"><AreaChart data={attData} margin={{ left: -14, right: 12, top: 8 }}>
              <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={CHART.brand} stopOpacity={0.25} /><stop offset="100%" stopColor={CHART.brand} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="d" tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} />
              <YAxis domain={[80, 100]} tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} unit="%" />
              <RTooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}%`, "Присутствие"]} /><Area type="monotone" dataKey="v" stroke={CHART.brand} strokeWidth={2.2} fill="url(#ga)" dot={{ r: 3, fill: "#fff", stroke: CHART.brand, strokeWidth: 2 }} />
            </AreaChart></ResponsiveContainer>
          </div>
        </Card>
        {fin && <Card className="anim-up" style={{ animationDelay: "160ms" }}>
          <CardHeader title={t("Поступления денежных средств")} sub={period === "quarter" || period === "year" ? "Млн UZS по месяцам" : `Млн UZS по дням, ${monthLabel()}`} action={<Badge tone="brand">{uzs(stats.monthPaid, true)}</Badge>} />
          <div className="h-60 px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%"><BarChart data={cash} margin={{ left: -14, right: 12, top: 8 }}>
              <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="d" tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} />
              <RTooltip contentStyle={tooltipStyle} cursor={{ fill: "#f1f5f9" }} formatter={(v) => [`${v} млн UZS`, "Поступило"]} /><Bar dataKey="v" fill={CHART.ok} radius={[5, 5, 0, 0]} maxBarSize={28} />
            </BarChart></ResponsiveContainer>
          </div>
        </Card>}
        <Card className="anim-up" style={{ animationDelay: "200ms" }}>
          <CardHeader title={t("Динамика количества учеников")} sub="Контингент за последние 12 месяцев" action={<Badge tone={growthDelta >= 0 ? "ok" : "bad"}>{growthDelta >= 0 ? "+" : ""}{growthDelta} за год</Badge>} />
          <div className="h-56 px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%"><LineChart data={growth} margin={{ left: -14, right: 12, top: 8 }}>
              <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="d" tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} />
              <YAxis domain={["dataMin - 10", "dataMax + 10"]} tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} />
              <RTooltip contentStyle={tooltipStyle} formatter={(v) => [v, "Учеников"]} /><Line type="monotone" dataKey="v" stroke={CHART.violet} strokeWidth={2.4} dot={{ r: 3, fill: "#fff", stroke: CHART.violet, strokeWidth: 2 }} />
            </LineChart></ResponsiveContainer>
          </div>
        </Card>
        <Card className="anim-up" style={{ animationDelay: "240ms" }}>
          <CardHeader title={t("Посещаемость по классам")} sub="Сегодня, % присутствующих (по турникету)" />
          <div className="h-56 px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%"><BarChart data={byClass} margin={{ left: -14, right: 12, top: 8 }}>
              <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="c" tick={{ fontSize: 10.5, fill: CHART.axis }} axisLine={false} tickLine={false} interval={0} />
              <YAxis domain={[60, 100]} tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} unit="%" />
              <RTooltip contentStyle={tooltipStyle} cursor={{ fill: "#f1f5f9" }} formatter={(v, _n, p) => [`${v}% (${p.payload.p}/${p.payload.t})`, "Присутствуют"]} />
              <Bar dataKey="v" radius={[4, 4, 0, 0]} maxBarSize={22}>{byClass.map((b) => <Cell key={b.c} fill={b.v >= 92 ? CHART.ok : b.v >= 85 ? CHART.brand : CHART.warn} />)}</Bar>
            </BarChart></ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title={t("Последние проходы через турникет")} action={<Link href="/access-log" className="flex items-center gap-1 text-xs font-medium text-brand">Все <ArrowRight size={12} /></Link>} />
          <ul className="px-2 pb-2">
            {db.events.filter((e) => stu.has(e.studentId)).slice(0, 7).map((e) => { const s = stu.get(e.studentId)!; return (
              <li key={e.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-50">
                <Avatar name={s.last + " " + s.first} size={32} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{s.last} {s.first}</p><p className="text-xs text-ink3">{s.classId} · {gate.get(e.gate)?.name}</p></div>
                <div className="text-right"><Badge tone={e.type === "in" ? "ok" : "sky"}>{e.type === "in" ? <LogIn size={11} /> : <LogOut size={11} />}{e.type === "in" ? "Вход" : "Выход"}</Badge><p className="tnum mt-0.5 text-xs text-ink3">{e.time.slice(0, 5)}</p></div>
              </li>); })}
          </ul>
        </Card>
        {fin && <Card>
          <CardHeader title={t("Последние платежи")} action={<Link href="/transactions" className="flex items-center gap-1 text-xs font-medium text-brand">Все <ArrowRight size={12} /></Link>} />
          <ul className="px-2 pb-2">
            {db.txns.filter((x) => stu.has(x.studentId)).slice(0, 7).map((x) => { const s = stu.get(x.studentId)!; return (
              <li key={x.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-50">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-ok-50 text-ok"><Banknote size={15} /></span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{s.last} {s.first}</p><p className="text-xs text-ink3">{x.method} · {fmtDate(x.date)}</p></div>
                <p className="tnum text-sm font-semibold text-ok">+{num(x.amount)}</p>
              </li>); })}
          </ul>
        </Card>}
        <Card>
          <CardHeader title={t("Последние уведомления родителям")} action={<Link href="/telegram" className="flex items-center gap-1 text-xs font-medium text-brand">Все <ArrowRight size={12} /></Link>} />
          <ul className="px-2 pb-2">
            {db.notifications.filter((n) => stu.has(n.studentId)).slice(0, 7).map((n) => { const s = stu.get(n.studentId)!; return (
              <li key={n.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-50">
                <span className={`grid h-8 w-8 place-items-center rounded-full ${n.channel === "sms" ? "bg-warn-50 text-warn" : "bg-sky-50 text-sky"}`}><Send size={14} /></span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{n.kind} · {s.last}</p><p className="text-xs text-ink3">{n.channel === "sms" ? "SMS" : "Telegram"} · {n.time}</p></div>
                <Badge tone={notifTone(n.status)}>{NOTIF_LABEL[n.status]}</Badge>
              </li>); })}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {fin && <Card>
          <CardHeader title={t("Ученики с задолженностью")} action={<Link href="/debts" className="flex items-center gap-1 text-xs font-medium text-brand">Все <ArrowRight size={12} /></Link>} />
          <ul className="px-2 pb-2">
            {debtors.map((s) => (
              <li key={s.id}><Link href={`/students/${s.id}`} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-50">
                <Avatar name={s.last + " " + s.first} size={32} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{s.last} {s.first}</p><p className="text-xs text-ink3">{s.classId} · срок {s.dueDay}.11</p></div>
                <p className="tnum text-sm font-semibold text-bad">{num(remaining(s))}</p>
              </Link></li>))}
          </ul>
        </Card>}
        <Card>
          <CardHeader title={t("Сегодняшнее расписание")} sub={`${DOW[new Date(TODAY + "T12:00:00").getDay()]} · класс ${cls}`} action={<div className="w-24"><Select value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Класс">{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></div>} />
          <ul className="px-2 pb-2">
            {sched.map((x) => { const sub = db.subjects.find((s) => s.id === x.subjectId); const tch = db.teachers.find((t) => t.id === x.teacherId); return (
              <li key={x.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-50">
                <span className="tnum w-11 text-xs font-medium text-ink3">{SLOT_TIMES[x.slot]}</span>
                <span className="h-8 w-1 rounded-full" style={{ background: sub?.color ?? "#94a3b8" }} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{sub?.name ?? "—"}</p><p className="truncate text-xs text-ink3">{tch?.name ?? "—"} · каб. {x.room}</p></div>
              </li>); })}
          </ul>
        </Card>
        <Card>
          <CardHeader title={t("Статистика кухни")} sub="Порции на сегодня" action={<Link href="/kitchen" className="flex items-center gap-1 text-xs font-medium text-brand">Открыть <ArrowRight size={12} /></Link>} />
          <div className="space-y-4 px-5 pb-5">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-brand-50 py-3"><p className="tnum text-xl font-semibold text-brand">{stats.entitled}</p><p className="text-[11px] text-ink2">положено порций</p></div>
              <div className="rounded-lg bg-slate-50 py-3"><p className="tnum text-xl font-semibold">{kStat.prepared}</p><p className="text-[11px] text-ink2">подготовлено</p></div>
              <div className="rounded-lg bg-ok-50 py-3"><p className="tnum text-xl font-semibold text-ok">{kStat.served}</p><p className="text-[11px] text-ink2">выдано</p></div>
            </div>
            <div><div className="mb-1.5 flex justify-between text-xs text-ink2"><span>Вошли в школу: {stats.present} из {stats.total}</span><span>{stats.entitled} с оплаченным питанием</span></div><Progress value={stats.present ? (stats.entitled / stats.present) * 100 : 0} /></div>
            <div className="flex items-center justify-between text-xs text-ink2"><span>Отменено (отсутствуют): <b className="text-ink">{stats.cancelled}</b></span><span>Доп. порции: <b className="text-ink">{db.kitchen.extra}</b></span></div>
            {!db.kitchen.planGeneratedAt && <p className="rounded-lg bg-warn-50 px-3 py-2 text-xs text-warn">План кухни ещё не сформирован</p>}
          </div>
        </Card>
      </div>
    </>
  );
}

/* ---------------- Teacher home ---------------- */
/* ---------------- Parent home ---------------- */
function ParentHome() {
  const { db, stats, me } = useApp();
  const s = db.students.find((x) => x.id === myChildId())!;
  if (!s) return <EmptyState title="К учётной записи не привязан ребёнок" text="Обратитесь в администрацию школы, чтобы привязать ученика к вашему аккаунту." />;
  const sched = db.schedule.filter((x) => x.classId === s.classId && x.day === todayDow()).sort((a, b) => a.slot - b.slot);
  const my = db.notifications.filter((n) => n.studentId === s.id).slice(0, 5);
  const state = s.today.state === "in" ? ["ok", "В школе"] : s.today.state === "out" ? ["sky", "Покинул школу"] : ["warn", "Ещё не пришёл"];
  return (
    <>
      <PageHeader title="Мой ребёнок" sub={`Здравствуйте, ${me?.name ?? ""} · ${longDate(TODAY)}`} actions={<Link href={`/students/${s.id}`}><Button variant="primary">Открыть профиль</Button></Link>} />
      <Card className="mb-4 flex flex-wrap items-center gap-5 p-5">
        <Avatar name={s.last + " " + s.first} size={64} />
        <div className="min-w-48 flex-1"><p className="text-lg font-semibold">{s.fullName}</p><p className="text-sm text-ink2">{s.classId} класс · ID {s.id}</p><div className="mt-2 flex gap-2"><Badge tone={state[0] as "ok"} dot>{state[1]}</Badge><PayBadge status={s.payStatus} /></div></div>
        <div className="grid grid-cols-3 gap-6 text-center">
          <div><p className="tnum text-xl font-semibold">{s.today.inAt ?? "—"}</p><p className="text-xs text-ink3">вход</p></div>
          <div><p className="tnum text-xl font-semibold">{s.today.outAt ?? "—"}</p><p className="text-xs text-ink3">выход</p></div>
          <div><p className="tnum text-xl font-semibold">{s.lessonPct}%</p><p className="text-xs text-ink3">посещаемость уроков</p></div>
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Расписание на сегодня" /><ul className="px-2 pb-3">{sched.map((x) => { const sub = db.subjects.find((q) => q.id === x.subjectId); return (
          <li key={x.id} className="flex items-center gap-3 rounded-lg px-3 py-2"><span className="tnum w-11 text-xs text-ink3">{SLOT_TIMES[x.slot]}</span><span className="h-7 w-1 rounded-full" style={{ background: sub?.color ?? "#94a3b8" }} /><span className="text-sm font-medium">{sub?.name ?? "—"}</span><span className="ml-auto text-xs text-ink3">каб. {x.room}</span></li>); })}</ul></Card>
        <Card><CardHeader title="Уведомления от школы" action={<Link href="/telegram" className="text-xs font-medium text-brand">Telegram-бот</Link>} />
          <ul className="space-y-2 px-4 pb-4">{my.map((n) => <li key={n.id} className="rounded-lg bg-slate-50 p-3 text-sm"><p className="whitespace-pre-line text-ink">{n.text}</p><p className="mt-1 text-xs text-ink3">{n.time} · {n.kind}</p></li>)}</ul></Card>
      </div>
      <p className="mt-3 text-xs text-ink3">В школе сейчас {stats.inSchool} учеников. Вы видите только данные своего ребёнка.</p>
    </>
  );
}
