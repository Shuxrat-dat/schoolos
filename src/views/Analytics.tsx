"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import Link from "next/link";
import { Check, Palette } from "lucide-react";
import { THEMES, setTheme, useTheme } from "@/components/Shell";
import { Building2, Database, Download, FileSpreadsheet, FileText, KeyRound, RotateCcw, Save, ServerCog } from "lucide-react";
import { useApp, remaining } from "@/lib/store";
import { Badge, Button, Card, CardHeader, CHART, ConfirmDialog, Field, Input, PageHeader, Select, StatCard, Tabs, Toggle, tooltipStyle } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import type { ColumnDef } from "@tanstack/react-table";
import { exportRows, fmtDate, num, TODAY, addDays, MONTHS_NOM } from "@/lib/utils";
import { usePeriod, PERIODS, type Period } from "@/components/Shell";
import { gradeOf } from "./Students";
import { GraduationCap, Users, Wallet, UtensilsCrossed } from "lucide-react";

type R = Record<string, string | number>;
const PIE = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];
const REPORTS = [
  { id: "att-days", label: "Посещаемость по дням" }, { id: "att-classes", label: "Посещаемость по классам" }, { id: "att-students", label: "Посещаемость по ученикам" }, { id: "finance", label: "Финансовые отчёты" },
  { id: "debts", label: "Задолженности" }, { id: "kitchen", label: "Статистика кухни" }, { id: "gates", label: "Проходы через турникеты" }, { id: "teachers", label: "Работа учителей" },
];
const days = (p: Period) => (p === "today" ? 1 : p === "week" ? 7 : p === "month" ? 20 : p === "quarter" ? 40 : 60);
function schoolDates(n: number) { const o: string[] = []; let d = TODAY; while (o.length < n) { const w = new Date(d + "T12:00:00").getDay(); if (w >= 1 && w <= 5) o.unshift(d); d = addDays(d, -1); } return o; }

