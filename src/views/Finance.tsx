"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { AlertCircle, BellRing, CalendarClock, Eye, Percent, Plus, Receipt, Wallet, Wallet2 } from "lucide-react";
import { useApp, remaining } from "@/lib/store";
import type { Discount, Student, Txn } from "@/lib/types";
import { Avatar, Badge, Button, Card, CardHeader, CHART, Input, PageHeader, PayBadge, Select, StatCard, Toggle, tooltipStyle } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { CrudPage, type FieldDef } from "@/components/CrudPage";
import { fmtDate, num, uzs, TODAY, nowHM, monthLabel } from "@/lib/utils";
import { PaymentModal, ReceiptModal, shortName, primaryGuardian, useMaps } from "./Students";

const BILL = { monthly: "Месяц", quarterly: "Квартал", yearly: "Год" } as const;
const PIE = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];

export function PaymentsPage() {
  const { db, stats, role } = useApp();
  const router = useRouter();
  const [fc, setFc] = useState("all"), [fs, setFs] = useState("all"), [fb, setFb] = useState("all");
  const [pay, setPay] = useState<string | null | undefined>(undefined);
  const data = useMemo(() => db.students.filter((s) => (fc === "all" || s.classId === fc) && (fb === "all" || (fb === "inst" ? s.installment : s.billing === fb)) && (fs === "all" || s.payStatus === fs)), [db.students, fc, fs, fb]);
  const byMethod = useMemo(() => { const m: Record<string, number> = {}; db.txns.filter((t) => t.date.startsWith(TODAY.slice(0, 7))).forEach((t) => (m[t.method] = (m[t.method] ?? 0) + t.amount)); return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value); }, [db.txns]);
  // Доход по месяцам учебного года (с 1 сентября) — из журнала транзакций, возвраты вычитаются.
  const { months, total, yearStart } = useMemo(() => {
    const y = parseInt(TODAY.slice(0, 4)), m = parseInt(TODAY.slice(5, 7));
    const startY = m >= 9 ? y : y - 1;
    const keys: string[] = [];
    for (let d = new Date(startY, 8, 1); d <= new Date(y, m - 1, 1); d.setMonth(d.getMonth() + 1)) keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    const net = (pred: (date: string) => boolean) => db.txns.filter((t) => pred(t.date)).reduce((a, t) => a + (t.kind === "refund" ? -t.amount : t.amount), 0);
    const SHORT = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];
    return { months: keys.map((k) => ({ m: SHORT[parseInt(k.slice(5)) - 1], v: Math.round((net((d) => d.startsWith(k)) / 1e6) * 10) / 10 })), total: net((d) => d >= `${startY}-09-01` && d <= TODAY), yearStart: `${startY}-09-01` };
  }, [db.txns]);
  const cols = useMemo<ColumnDef<Student>[]>(() => [
    { id: "n", header: "Ученик", accessorFn: (s) => s.fullName, cell: ({ row: { original: s } }) => <div className="flex items-center gap-3"><Avatar name={shortName(s)} size={30} /><div><p className="font-medium">{shortName(s)}</p><p className="text-xs text-ink3">{BILL[s.billing]}{s.installment ? " · рассрочка" : ""}</p></div></div> },
    { accessorKey: "classId", header: "Класс", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { accessorKey: "tuition", header: "Сумма обучения", cell: ({ row: { original: s } }) => <div><p className="tnum font-medium">{num(s.tuition)}</p><p className="max-w-40 truncate text-[11px] text-ink3">{s.agreement === "standard" ? "Стандарт" : s.discountNote}</p></div> },
    { accessorKey: "discount", header: "Скидка", cell: ({ getValue }) => Number(getValue()) ? <Badge tone="brand">−{String(getValue())}%</Badge> : <span className="text-ink3">—</span> },
    { accessorKey: "paid", header: "Оплачено", cell: ({ getValue }) => <span className="tnum">{num(Number(getValue()))}</span> },
    { id: "rest", header: "Остаток", accessorFn: (s) => remaining(s), cell: ({ getValue }) => <span className={`tnum font-medium ${Number(getValue()) ? "text-bad" : "text-ink3"}`}>{num(Number(getValue()))}</span> },
    { accessorKey: "lastPay", header: "Дата оплаты", cell: ({ getValue }) => <span className="tnum">{fmtDate(String(getValue()))}</span> },
    { accessorKey: "nextPay", header: "Следующий платёж", cell: ({ getValue }) => <span className="tnum">{fmtDate(String(getValue()))}</span> },
    { accessorKey: "payStatus", header: "Статус", cell: ({ row: { original: s } }) => <PayBadge status={s.payStatus} /> },
    { id: "a", header: "", enableSorting: false, cell: ({ row: { original: s } }) => <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>{role !== "parent" && <Button size="sm" icon={Wallet2} onClick={() => setPay(s.id)}>Оплата</Button>}</div> },
  ], [role]);
  return (
    <>
      <PageHeader title="Оплата обучения" sub="Индивидуальная стоимость для каждого ученика — не привязана к стоимости класса" actions={<Button variant="primary" icon={Plus} onClick={() => setPay(null)}>Создать платёж</Button>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 min-[1600px]:grid-cols-5">
        <StatCard label="Общий доход" value={<span className="text-[22px]">{uzs(total, true)}</span>} sub={`с ${fmtDate(yearStart)}`} icon={Wallet} tone="brand" />
        <StatCard label="Получено за месяц" value={<span className="text-[22px]">{uzs(stats.monthPaid, true)}</span>} sub={monthLabel()} icon={Receipt} tone="ok" delay={40} />
        <StatCard label="Ожидаемые платежи" value={<span className="text-[22px]">{uzs(stats.expected, true)}</span>} sub="до конца месяца" icon={CalendarClock} tone="sky" delay={80} />
        <StatCard label="Просроченные" value={<span className="text-[22px]">{uzs(stats.debt, true)}</span>} sub={`${stats.debtors} учеников`} icon={AlertCircle} tone="bad" delay={120} />
        <StatCard label="Собираемость" value={`${stats.rate}%`} sub="от начисленного за месяц" icon={Percent} tone={stats.rate > 75 ? "ok" : "warn"} delay={160} />
      </div>
      <div className="my-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2"><CardHeader title="Поступления по месяцам" sub={`Млн UZS с ${fmtDate(yearStart)}`} />
          <div className="h-44 px-2 pb-3"><ResponsiveContainer width="100%" height="100%"><BarChart data={months} margin={{ left: -14, right: 12 }}><CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="m" tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><RTooltip contentStyle={tooltipStyle} cursor={{ fill: "#f1f5f9" }} formatter={(v) => [`${v} млн UZS`, "Получено"]} /><Bar dataKey="v" fill={CHART.brand} radius={[6, 6, 0, 0]} maxBarSize={56} /></BarChart></ResponsiveContainer></div></Card>
        <Card><CardHeader title="Способы оплаты" sub="Ноябрь" />
          <div className="flex items-center gap-3 px-4 pb-4"><div className="h-36 w-36 shrink-0"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={byMethod} dataKey="value" innerRadius={38} outerRadius={64} paddingAngle={2}>{byMethod.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Pie><RTooltip contentStyle={tooltipStyle} formatter={(v) => uzs(Number(v), true)} /></PieChart></ResponsiveContainer></div>
            <ul className="min-w-0 flex-1 space-y-1.5 text-xs">{byMethod.map((m, i) => <li key={m.name} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: PIE[i % PIE.length] }} /><span className="truncate text-ink2">{m.name}</span><span className="tnum ml-auto font-medium">{Math.round((m.value / stats.monthPaid) * 100)}%</span></li>)}</ul></div></Card>
      </div>
      <DataTable data={data} columns={cols} pageSize={12} onRowClick={(s) => router.push(`/students/${s.id}`)} searchText={(s) => `${s.fullName} ${s.classId}`} searchPlaceholder="Поиск ученика…"
        filters={<><div className="w-28"><Select value={fc} onChange={(e) => setFc(e.target.value)} aria-label="Класс"><option value="all">Все классы</option>{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></div><div className="w-40"><Select value={fs} onChange={(e) => setFs(e.target.value)} aria-label="Статус"><option value="all">Любой статус</option><option value="paid">Оплачено</option><option value="partial">Частично</option><option value="overdue">Просрочено</option><option value="pending">Ожидается</option></Select></div><div className="w-40"><Select value={fb} onChange={(e) => setFb(e.target.value)} aria-label="Период"><option value="all">Любой период</option><option value="monthly">Ежемесячно</option><option value="quarterly">Поквартально</option><option value="yearly">За год</option><option value="inst">Рассрочка</option></Select></div></>}
        exportName="oplata-obucheniya" exportRow={(s) => ({ Ученик: s.fullName, Класс: s.classId, "Сумма обучения": s.tuition, "Скидка, %": s.discount, Оплачено: s.paid, Остаток: remaining(s), "Дата оплаты": fmtDate(s.lastPay), "Следующий платёж": fmtDate(s.nextPay), Статус: s.payStatus })} />
      <PaymentModal open={pay !== undefined} onClose={() => setPay(undefined)} studentId={pay ?? undefined} key={String(pay)} />
    </>
  );
}

export function DebtsPage() {
  const { db, stats, patch, toast } = useApp();
  const router = useRouter();
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [pay, setPay] = useState<string | undefined>();
  const debtors = useMemo(() => db.students.filter((s) => s.payStatus === "overdue"), [db.students]);
  const byClass = useMemo(() => db.classes.map((c) => ({ c: c.id, v: debtors.filter((s) => s.classId === c.id).reduce((a, s) => a + remaining(s), 0) / 1e6 })).filter((x) => x.v > 0), [db.classes, debtors]);
  const days = (s: Student) => Math.max(1, parseInt(TODAY.slice(8, 10)) - s.dueDay);
  const remind = (list: Student[]) => {
    patch((d) => ({ ...d, notifications: [...list.map((s, i) => ({ id: `N-${Date.now()}-${i}`, studentId: s.id, kind: "Приближается оплата", channel: "telegram" as const, date: TODAY, time: nowHM(), status: "pending" as const, to: primaryGuardian(s).phone, text: `Напоминание: задолженность по обучению ${num(remaining(s))} UZS. Просим оплатить в ближайшее время.` })), ...d.notifications] }));
    setSent(new Set([...sent, ...list.map((s) => s.id)]));
    toast(`Напоминаний поставлено в очередь: ${list.length}`, "success", "Telegram-бот отправит подключённым родителям");
  };
  const cols = useMemo<ColumnDef<Student>[]>(() => [
    { id: "n", header: "Ученик", accessorFn: (s) => s.fullName, cell: ({ row: { original: s } }) => <div className="flex items-center gap-3"><Avatar name={shortName(s)} size={30} /><span className="font-medium">{shortName(s)}</span></div> },
    { accessorKey: "classId", header: "Класс", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { id: "d", header: "Долг", accessorFn: (s) => remaining(s), cell: ({ getValue }) => <span className="tnum font-semibold text-bad">{num(Number(getValue()))} UZS</span> },
    { id: "o", header: "Просрочка", accessorFn: (s) => days(s), cell: ({ getValue }) => <Badge tone={Number(getValue()) > 8 ? "bad" : "warn"}>{String(getValue())} дн.</Badge> },
    { id: "p", header: "Родитель", accessorFn: (s) => primaryGuardian(s).name, cell: ({ row: { original: s } }) => <div><p>{primaryGuardian(s).name}</p><p className="tnum text-xs text-ink3">{primaryGuardian(s).phone}</p></div> },
    { id: "r", header: "Напоминание", accessorFn: (s) => (sent.has(s.id) ? 1 : 0), cell: ({ row: { original: s } }) => sent.has(s.id) ? <Badge tone="ok" dot>Отправлено</Badge> : <Badge>Не отправлялось</Badge> },
    { id: "a", header: "", enableSorting: false, cell: ({ row: { original: s } }) => <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}><Button size="sm" icon={BellRing} onClick={() => remind([s])}>Напомнить</Button><Button size="sm" icon={Wallet2} onClick={() => setPay(s.id)}>Оплата</Button></div> },
  ], [sent]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <PageHeader title="Задолженности" sub="Ученики с просроченной оплатой" actions={<Button variant="primary" icon={BellRing} onClick={() => remind(debtors.filter((s) => !sent.has(s.id)))} disabled={debtors.every((s) => sent.has(s.id))}>Напомнить всем должникам</Button>} />
      <div className="mb-4 grid gap-3 lg:grid-cols-4">
        <StatCard label="Общая задолженность" value={<span className="text-[22px]">{uzs(stats.debt)}</span>} sub="просроченные платежи" icon={AlertCircle} tone="bad" /><StatCard label="Должников" value={stats.debtors} sub={`${((stats.debtors / stats.total) * 100).toFixed(1)}% учеников`} icon={Eye} tone="warn" delay={40} />
        <StatCard label="Средний долг" value={<span className="text-[22px]">{uzs(Math.round(stats.debt / Math.max(1, stats.debtors)), true)}</span>} sub="на одного ученика" icon={Wallet} tone="sky" delay={80} /><StatCard label="Напоминаний отправлено" value={sent.size} sub="за этот сеанс" icon={BellRing} tone="ok" delay={120} />
      </div>
      <Card className="mb-4"><CardHeader title="Долг по классам" sub="Млн UZS" /><div className="h-40 px-2 pb-3"><ResponsiveContainer width="100%" height="100%"><BarChart data={byClass} margin={{ left: -14, right: 12 }}><CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="c" tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><RTooltip contentStyle={tooltipStyle} cursor={{ fill: "#f1f5f9" }} formatter={(v) => [`${Number(v).toFixed(1)} млн`, "Долг"]} /><Bar dataKey="v" fill={CHART.bad} radius={[5, 5, 0, 0]} maxBarSize={32} /></BarChart></ResponsiveContainer></div></Card>
      <DataTable data={debtors} columns={cols} onRowClick={(s) => router.push(`/students/${s.id}`)} searchText={(s) => s.fullName} initialSort={[{ id: "d", desc: true }]} exportName="zadolzhennosti" exportRow={(s) => ({ Ученик: s.fullName, Класс: s.classId, "Долг, UZS": remaining(s), "Просрочка, дн": days(s), Родитель: primaryGuardian(s).name, Телефон: primaryGuardian(s).phone })} empty="Задолженностей нет" />
      <PaymentModal open={!!pay} onClose={() => setPay(undefined)} studentId={pay} key={pay ?? "-"} />
    </>
  );
}

export function TransactionsPage() {
  const { db } = useApp();
  const { stu } = useMaps();
  const [fm, setFm] = useState("all"), [fk, setFk] = useState("all"), [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [rec, setRec] = useState<string | null>(null);
  const [pay, setPay] = useState(false);
  const data = db.txns.filter((t) => (fm === "all" || t.method === fm) && (fk === "all" || t.kind === fk) && (!from || t.date >= from) && (!to || t.date <= to));
  const sum = data.reduce((a, t) => a + (t.kind === "refund" ? -t.amount : t.amount), 0);
  const KIND: Record<string, string> = { tuition: "Обучение", meal: "Питание", refund: "Возврат", other: "Прочее" };
  const cols = useMemo<ColumnDef<Txn>[]>(() => [
    { id: "d", header: "Дата", accessorFn: (t) => t.date + t.time, cell: ({ row: { original: t } }) => <span className="tnum whitespace-nowrap">{fmtDate(t.date)} {t.time}</span> },
    { accessorKey: "receipt", header: "Квитанция", cell: ({ getValue }) => <span className="tnum font-mono text-xs">{String(getValue())}</span> },
    { id: "s", header: "Ученик", accessorFn: (t) => stu.get(t.studentId)?.fullName, cell: ({ row: { original: t } }) => { const s = stu.get(t.studentId); return s ? <Link href={`/students/${s.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-brand hover:underline">{shortName(s)}</Link> : "—"; } },
    { id: "c", header: "Класс", accessorFn: (t) => stu.get(t.studentId)?.classId, cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { accessorKey: "kind", header: "Тип", cell: ({ getValue }) => <Badge tone={getValue() === "refund" ? "bad" : "gray"}>{KIND[String(getValue())]}</Badge> },
    { accessorKey: "method", header: "Способ" },
    { accessorKey: "amount", header: "Сумма", cell: ({ row: { original: t } }) => <span className={`tnum font-semibold ${t.kind === "refund" ? "text-bad" : "text-ok"}`}>{t.kind === "refund" ? "−" : "+"}{num(t.amount)}</span> },
    { accessorKey: "by", header: "Принял", cell: ({ getValue }) => <span className="text-ink2">{String(getValue())}</span> },
    { id: "a", header: "", enableSorting: false, cell: ({ row: { original: t } }) => <Button size="sm" variant="ghost" icon={Receipt} onClick={(e) => { e.stopPropagation(); setRec(t.id); }}>Квитанция</Button> },
  ], [stu]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <PageHeader title="Транзакции" sub={`${data.length} операций на сумму ${uzs(sum)}`} actions={<Button variant="primary" icon={Plus} onClick={() => setPay(true)}>Создать платёж</Button>} />
      <DataTable data={data} columns={cols} pageSize={14} initialSort={[{ id: "d", desc: true }]} searchText={(t) => `${stu.get(t.studentId)?.fullName} ${t.receipt} ${t.method}`} searchPlaceholder="Ученик, № квитанции…" onRowClick={(t) => setRec(t.id)}
        filters={<><div className="w-44"><Select value={fm} onChange={(e) => setFm(e.target.value)} aria-label="Способ"><option value="all">Все способы</option>{["Наличные", "Карта Humo", "Карта Uzcard", "Click", "Payme", "Банковский перевод"].map((m) => <option key={m}>{m}</option>)}</Select></div><div className="w-36"><Select value={fk} onChange={(e) => setFk(e.target.value)} aria-label="Тип"><option value="all">Все типы</option><option value="tuition">Обучение</option><option value="meal">Питание</option><option value="refund">Возвраты</option><option value="other">Прочее</option></Select></div>
          <div className="flex items-center gap-1.5"><div className="w-36"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="С даты" /></div><span className="text-ink3">—</span><div className="w-36"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="По дату" /></div></div></>}
        exportName="tranzaktsii" exportRow={(t) => ({ Дата: fmtDate(t.date), Время: t.time, Квитанция: t.receipt, Ученик: stu.get(t.studentId)?.fullName ?? "", Тип: KIND[t.kind], Способ: t.method, "Сумма, UZS": t.kind === "refund" ? -t.amount : t.amount })} />
      <ReceiptModal id={rec} onClose={() => setRec(null)} />
      <PaymentModal open={pay} onClose={() => setPay(false)} key={String(pay)} />
    </>
  );
}

export function DiscountsPage() {
  const { db, upsert, toast } = useApp();
  const std = db.students.filter((s) => s.agreement === "standard").length, dis = db.students.filter((s) => s.agreement === "discount").length, cus = db.students.filter((s) => s.agreement === "custom").length;
  const avg = Math.round(db.students.reduce((a, s) => a + s.tuition, 0) / db.students.length);
  const A = db.students.find((s) => s.agreement === "standard")!, B = db.students.find((s) => s.agreement === "discount" && s.tuition === 1500000) ?? db.students.find((s) => s.agreement === "discount")!, C = db.students.find((s) => s.agreement === "custom" && s.tuition === 1200000) ?? db.students.find((s) => s.agreement === "custom")!;
  const cols = useMemo<ColumnDef<Discount>[]>(() => [
    { accessorKey: "name", header: "Программа", cell: ({ row: { original: d } }) => <div><p className="font-medium">{d.name}</p><p className="text-xs text-ink3">{d.reason}</p></div> },
    { accessorKey: "type", header: "Тип", cell: ({ getValue }) => <Badge>{getValue() === "percent" ? "Процент" : getValue() === "fixed" ? "Фикс. сумма" : "Индивидуально"}</Badge> },
    { accessorKey: "value", header: "Размер", cell: ({ row: { original: d } }) => <span className="tnum font-medium">{d.type === "percent" ? `${d.value}%` : d.type === "fixed" ? uzs(d.value) : "по договору"}</span> },
    { accessorKey: "students", header: "Учеников", cell: ({ getValue }) => <span className="tnum">{String(getValue())}</span> },
    { accessorKey: "active", header: "Действует", cell: ({ row: { original: d } }) => <Toggle checked={d.active} label="Действует" onChange={(v) => { upsert("discounts", { ...d, active: v }); toast(v ? "Программа включена" : "Программа отключена", "info", d.name); }} /> },
  ], [upsert, toast]);
  const fields: FieldDef[] = [{ name: "name", label: "Название", required: true, full: true }, { name: "type", label: "Тип", type: "select", required: true, options: [{ value: "percent", label: "Процент" }, { value: "fixed", label: "Фиксированная сумма" }, { value: "custom", label: "Индивидуально" }] }, { name: "value", label: "Размер (% или UZS)", type: "number", min: 0 }, { name: "reason", label: "Основание", required: true, full: true }];
  return (
    <>
      <CrudPage<Discount> coll="discounts" title="Скидки и льготы" sub="Программы скидок. Применяются к индивидуальной стоимости каждого ученика." items={db.discounts} columns={cols} fields={fields} name={(d) => d.name} addLabel="Новая программа"
        makeNew={() => ({ id: `D-${Date.now() % 10000}`, name: "", type: "percent", value: 10, reason: "", students: 0, active: true })} searchText={(d) => `${d.name} ${d.reason}`} exportName="skidki" exportRow={(d) => ({ Программа: d.name, Размер: d.value, Учеников: d.students })}
        fromForm={(v, o) => ({ ...o, ...(v as object), value: Number(v.value), id: o.id }) as Discount} />
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2"><CardHeader title="Индивидуальная стоимость обучения" sub="У каждого ученика своя сумма, а не общая по классу" />
          <div className="grid gap-3 px-5 pb-5 sm:grid-cols-3">{[["Ученик A", A, "Стандартная стоимость"], ["Ученик B", B, "Скидка"], ["Ученик C", C, "Индивидуальная договорённость"]].filter((r) => !!r[1]).map(([k, s, h]) => { const st = s as Student; return <Link key={String(k)} href={`/students/${st.id}`} className="rounded-xl border border-line p-4 transition hover:bg-slate-50"><p className="text-xs text-ink3">{String(k)} · {st.classId}</p><p className="mt-0.5 text-sm font-medium">{shortName(st)}</p><p className="tnum mt-2 text-xl font-semibold">{uzs(st.tuition)}</p><p className="mt-1 text-xs text-ink2">{String(h)}{st.discount ? ` (−${st.discount}%)` : ""}</p></Link>; })}</div></Card>
        <Card className="p-5"><p className="text-sm font-semibold">Структура контингента</p><div className="mt-3 space-y-3 text-sm">{[["Стандартные условия", std, "bg-slate-400"], ["Со скидкой", dis, "bg-brand"], ["Индивидуальный договор", cus, "bg-violet-500"]].map(([k, n, c]) => <div key={String(k)}><div className="mb-1 flex justify-between"><span className="text-ink2">{String(k)}</span><b className="tnum">{String(n)}</b></div><div className="h-1.5 rounded-full bg-slate-100"><div className={`h-full rounded-full ${c}`} style={{ width: `${(Number(n) / db.students.length) * 100}%` }} /></div></div>)}<p className="border-t border-line2 pt-3 text-xs text-ink2">Средняя стоимость: <b className="text-ink">{uzs(avg)}</b> / мес</p></div></Card>
      </div>
    </>
  );
}