export function ReportsPage() {
  const { db, stats } = useApp();
  const { period: gp } = usePeriod();
  const [type, setType] = useState("att-days");
  const [period, setPeriod] = useState<Period>(gp);
  const { rows, chart } = useMemo<{ rows: R[]; chart?: { data: R[]; x: string; keys: { k: string; name: string; color: string }[]; type: "bar" | "line" } }>(() => {
    if (type === "att-days") {
      const ds = schoolDates(days(period));
      const entered: Record<string, Set<string>> = {}; db.events.forEach((e) => { if (e.type === "in") (entered[e.date] ??= new Set()).add(e.studentId); });
      const rows = ds.filter((d) => d === TODAY || entered[d]).map((d) => { const p = d === TODAY ? stats.present : entered[d].size; return { Дата: fmtDate(d), Присутствовало: p, Отсутствовало: stats.total - p, "Посещаемость, %": Math.round((p / stats.total) * 1000) / 10 }; });
      return { rows, chart: { data: rows, x: "Дата", keys: [{ k: "Посещаемость, %", name: "Посещаемость, %", color: CHART.brand }], type: "line" } };
    }
    if (type === "att-classes") {
      const rows = db.classes.map((c) => { const st = db.students.filter((s) => s.classId === c.id); const p = st.filter((s) => s.today.state !== "absent").length; return { Класс: c.id, Учеников: st.length, "В школе сегодня": p, "Присутствие, %": Math.round((p / st.length) * 100), "Посещаемость уроков, %": Math.round(st.reduce((a, s) => a + s.lessonPct, 0) / st.length) }; });
      return { rows, chart: { data: rows, x: "Класс", keys: [{ k: "Присутствие, %", name: "Присутствие в школе", color: CHART.brand }, { k: "Посещаемость уроков, %", name: "Посещаемость уроков", color: CHART.ok }], type: "bar" } };
    }
    if (type === "att-students") return { rows: [...db.students].sort((a, b) => a.lessonPct - b.lessonPct).slice(0, 40).map((s) => ({ Ученик: s.fullName, Класс: s.classId, "Посещаемость уроков, %": s.lessonPct, "Сегодня (турникет)": s.today.state === "absent" ? "нет" : "в школе" })) };
    if (type === "finance") {
      const y = parseInt(TODAY.slice(0, 4)), m0 = parseInt(TODAY.slice(5, 7)) - 1;
      const months = [2, 1, 0].map((k) => { const d = new Date(y, m0 - k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; });
      const billedMonthly = db.students.filter((st) => st.billing === "monthly" && st.status === "active").reduce((a, st) => a + st.tuition, 0);
      const rows: R[] = months.map((mm) => { const got = db.txns.filter((t) => t.date.startsWith(mm)).reduce((a, t) => a + (t.kind === "refund" ? -t.amount : t.amount), 0); return { Месяц: MONTHS_NOM[parseInt(mm.slice(5)) - 1] + (mm === TODAY.slice(0, 7) ? ` (на ${fmtDate(TODAY)})` : ""), Начислено: billedMonthly, Получено: got }; }).map((r) => ({ ...r, "Собираемость, %": Math.round((Number(r.Получено) / Math.max(1, Number(r.Начислено))) * 100) }));
      return { rows, chart: { data: rows.map((r) => ({ ...r, Получено: Number(r.Получено) / 1e6, Начислено: Number(r.Начислено) / 1e6 })), x: "Месяц", keys: [{ k: "Начислено", name: "Начислено, млн", color: "#cbd5e1" }, { k: "Получено", name: "Получено, млн", color: CHART.ok }], type: "bar" } };
    }
    if (type === "debts") return { rows: db.students.filter((s) => s.payStatus === "overdue").map((s) => ({ Ученик: s.fullName, Класс: s.classId, "Долг, UZS": remaining(s), "Срок оплаты": fmtDate(s.nextPay), Родитель: s.guardians[0].name })) };
    if (type === "kitchen") {
      const rows = [...db.kitchen.history.slice(-days(period)), { date: TODAY, expected: stats.total - stats.excusedAbs, portions: stats.entitled, served: Object.values(db.kitchen.served).reduce((a, b) => a + b, 0), extra: db.kitchen.extra }].map((h) => ({ Дата: fmtDate(h.date), Ожидалось: h.expected, Порций: h.portions, Выдано: h.served, Дополнительно: h.extra }));
      return { rows, chart: { data: rows, x: "Дата", keys: [{ k: "Порций", name: "Порций", color: CHART.brand }, { k: "Выдано", name: "Выдано", color: CHART.ok }], type: "bar" } };
    }
    if (type === "gates") {
      const rows = Array.from({ length: 9 }, (_, i) => { const h = 7 + i; const ev = db.events.filter((e) => parseInt(e.time) === h); return { Час: `${String(h).padStart(2, "0")}:00`, Входов: ev.filter((e) => e.type === "in").length, Выходов: ev.filter((e) => e.type === "out").length }; });
      return { rows, chart: { data: rows, x: "Час", keys: [{ k: "Входов", name: "Входов", color: CHART.brand }, { k: "Выходов", name: "Выходов", color: CHART.sky }], type: "bar" } };
    }
    const rows = db.teachers.map((t) => { const my = db.schedule.filter((x) => x.teacherId === t.id); const cls = [...new Set(my.map((x) => x.classId))]; return { Учитель: t.name, "Уроков/нед": my.length, Классов: cls.length, "Ср. посещаемость уроков, %": my.length ? Math.round(db.students.filter((s) => cls.includes(s.classId)).reduce((a, s) => a + s.lessonPct, 0) / Math.max(1, db.students.filter((s) => cls.includes(s.classId)).length)) : 0, Статус: t.status === "active" ? "работает" : t.status === "vacation" ? "отпуск" : "больничный" }; });
    return { rows, chart: { data: rows.slice(0, 14), x: "Учитель", keys: [{ k: "Уроков/нед", name: "Уроков/нед", color: CHART.violet }], type: "bar" } };
  }, [type, period, db, stats]);

  const cols = useMemo<ColumnDef<R>[]>(() => Object.keys(rows[0] ?? {}).map((k) => ({ id: k, header: k, accessorFn: (r: R) => r[k], cell: ({ getValue }) => { const v = getValue(); return <span className={typeof v === "number" ? "tnum" : ""}>{typeof v === "number" && v > 9999 ? num(v) : String(v)}</span>; } })), [rows]);
  const title = REPORTS.find((r) => r.id === type)!.label;
  return (
    <>
      <PageHeader title="Отчёты" sub="Выберите отчёт и период, затем выгрузите в CSV или Excel" actions={<><Button icon={FileText} onClick={() => exportRows(rows, `otchet-${type}`, "csv")}>CSV</Button><Button variant="primary" icon={FileSpreadsheet} onClick={() => exportRows(rows, `otchet-${type}`, "xls")}>Excel</Button></>} />
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <Card className="h-fit p-2"><ul>{REPORTS.map((r) => <li key={r.id}><button onClick={() => setType(r.id)} className={`w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${type === r.id ? "bg-brand-50 text-brand" : "text-ink2 hover:bg-slate-50"}`}>{r.label}</button></li>)}</ul></Card>
        <div className="min-w-0 space-y-4">
          <Card className="flex flex-wrap items-center gap-3 p-3.5"><p className="text-sm font-semibold">{title}</p><div className="ml-auto flex items-center gap-2"><span className="text-xs text-ink3">Период</span><div className="w-40"><Select value={period} onChange={(e) => setPeriod(e.target.value as Period)} aria-label="Период">{PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select></div></div></Card>
          {chart && <Card><div className="h-64 px-2 py-3"><ResponsiveContainer width="100%" height="100%">{chart.type === "line" ? (
            <LineChart data={chart.data} margin={{ left: -10, right: 16, top: 8 }}><CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey={chart.x} tick={{ fontSize: 10.5, fill: CHART.axis }} axisLine={false} tickLine={false} /><YAxis domain={[80, 100]} tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><RTooltip contentStyle={tooltipStyle} />{chart.keys.map((k) => <Line key={k.k} dataKey={k.k} name={k.name} stroke={k.color} strokeWidth={2.2} dot={{ r: 2.5 }} />)}</LineChart>
          ) : (<BarChart data={chart.data} margin={{ left: -10, right: 16, top: 8 }}><CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey={chart.x} tick={{ fontSize: 10.5, fill: CHART.axis }} axisLine={false} tickLine={false} interval={0} /><YAxis tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><RTooltip contentStyle={tooltipStyle} cursor={{ fill: "#f1f5f9" }} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />{chart.keys.map((k) => <Bar key={k.k} dataKey={k.k} name={k.name} fill={k.color} radius={[4, 4, 0, 0]} maxBarSize={30} />)}</BarChart>)}</ResponsiveContainer></div></Card>}
          <DataTable data={rows} columns={cols} pageSize={10} searchText={(r) => Object.values(r).join(" ")} exportName={`otchet-${type}`} exportRow={(r) => r} />
        </div>
      </div>
    </>
  );
}

function Donut({ title, data, colors }: { title: string; data: { name: string; value: number }[]; colors?: string[] }) {
  return (
      <Card><CardHeader title={title} /><div className="flex items-center gap-2 px-4 pb-4"><div className="h-40 w-40 shrink-0"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="value" innerRadius={42} outerRadius={70} paddingAngle={2}>{data.map((_, i) => <Cell key={i} fill={(colors ?? PIE)[i % 6]} />)}</Pie><RTooltip contentStyle={tooltipStyle} /></PieChart></ResponsiveContainer></div>
        <ul className="flex-1 space-y-2 text-sm">{data.map((d, i) => <li key={d.name} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: (colors ?? PIE)[i % 6] }} /><span className="text-ink2">{d.name}</span><b className="tnum ml-auto">{d.value}</b></li>)}</ul></div></Card>
  );
}

export function StatisticsPage() {
  const { db, stats } = useApp();
  const grades = useMemo(() => { const c = { 5: 0, 4: 0, 3: 0, 2: 0 } as Record<number, number>; db.students.forEach((s) => { for (let i = 0; i < 4; i++) { const g = gradeOf(db, s.classId, "math", s.id, i); if (g) c[g]++; } }); return [5, 4, 3, 2].map((g) => ({ name: `«${g}»`, value: c[g] })); }, [db]);
  const byGrade = useMemo(() => Array.from({ length: 11 }, (_, i) => ({ g: `${i + 1} кл`, v: db.students.filter((s) => parseInt(s.classId) === i + 1).length })), [db.students]);
  const gender = [{ name: "Мальчики", value: db.students.filter((s) => s.gender === "M").length }, { name: "Девочки", value: db.students.filter((s) => s.gender === "F").length }];
  const tier = [{ name: "Стандарт", value: db.students.filter((s) => s.agreement === "standard").length }, { name: "Со скидкой", value: db.students.filter((s) => s.agreement === "discount").length }, { name: "Индивидуально", value: db.students.filter((s) => s.agreement === "custom").length }];
  const pay = (["paid", "partial", "overdue", "pending"] as const).map((k) => ({ name: { paid: "Оплачено", partial: "Частично", overdue: "Просрочено", pending: "Ожидается" }[k], value: db.students.filter((s) => s.payStatus === k).length }));
  const meal = [{ name: "Полное питание", value: db.students.filter((s) => s.mealPlan === "full").length }, { name: "Только обед", value: db.students.filter((s) => s.mealPlan === "lunch").length }, { name: "Без питания", value: db.students.filter((s) => s.mealPlan === "none").length }];
  return (
    <>
      <PageHeader title="Статистика" sub="Обзор контингента, успеваемости, финансов и питания" />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Учеников" value={stats.total} sub={`${Math.round((gender[0].value / stats.total) * 100)}% мальчиков`} icon={GraduationCap} /><StatCard label="Средняя посещаемость уроков" value={`${Math.round(db.students.reduce((a, s) => a + s.lessonPct, 0) / stats.total)}%`} sub="по семестру" icon={Users} tone="ok" delay={40} />
        <StatCard label="Средняя стоимость" value={<span className="text-[22px]">{num(Math.round(db.students.reduce((a, s) => a + s.tuition, 0) / stats.total))}</span>} sub="UZS / мес" icon={Wallet} tone="sky" delay={80} /><StatCard label="Питание подключено" value={`${Math.round(((stats.total - meal[2].value) / stats.total) * 100)}%`} sub="учеников" icon={UtensilsCrossed} tone="warn" delay={120} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Контингент по параллелям" /><div className="h-56 px-2 pb-3"><ResponsiveContainer width="100%" height="100%"><BarChart data={byGrade} margin={{ left: -14, right: 12 }}><CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="g" tick={{ fontSize: 10.5, fill: CHART.axis }} axisLine={false} tickLine={false} interval={0} /><YAxis tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><RTooltip contentStyle={tooltipStyle} cursor={{ fill: "#f1f5f9" }} /><Bar dataKey="v" name="Учеников" fill={CHART.brand} radius={[5, 5, 0, 0]} maxBarSize={28} /></BarChart></ResponsiveContainer></div></Card>
        <Card><CardHeader title="Распределение оценок (математика)" sub="Последние 4 оценки каждого ученика" /><div className="h-56 px-2 pb-3"><ResponsiveContainer width="100%" height="100%"><BarChart data={grades} margin={{ left: -14, right: 12 }}><CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 12, fill: CHART.axis }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><RTooltip contentStyle={tooltipStyle} cursor={{ fill: "#f1f5f9" }} /><Bar dataKey="value" name="Оценок" radius={[5, 5, 0, 0]} maxBarSize={44}>{grades.map((_, i) => <Cell key={i} fill={[CHART.ok, CHART.sky, CHART.warn, CHART.bad][i]} />)}</Bar></BarChart></ResponsiveContainer></div></Card>
        <Donut title="Условия оплаты" data={tier} /><Donut title="Статус оплаты за месяц" data={pay} colors={[CHART.ok, CHART.warn, CHART.bad, "#94a3b8"]} /><Donut title="Планы питания" data={meal} /><Donut title="Пол учеников" data={gender} colors={[CHART.sky, "#ec4899"]} />
      </div>
    </>
  );
}

export function SettingsPage() {
  const { db, patch, toast, role } = useApp();
  const [tab, setTab] = useState("school");
  const [s, setS] = useState(db.settings);
  const [restore, setRestore] = useState<{ name: string; data: { db: unknown; extra?: unknown; lang?: string } } | null>(null);
  const canData = role === "superadmin" || role === "director";
  const online = db.gates.filter((g) => g.online).length;
  const integrations: [string, string, string, boolean, typeof Wallet, string][] = [
    ["Турникеты (RFID)", `${db.gates.length} устройств`, `${online} из ${db.gates.length} онлайн`, online > 0, ServerCog, "/turnstiles"],
    ["Telegram-бот", db.settings.tgBot || "Имя бота не задано", db.settings.tgToken ? "Токен задан" : "Не подключено: нужен токен от @BotFather", !!db.settings.tgToken && db.settings.tgOn, KeyRound, "/telegram"],
    ["SMS-провайдер", db.settings.smsProvider, db.settings.smsKey ? "API-ключ задан" : "Не подключено: нужен API-ключ", !!db.settings.smsKey && db.settings.smsOn, KeyRound, "/sms"],
  ];
  const backup = () => {
    // Полная копия базы с сервера (включая данные всех модулей).
    const a = document.createElement("a"); a.href = "/api/backup"; a.download = `schoolos-backup-${TODAY}.json`; document.body.appendChild(a); a.click(); a.remove();
    toast("Резервная копия скачивается", "success", `schoolos-backup-${TODAY}.json`);
  };
  const pickRestore = (f: File | undefined) => {
    if (!f) return;
    f.text().then((txt) => {
      try {
        const p = JSON.parse(txt);
        if (p?.format !== "schoolos-backup" || !Array.isArray(p.db?.students) || !Array.isArray(p.db?.users)) throw new Error("format");
        setRestore({ name: f.name, data: p });
      } catch { toast("Файл не похож на резервную копию SchoolOS", "error", f.name); }
    });
  };
  const doRestore = () => {
    if (!restore) return;
    fetch("/api/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ db: restore.data.db, extra: restore.data.extra ?? null }) })
      .then(async (r) => { const j = (await r.json()) as { error?: string }; if (!r.ok) throw new Error(j.error); location.reload(); })
      .catch((e: Error) => toast(e.message || "Не удалось восстановить базу", "error"));
  };
  return (
    <>
      <PageHeader title="Настройки" sub="Параметры школы, интеграции и резервное копирование" actions={<Button variant="primary" icon={Save} onClick={() => { patch((d) => ({ ...d, settings: { ...d.settings, ...s } })); toast("Настройки сохранены", "success"); }}>Сохранить</Button>} />
      <Card><div className="px-3"><Tabs value={tab} onChange={setTab} tabs={[{ value: "school", label: "Школа", icon: Building2 }, { value: "look", label: "Оформление", icon: Palette }, { value: "integr", label: "Интеграции", icon: ServerCog }, { value: "data", label: "Данные", icon: Database }]} /></div>
        <div className="p-5">
          {tab === "school" && <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
            <Field label="Название школы" className="sm:col-span-2"><Input value={s.school} onChange={(e) => setS({ ...s, school: e.target.value })} /></Field>
            <Field label="Стандартная стоимость обучения, UZS/мес"><Input type="number" min={0} value={s.stdTuition} onChange={(e) => setS({ ...s, stdTuition: Number(e.target.value) })} /></Field>
            <Field label="Начало занятий"><Input type="time" value={s.startTime ?? "08:30"} onChange={(e) => setS({ ...s, startTime: e.target.value })} /></Field>
            <Field label="Учебный год"><Input value={s.year ?? "2026/27"} onChange={(e) => setS({ ...s, year: e.target.value })} placeholder="2026/27" /></Field>
            <Field label="Адрес" className="sm:col-span-2"><Input value={s.address ?? ""} onChange={(e) => setS({ ...s, address: e.target.value })} placeholder="Город, район, улица, дом" /></Field>
          </div>}
          {tab === "integr" && <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">{integrations.map(([t, u, st, on, Ic, href]) => (
              <Link key={t} href={href} className="flex items-start gap-3 rounded-xl border border-line p-4 transition hover:bg-slate-50"><span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand"><Ic size={18} /></span><div className="min-w-0 flex-1"><p className="font-medium">{t}</p><p className="truncate text-xs text-ink3">{u}</p><p className="mt-1 text-xs text-ink2">{st}</p></div><Badge tone={on ? "ok" : "gray"} dot>{on ? "Активно" : "Выключено"}</Badge></Link>))}</div>
            <div className="max-w-xl rounded-xl border border-line p-4">
              <div className="flex items-center justify-between gap-3"><div><p className="font-medium">Онлайн-оплата (Click, Payme, Uzcard, Humo)</p><p className="text-xs text-ink3">Кнопка «Оплатить» в кабинете родителя появится после включения</p></div><Toggle checked={!!s.paymentsOn} label="Онлайн-оплата" onChange={(v) => setS({ ...s, paymentsOn: v })} /></div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Payme: ID кассы (merchant)" className="sm:col-span-2" hint="Из кабинета Payme Business"><Input value={s.paymentMerchant ?? ""} onChange={(e) => setS({ ...s, paymentMerchant: e.target.value })} autoComplete="off" /></Field>
                <Field label="Click: service_id"><Input value={s.clickService ?? ""} onChange={(e) => setS({ ...s, clickService: e.target.value })} autoComplete="off" /></Field>
                <Field label="Click: merchant_id"><Input value={s.clickMerchant ?? ""} onChange={(e) => setS({ ...s, clickMerchant: e.target.value })} autoComplete="off" /></Field>
              </div>
              <p className="mt-2 text-xs text-ink3">Подтверждение оплаты принимает сервер школы (callback платёжной системы), после чего платёж появляется в «Транзакциях».</p>
            </div>
          </div>}
          {tab === "look" && <ThemePicker />}
          {tab === "data" && <div className="max-w-2xl space-y-4">
            <div className="rounded-xl border border-line p-4"><p className="font-medium">Резервная копия</p><p className="mt-1 text-sm text-ink2">Полная копия базы школы в одном файле: ученики, родители, платежи, журналы, настройки и учётные записи (без открытых паролей). Храните файл в защищённом месте.</p>
              <div className="mt-3 flex flex-wrap gap-2"><Button icon={Download} onClick={backup} disabled={!canData}>Скачать копию</Button>
                <label className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-3.5 text-sm font-medium shadow-sm hover:bg-slate-50 ${canData ? "" : "pointer-events-none opacity-50"}`}><RotateCcw size={16} />Восстановить из файла<input type="file" accept="application/json,.json" className="hidden" onChange={(e) => { pickRestore(e.target.files?.[0]); e.target.value = ""; }} /></label></div>
              {!canData && <p className="mt-2 text-xs text-ink3">Доступно директору и главному администратору.</p>}</div>
            <div className="rounded-xl border border-line p-4"><p className="font-medium">Экспорт учеников</p><p className="mt-1 text-sm text-ink2">Таблица для Excel: ID, ФИО, класс, стоимость обучения.</p><Button className="mt-3" icon={Download} onClick={() => exportRows(db.students.map((x) => ({ ID: x.id, ФИО: x.fullName, Класс: x.classId, "Стоимость, UZS": x.tuition })), `ucheniki-${TODAY}`, "csv")}>Скачать CSV</Button></div>
            <div className="flex items-center justify-between rounded-xl border border-line p-4"><div><p className="font-medium">Медицинские данные скрыты от охраны и бухгалтерии</p><p className="text-xs text-ink3">Ограничения по здоровью видят только уполномоченные роли</p></div><Badge tone="ok" dot>Включено</Badge></div>
          </div>}
        </div>
      </Card>
      <ConfirmDialog open={!!restore} onClose={() => setRestore(null)} title="Восстановить из резервной копии?" confirmLabel="Восстановить"
        text={restore ? `Все текущие данные будут заменены содержимым файла «${restore.name}». Действие нельзя отменить. После восстановления потребуется войти заново.` : ""} onConfirm={doRestore} />
    </>
  );
}

/** Выбор темы оформления: карточки с образцами цветов, как в макете. */
function ThemePicker() {
  const cur = useTheme();
  return (
    <div>
      <p className="text-sm text-ink2">Тема применяется сразу и запоминается на этом устройстве.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {THEMES.map((t) => { const on = cur === t.id; return (
          <button key={t.id} onClick={() => setTheme(t.id)} aria-pressed={on} className={`relative rounded-2xl border-2 bg-white p-4 text-center transition hover:-translate-y-0.5 ${on ? "border-brand shadow-card" : "border-line"}`}>
            {on && <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-brand text-white shadow"><Check size={14} strokeWidth={3} /></span>}
            <div className="flex justify-center gap-1.5">{t.swatch.map((c) => <span key={c} className="h-9 w-9 rounded-lg" style={{ background: c }} />)}</div>
            <p className="mt-3 text-sm font-bold text-ink">{t.name}</p>{t.hint && <p className="text-xs text-ink3">({t.hint})</p>}
          </button>); })}
      </div>
    </div>
  );
}
