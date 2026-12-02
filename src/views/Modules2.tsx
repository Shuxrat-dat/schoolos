"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Bot, Check, ChevronLeft, ChevronRight, ClipboardCopy, Hammer, Plus, Send, ShoppingCart, Sparkles, TrendingDown, Truck, UserRound, Wallet2, Wrench } from "lucide-react";
import { useApp, remaining } from "@/lib/store";
import { SUPPLIERS, setExtra, useExtra, type Order, type Req } from "@/lib/extra";
import { Avatar, Badge, Button, Card, CardHeader, CHART, Field, Input, Modal, PageHeader, Progress, Segmented, Select, StatCard, Tabs, Textarea, Toggle, tooltipStyle } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { fmtDate, hash, nowHM, num, TODAY, uzs, workdaysOfMonth, MONTHS, todayDow } from "@/lib/utils";
import { myChildId } from "@/lib/app";
import { SLOT_TIMES } from "@/lib/seed";
import { avgGrade, gradeOf, primaryGuardian, shortName } from "./Students";

/* =============== Зарплата и кадры =============== */
const CODES = ["Я", "Б", "О", "Н"] as const;
const CODE_STYLE: Record<string, string> = { Я: "bg-ok-50 text-ok", Б: "bg-warn-50 text-warn", О: "bg-sky-50 text-sky", Н: "bg-bad-50 text-bad" };
const LESSON_RATE = 95000, NDFL = 0.12;
// Рабочие дни текущего месяца: всего и прошедшие (табель ведётся по прошедшим).
const MONTH_DAYS = workdaysOfMonth();
const WORKDAYS = MONTH_DAYS.passed;
const WORKING_DAYS_MONTH = MONTH_DAYS.all.length;
interface Emp { id: string; name: string; pos: string; kind: "teacher" | "staff"; lessons: number; salary: number; homeroom: boolean }

export function PayrollPage() {
  const { db, toast } = useApp();
  // toast используется ниже в обработчиках
  const x = useExtra();
  const [tab, setTab] = useState("pay");
  const emps = useMemo<Emp[]>(() => [
    ...db.teachers.map((t) => ({ id: t.id, name: t.name, pos: "Учитель · " + t.subjects[0], kind: "teacher" as const, lessons: db.schedule.filter((s) => s.teacherId === t.id).length, salary: 0, homeroom: db.classes.some((c) => c.teacherId === t.id) })),
    ...db.staff.map((s) => ({ id: s.id, name: s.name, pos: s.position, kind: "staff" as const, lessons: 0, salary: s.salary, homeroom: false })),
  ], [db.teachers, db.staff, db.schedule, db.classes]);
  const status = (id: string) => db.teachers.find((t) => t.id === id)?.status ?? (db.staff.find((s) => s.id === id)?.status === "vacation" ? "vacation" : "active");
  const code = (id: string, d: number) => {
    const o = x.timesheet[`${id}|${d}`]; if (o) return o;
    const st = status(id); if (st === "vacation") return "О"; if (st === "sick") return "Б";
    const h = hash(id + d) % 100; return h < 3 ? "Н" : h < 6 ? "Б" : "Я";
  };
  const late = (id: string, d: number) => code(id, d) === "Я" && hash(id + "L" + d) % 100 < 9;
  const rows = useMemo(() => emps.map((e) => {
    const worked = WORKDAYS.filter((d) => code(e.id, d) === "Я").length;
    const base = e.kind === "teacher" ? Math.round(e.lessons * LESSON_RATE * worked / 5) : Math.round(e.salary * worked / WORKING_DAYS_MONTH);
    const extra = e.homeroom ? Math.round(600000 * worked / WORKING_DAYS_MONTH) : 0;
    const a = x.adj[e.id] ?? { bonus: 0, fine: 0 };
    const gross = base + extra + a.bonus - a.fine, tax = Math.round(Math.max(0, gross) * NDFL);
    return { ...e, worked, base, extra, bonus: a.bonus, fine: a.fine, gross, tax, net: gross - tax, lates: WORKDAYS.filter((d) => late(e.id, d)).length };
  }), [emps, x.timesheet, x.adj]); // eslint-disable-line react-hooks/exhaustive-deps
  const totals = rows.reduce((a, r) => ({ gross: a.gross + r.gross, net: a.net + r.net, worked: a.worked + r.worked }), { gross: 0, net: 0, worked: 0 });
  const setAdj = (id: string, k: "bonus" | "fine", v: number) => setExtra((e) => ({ ...e, adj: { ...e.adj, [id]: { ...(e.adj[id] ?? { bonus: 0, fine: 0 }), [k]: Math.max(0, v) } } }));
  const cols = useMemo<ColumnDef<(typeof rows)[number]>[]>(() => [
    { accessorKey: "name", header: "Сотрудник", cell: ({ row: { original: r } }) => <div className="flex items-center gap-3"><Avatar name={r.name} size={30} /><div><p className="font-medium">{r.name}</p><p className="text-xs text-ink3">{r.pos}</p></div></div> },
    { id: "w", header: "Явок", accessorFn: (r) => r.worked, cell: ({ row: { original: r } }) => <span className="tnum">{r.worked}/{WORKDAYS.length}{r.lates > 0 && <span className="ml-1 text-xs text-warn">· {r.lates} опозд.</span>}</span> },
    { id: "b", header: "Расчёт по", accessorFn: (r) => r.lessons, cell: ({ row: { original: r } }) => <span className="text-xs text-ink2">{r.kind === "teacher" ? `${r.lessons} ур/нед × ${num(LESSON_RATE)}` : `оклад ${num(r.salary)}`}</span> },
    { accessorKey: "base", header: "Начислено", cell: ({ row: { original: r } }) => <span className="tnum">{num(r.base + r.extra)}</span> },
    { id: "bonus", header: "Премия", enableSorting: false, cell: ({ row: { original: r } }) => <input type="number" min={0} step={50000} disabled={x.payrollApproved} value={r.bonus || ""} placeholder="0" aria-label="Премия" onChange={(e) => setAdj(r.id, "bonus", Number(e.target.value))} className="tnum h-8 w-24 rounded-md border border-line bg-white px-2 text-sm disabled:bg-slate-50" /> },
    { id: "fine", header: "Штраф", enableSorting: false, cell: ({ row: { original: r } }) => <input type="number" min={0} step={50000} disabled={x.payrollApproved} value={r.fine || ""} placeholder="0" aria-label="Штраф" onChange={(e) => setAdj(r.id, "fine", Number(e.target.value))} className="tnum h-8 w-24 rounded-md border border-line bg-white px-2 text-sm disabled:bg-slate-50" /> },
    { accessorKey: "tax", header: "НДФЛ 12%", cell: ({ getValue }) => <span className="tnum text-ink2">{num(Number(getValue()))}</span> },
    { accessorKey: "net", header: "К выплате", cell: ({ getValue }) => <span className="tnum font-semibold">{num(Number(getValue()))}</span> },
  ], [x.payrollApproved]);
  const staffToday = db.staff.map((s) => ({ s, t: `07:${String(30 + (hash(s.id + "in") % 29)).padStart(2, "0")}`, st: status(s.id) })).sort((a, b) => a.t.localeCompare(b.t));
  return (
    <>
      <PageHeader title="Зарплата и кадры" sub={`Табель берётся с турникета сотрудников. Расчёт по нагрузке учителей и окладам. Аванс за 1–${TODAY.slice(8, 10)} ${MONTHS[parseInt(TODAY.slice(5, 7)) - 1]}`}
        actions={<><Button onClick={() => { setExtra((e) => ({ ...e, adj: {}, timesheet: {} })); toast("Корректировки сброшены", "info"); }} disabled={x.payrollApproved}>Сбросить</Button><Button variant="primary" icon={Check} disabled={x.payrollApproved} onClick={() => { setExtra((e) => ({ ...e, payrollApproved: true })); toast("Ведомость аванса утверждена", "success", `К выплате ${uzs(totals.net)}`); }}>{x.payrollApproved ? "Утверждено" : "Утвердить ведомость"}</Button></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Сотрудников" value={rows.length} sub={`${db.teachers.length} учителей · ${db.staff.length} персонала`} icon={UserRound} /><StatCard label="Начислено" value={<span className="text-[22px]">{uzs(totals.gross, true)}</span>} sub="аванс за период" icon={Wallet2} tone="sky" delay={40} />
        <StatCard label="К выплате на руки" value={<span className="text-[22px]">{uzs(totals.net, true)}</span>} sub={`НДФЛ ${NDFL * 100}% удержан`} icon={Check} tone="ok" delay={80} /><StatCard label="Явка по турникету" value={`${Math.round((totals.worked / (rows.length * WORKDAYS.length)) * 100)}%`} sub="от рабочих дней" icon={Truck} tone="warn" delay={120} />
      </div>
      <Card><div className="px-3"><Tabs value={tab} onChange={setTab} tabs={[{ value: "pay", label: "Ведомость" }, { value: "ts", label: "Табель" }, { value: "gate", label: "Турникет сегодня" }]} /></div>
        <div className="p-4">
          {tab === "pay" && <DataTable data={rows} columns={cols} pageSize={12} searchText={(r) => `${r.name} ${r.pos}`} exportName="vedomost-avans" exportRow={(r) => ({ Сотрудник: r.name, Должность: r.pos, Явок: r.worked, Начислено: r.base + r.extra, Премия: r.bonus, Штраф: r.fine, НДФЛ: r.tax, "К выплате": r.net })} />}
          {tab === "ts" && (<div className="overflow-x-auto"><p className="mb-3 text-xs text-ink2">Я — явка, Б — больничный, О — отпуск, Н — неявка. Нажмите на ячейку, чтобы исправить. Точка — опоздание по турникету.</p>
            <table className="w-full min-w-[820px] text-sm"><thead className="text-xs text-ink3"><tr><th className="py-2 text-left font-medium">Сотрудник</th>{WORKDAYS.map((d) => <th key={d} className="w-9 font-medium">{d}</th>)}</tr></thead><tbody>
              {emps.map((e) => <tr key={e.id} className="border-t border-line2"><td className="py-1.5 pr-2">{e.name}</td>{WORKDAYS.map((d) => { const c = code(e.id, d); return <td key={d} className="px-0.5 text-center"><button disabled={x.payrollApproved} aria-label={`${e.name}, ${d} ноября: ${c}`} onClick={() => setExtra((s) => ({ ...s, timesheet: { ...s.timesheet, [`${e.id}|${d}`]: CODES[(CODES.indexOf(c as (typeof CODES)[number]) + 1) % 4] } }))} className={`relative h-7 w-7 rounded-md text-xs font-semibold ${CODE_STYLE[c]}`}>{c}{late(e.id, d) && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-warn" />}</button></td>; })}</tr>)}</tbody></table></div>)}
          {tab === "gate" && (<ul className="grid gap-2 md:grid-cols-2">{staffToday.map(({ s, t, st }) => <li key={s.id} className="flex items-center gap-3 rounded-lg border border-line p-3 text-sm"><Avatar name={s.name} size={30} /><div className="flex-1"><p className="font-medium">{s.name}</p><p className="text-xs text-ink3">{s.position}</p></div>{st === "vacation" ? <Badge tone="sky">Отпуск</Badge> : <><span className="tnum">{t}</span><Badge tone={t > "08:30" ? "warn" : "ok"}>{t > "08:30" ? "Опоздание" : "Вовремя"}</Badge></>}</li>)}</ul>)}
        </div></Card>
    </>
  );
}

/* =============== Заявки на ремонт и закупки =============== */
const PRI: Record<Req["priority"], ["bad" | "warn" | "gray", string]> = { high: ["bad", "Срочно"], mid: ["warn", "Обычная"], low: ["gray", "Низкая"] };
const COLS: { s: Req["status"]; label: string }[] = [{ s: "new", label: "Новые" }, { s: "work", label: "В работе" }, { s: "done", label: "Выполнено" }];
export function RequestsPage() {
  const { db, toast } = useApp();
  const x = useExtra();
  const [kind, setKind] = useState<"all" | "repair" | "purchase">("all");
  const [open, setOpen] = useState(false);
  const list = x.requests.filter((r) => kind === "all" || r.kind === kind);
  const move = (r: Req, d: 1 | -1) => { const order: Req["status"][] = ["new", "work", "done"]; const ns = order[order.indexOf(r.status) + d]; if (!ns) return; setExtra((e) => ({ ...e, requests: e.requests.map((a) => (a.id === r.id ? { ...a, status: ns } : a)) })); toast(`«${r.title}» → ${COLS.find((c) => c.s === ns)!.label.toLowerCase()}`, "info"); };
  const act = x.requests.filter((r) => r.status !== "done");
  return (
    <>
      <PageHeader title="Заявки на ремонт и закупки" sub="Завхоз получает задачи и видит статусы" actions={<><Segmented value={kind} onChange={setKind} options={[{ value: "all", label: "Все" }, { value: "repair", label: "Ремонт" }, { value: "purchase", label: "Закупки" }]} /><Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>Новая заявка</Button></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Открытых" value={act.length} sub="новые и в работе" icon={Wrench} /><StatCard label="Срочных" value={act.filter((r) => r.priority === "high").length} sub="нужно сегодня" icon={AlertTriangle} tone="bad" delay={40} />
        <StatCard label="Бюджет открытых" value={<span className="text-[22px]">{uzs(act.reduce((a, r) => a + r.cost, 0), true)}</span>} sub="по оценке" icon={Wallet2} tone="warn" delay={80} /><StatCard label="Выполнено" value={x.requests.filter((r) => r.status === "done").length} sub="за месяц" icon={Check} tone="ok" delay={120} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">{COLS.map((c) => (
        <div key={c.s} className="rounded-xl bg-slate-100/70 p-3"><p className="mb-3 flex items-center justify-between px-1 text-sm font-semibold">{c.label}<span className="tnum rounded-md bg-white px-1.5 text-xs text-ink2">{list.filter((r) => r.status === c.s).length}</span></p>
          <div className="space-y-2.5">{list.filter((r) => r.status === c.s).map((r) => (
            <Card key={r.id} className="p-3.5"><div className="flex items-center justify-between gap-2"><Badge tone={r.kind === "repair" ? "sky" : "brand"}>{r.kind === "repair" ? <Hammer size={11} /> : <ShoppingCart size={11} />}{r.kind === "repair" ? "Ремонт" : "Закупка"}</Badge><Badge tone={PRI[r.priority][0]}>{PRI[r.priority][1]}</Badge></div>
              <p className="mt-2 text-sm font-medium leading-snug">{r.title}</p><p className="mt-1 text-xs text-ink3">{r.room !== "—" ? `${r.room} · ` : ""}{r.assignee} · {fmtDate(r.created)}</p>
              <div className="mt-3 flex items-center justify-between"><span className="tnum text-sm font-semibold">{r.cost ? num(r.cost) : "—"}</span><div className="flex gap-1"><Button size="sm" variant="ghost" icon={ChevronLeft} aria-label="Назад" disabled={r.status === "new"} onClick={() => move(r, -1)} /><Button size="sm" icon={ChevronRight} aria-label="Дальше" disabled={r.status === "done"} onClick={() => move(r, 1)} /></div></div></Card>))}
            {!list.some((r) => r.status === c.s) && <p className="py-6 text-center text-xs text-ink3">Пусто</p>}</div></div>))}</div>
      <NewReq open={open} onClose={() => setOpen(false)} rooms={db.rooms.map((r) => r.name)} />
    </>
  );
}
function NewReq({ open, onClose, rooms }: { open: boolean; onClose: () => void; rooms: string[] }) {
  const { toast } = useApp();
  const [f, setF] = useState({ kind: "repair" as Req["kind"], title: "", room: rooms[0], priority: "mid" as Req["priority"], cost: "0", assignee: "Салимов Ж." });
  return (
    <Modal open={open} onClose={onClose} title="Новая заявка" footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" onClick={() => { if (!f.title.trim()) { toast("Опишите заявку", "error"); return; } setExtra((e) => ({ ...e, requests: [{ id: `RQ-${Date.now() % 100000}`, kind: f.kind, title: f.title, room: f.room, priority: f.priority, status: "new", cost: Number(f.cost) || 0, created: TODAY, assignee: f.assignee, note: "" }, ...e.requests] })); toast("Заявка создана, завхоз уведомлён", "success", f.title); setF({ ...f, title: "" }); onClose(); }}>Создать</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Что нужно" className="sm:col-span-2"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Например: заменить лампы в 105" /></Field>
        <Field label="Тип"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Req["kind"] })}><option value="repair">Ремонт</option><option value="purchase">Закупка</option></Select></Field><Field label="Приоритет"><Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Req["priority"] })}><option value="high">Срочно</option><option value="mid">Обычная</option><option value="low">Низкая</option></Select></Field>
        <Field label="Кабинет"><Select value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })}><option>—</option>{rooms.map((r) => <option key={r}>{r}</option>)}</Select></Field><Field label="Оценка, UZS"><Input type="number" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} /></Field>
        <Field label="Исполнитель" className="sm:col-span-2"><Select value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })}>{["Салимов Ж.", "Каримов А.", "Исмоилова С."].map((a) => <option key={a}>{a}</option>)}</Select></Field></div>
    </Modal>
  );
}

/* =============== Склад и закупки кухни =============== */
export function ProcurementPage() {
  const { db, patch, toast } = useApp();
  const x = useExtra();
  const stock = db.kitchen.stock;
  const low = stock.filter((s) => s.qty < s.min);
  const covered = (id: string) => x.orders.some((o) => o.status !== "received" && o.items.some((i) => i.stockId === id));
  const draftFrom = (items: typeof stock, auto: boolean): Order[] => {
    const by: Record<string, Order> = {};
    items.forEach((s) => { const [supplier, price] = SUPPLIERS[s.name] ?? ["Поставщик", 10000]; const qty = Math.ceil(s.min * 2 - s.qty); const o = (by[supplier] ??= { id: `OR-${Date.now() % 100000}-${Object.keys(by).length}`, items: [], supplier, status: "draft", created: TODAY, total: 0, auto }); o.items.push({ stockId: s.id, name: s.name, qty, unit: s.unit, price }); o.total += qty * price; });
    return Object.values(by);
  };
  useEffect(() => {
    if (!x.autoOrder) return;
    const need = low.filter((s) => !covered(s.id) && x.autoSkip?.[s.id] !== TODAY);
    if (!need.length) return;
    setExtra((e) => ({ ...e, orders: [...draftFrom(need, true), ...e.orders] }));
    toast(`Автозаказ: создано черновиков — ${draftFrom(need, true).length}`, "info", need.map((n) => n.name).join(", "));
  }, [x.autoOrder, low.length, x.orders.length, x.autoSkip]); // eslint-disable-line react-hooks/exhaustive-deps
  const setSt = (o: Order, st: Order["status"]) => {
    setExtra((e) => ({ ...e, orders: e.orders.map((a) => (a.id === o.id ? { ...a, status: st } : a)) }));
    if (st === "received") { patch((d) => ({ ...d, kitchen: { ...d.kitchen, stock: d.kitchen.stock.map((s) => { const it = o.items.find((i) => i.stockId === s.id); return it ? { ...s, qty: s.qty + it.qty } : s; }) } })); toast("Поставка принята, склад пополнен", "success", o.supplier); } else toast(`Заказ отправлен: ${o.supplier}`, "success", uzs(o.total));
  };
  const open = x.orders.filter((o) => o.status !== "received");
  return (
    <>
      <PageHeader title="Склад и закупки кухни" sub="Когда остаток падает ниже минимума, система сама формирует заказ поставщику"
        actions={<><label className="flex items-center gap-2 text-sm text-ink2"><Toggle checked={x.autoOrder} onChange={(v) => setExtra((e) => ({ ...e, autoOrder: v }))} label="Автозаказ" />Автозаказ</label><Button icon={Sparkles} onClick={() => { const need = low.filter((s) => !covered(s.id)); if (!need.length) { toast("Всё уже заказано или остатки в норме", "info"); return; } setExtra((e) => ({ ...e, orders: [...draftFrom(need, false), ...e.orders] })); toast("Черновики заказов созданы", "success"); }}>Проверить склад</Button></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Ниже минимума" value={low.length} sub="позиций" icon={TrendingDown} tone={low.length ? "bad" : "ok"} /><StatCard label="Открытых заказов" value={open.length} sub="черновики и в пути" icon={Truck} tone="sky" delay={40} />
        <StatCard label="Сумма открытых" value={<span className="text-[22px]">{uzs(open.reduce((a, o) => a + o.total, 0), true)}</span>} sub="к оплате" icon={Wallet2} tone="warn" delay={80} /><StatCard label="Автозаказ" value={x.autoOrder ? "Вкл" : "Выкл"} sub="проверка при каждом списании" icon={Bot} tone={x.autoOrder ? "ok" : "gray"} delay={120} />
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2"><CardHeader title="Остатки" sub="Красным — ниже минимального запаса" />
          <ul className="px-4 pb-4">{stock.map((s) => { const l = s.qty < s.min; return <li key={s.id} className="border-t border-line2 py-2 text-sm first:border-0"><div className="flex flex-wrap items-center justify-between gap-x-2"><span className="min-w-0 font-medium">{s.name}</span><span className={`tnum ${l ? "font-semibold text-bad" : "text-ink2"}`}>{s.qty} / мин {s.min} {s.unit}</span></div><Progress value={(s.qty / (s.min * 2)) * 100} tone={l ? "bad" : "ok"} className="mt-1.5" /></li>; })}</ul></Card>
        <div className="space-y-3 lg:col-span-3">{x.orders.map((o) => (
          <Card key={o.id} className="p-4"><div className="flex flex-wrap items-center gap-2"><h3 className="text-[16px] font-semibold">{o.supplier}</h3><Badge tone={o.status === "draft" ? "warn" : o.status === "sent" ? "sky" : "ok"} dot>{o.status === "draft" ? "Черновик" : o.status === "sent" ? "Отправлен" : "Получен"}</Badge>{o.auto && <Badge tone="brand"><Bot size={11} />автозаказ</Badge>}<span className="ml-auto text-xs text-ink3">{fmtDate(o.created)}</span></div>
            <table className="mt-2 w-full text-sm"><tbody>{o.items.map((i) => <tr key={i.stockId} className="border-t border-line2"><td className="py-1.5">{i.name}</td><td className="tnum text-right">{i.qty} {i.unit}</td><td className="tnum text-right text-ink2">{num(i.qty * i.price)}</td></tr>)}</tbody></table>
            <div className="mt-3 flex items-center justify-between"><span className="tnum font-semibold">{uzs(o.total)}</span><div className="flex flex-wrap gap-2">{o.status === "draft" && <><Button size="sm" variant="ghost" onClick={() => setExtra((e) => ({ ...e, orders: e.orders.filter((a) => a.id !== o.id), autoSkip: o.auto ? { ...e.autoSkip, ...Object.fromEntries(o.items.map((i) => [i.stockId, TODAY])) } : e.autoSkip }))}>Удалить</Button><Button size="sm" variant="primary" icon={Send} onClick={() => setSt(o, "sent")}>Отправить поставщику</Button></>}{o.status === "sent" && <Button size="sm" variant="primary" icon={Truck} onClick={() => setSt(o, "received")}>Принять поставку</Button>}</div></div></Card>))}
          {!x.orders.length && <p className="py-10 text-center text-sm text-ink3">Заказов нет</p>}</div>
      </div>
    </>
  );
}

/* =============== Прогноз директора =============== */
export function ForecastPage() {
  const { db, stats } = useApp();
  const x = useExtra();
  const churn = useMemo(() => db.students.map((s) => {
    const subs = [...new Set(db.schedule.filter((a) => a.classId === s.classId).map((a) => a.subjectId))].slice(0, 3);
    const m = (a: number, b: number) => avgGrade(subs.flatMap((sj) => [...Array(b - a)].map((_, i) => gradeOf(db, s.classId, sj, s.id, a + i))));
    const m0 = m(0, 4), m1 = m(4, 8), drop = m0 && m1 ? Math.max(0, m0 - m1) : 0;
    const p = Math.min(0.9, 0.02 + (s.payStatus === "overdue" ? 0.28 : s.payStatus === "partial" ? 0.07 : 0) + (s.lessonPct < 85 ? 0.14 : s.lessonPct < 90 ? 0.05 : 0) + drop * 0.12 + (s.today.late ? 0.02 : 0) + (s.agreement === "custom" ? 0.03 : 0));
    const reasons = [s.payStatus === "overdue" && "долг", s.lessonPct < 88 && "пропуски", drop >= 0.4 && "оценки падают"].filter(Boolean) as string[];
    return { s, p, reasons };
  }), [db]);
  const expChurn = churn.reduce((a, c) => a + c.p, 0) / 6;
  const unpaid = useMemo(() => db.students.filter((s) => s.billing === "monthly").map((s) => ({ s, p: { overdue: 0.6, partial: 0.25, pending: 0.12, paid: 0.04 }[s.payStatus], risk: 0 })).map((r) => ({ ...r, risk: r.s.tuition * r.p })), [db.students]);
  const unpaidSum = unpaid.reduce((a, r) => a + r.risk, 0), monthlyBase = unpaid.reduce((a, r) => a + r.s.tuition, 0);
  const forecast = useMemo(() => { const m = ["Ноя", "Дек", "Янв", "Фев", "Мар", "Апр", "Май"]; let b = stats.total, lo = stats.total, hi = stats.total; return m.map((d, i) => { if (i) { const lose = Math.max(1, Math.round(expChurn)); b += 2 - lose; lo += 0 - lose - 1; hi += 5 - Math.max(0, lose - 1); } return { d, base: b, low: lo, high: hi }; }); }, [stats.total, expChurn]);
  const rooms = useMemo(() => db.rooms.map((r) => ({ name: r.name, n: db.schedule.filter((s) => s.room === r.name).length })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n), [db.schedule, db.rooms]);
  const heat = useMemo(() => [0, 1, 2, 3, 4, 5].map((slot) => [1, 2, 3, 4, 5].map((day) => new Set(db.schedule.filter((s) => s.day === day && s.slot === slot).map((s) => s.room)).size)), [db.schedule]);
  const maxHeat = Math.max(...heat.flat());
  const top = [...churn].sort((a, b) => b.p - a.p).slice(0, 8);
  const avgLoad = rooms.length ? Math.round((rooms.reduce((a, r) => a + r.n, 0) / (rooms.length * 30)) * 100) : 0;
  return (
    <>
      <PageHeader title="Прогноз директора" sub="Отток учеников, риск неоплаты и загрузка кабинетов на ближайшие месяцы" />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Ожидаемый отток" value={`≈ ${Math.round(expChurn)}`} sub="учеников в ближайшие 6 мес." icon={TrendingDown} tone="bad" /><StatCard label="Риск неоплаты" value={<span className="text-[22px]">{uzs(Math.round(unpaidSum), true)}</span>} sub={`${monthlyBase ? Math.round((unpaidSum / monthlyBase) * 100) : 0}% от платежей в декабре`} icon={Wallet2} tone="warn" delay={40} />
        <StatCard label="Загрузка кабинетов" value={`${avgLoad}%`} sub="от 30 уроков в неделю" icon={Hammer} tone="sky" delay={80} /><StatCard label="Контингент на 1 мая" value={forecast[forecast.length - 1].base} sub={`коридор ${forecast[forecast.length - 1].low}–${forecast[forecast.length - 1].high}`} icon={Check} tone="ok" delay={120} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Прогноз контингента" sub="Базовый сценарий и коридор" /><div className="h-60 px-2 pb-3"><ResponsiveContainer width="100%" height="100%"><AreaChart data={forecast} margin={{ left: -14, right: 12, top: 8 }}><CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="d" tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><YAxis domain={["dataMin - 8", "dataMax + 8"]} tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><RTooltip contentStyle={tooltipStyle} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} /><Area dataKey="high" name="Оптимистично" stroke="none" fill={CHART.ok} fillOpacity={0.12} /><Area dataKey="low" name="Пессимистично" stroke="none" fill={CHART.bad} fillOpacity={0.12} /><Area dataKey="base" name="База" stroke={CHART.brand} strokeWidth={2.4} fill="none" dot={{ r: 3 }} /></AreaChart></ResponsiveContainer></div></Card>
        <Card><CardHeader title="Кто может уйти" sub="Вероятность оттока по совокупности факторов" /><ul className="px-4 pb-4">{top.map(({ s, p, reasons }) => <li key={s.id} className="flex items-center gap-3 border-t border-line2 py-2 first:border-0"><Avatar name={shortName(s)} size={28} /><div className="min-w-0 flex-1"><Link href={`/students/${s.id}`} className="block truncate text-sm font-medium hover:underline">{shortName(s)} <span className="text-ink3">· {s.classId}</span></Link><p className="truncate text-xs text-ink3">{reasons.join(", ") || "комплекс факторов"}</p></div><div className="w-24"><Progress value={p * 100} tone={p > 0.35 ? "bad" : "warn"} /></div><span className="tnum w-10 text-right text-sm font-semibold">{Math.round(p * 100)}%</span></li>)}</ul></Card>
        <Card><CardHeader title="Загрузка кабинетов" sub="Уроков в неделю (максимум 30)" /><ul className="max-h-72 overflow-y-auto px-4 pb-4">{rooms.map((r) => <li key={r.name} className="flex items-center gap-3 py-1.5 text-sm"><span className="w-40 truncate">{r.name}</span><Progress value={(r.n / 30) * 100} tone={r.n >= 27 ? "warn" : "brand"} className="flex-1" /><span className="tnum w-8 text-right text-ink2">{r.n}</span></li>)}</ul></Card>
        <Card><CardHeader title="Тепловая карта занятости" sub="Сколько помещений занято одновременно" />
          <div className="px-5 pb-5"><div className="grid grid-cols-[56px_repeat(5,1fr)] gap-1.5 text-center text-xs text-ink3"><span />{["Пн", "Вт", "Ср", "Чт", "Пт"].map((d) => <span key={d}>{d}</span>)}{heat.map((row, i) => [<span key={"t" + i} className="tnum self-center text-right">{SLOT_TIMES[i]}</span>, ...row.map((v, j) => <div key={i + "-" + j} className="tnum grid h-9 place-items-center rounded-md text-sm font-semibold" style={{ background: `rgba(36,64,142,${0.1 + (v / maxHeat) * 0.75})`, color: v / maxHeat > 0.55 ? "#fff" : "#1d2433" }}>{v}</div>)])}</div>
            <p className="mt-3 text-xs text-ink2">Пик в «{SLOT_TIMES[heat.map((r) => r.reduce((a, b) => a + b, 0)).indexOf(Math.max(...heat.map((r) => r.reduce((a, b) => a + b, 0))))]}». Свободные окна подойдут для кружков и пересдач.</p></div></Card>
      </div>
      <Card className="mt-4 p-5"><p className="text-sm font-semibold">Что делать директору</p><ul className="mt-2 space-y-1.5 text-sm text-ink2"><li>• Связаться с {top.slice(0, 3).map((t) => t.s.last).join(", ")} в первую очередь: вероятность ухода выше 30%.</li><li>• {stats.debtors} должников дают основную часть риска неоплаты: включите рассрочку и напоминания в боте.</li><li>• Заполняемость кабинетов {avgLoad}%: можно открыть ещё {Math.max(1, Math.round((100 - avgLoad) / 12))} кружка во вторую половину дня.</li></ul>
        <span className="hidden">{x.books.length}{remaining.name}</span></Card>
    </>
  );
}

/* =============== ИИ-помощники =============== */
function useTypewriter() {
  const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const run = (full: string) => { if (t.current) clearTimeout(t.current); setBusy(true); setText(""); let i = 0; const step = () => { i = Math.min(full.length, i + 7); setText(full.slice(0, i)); if (i < full.length) t.current = setTimeout(step, 16); else setBusy(false); }; step(); };
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  return { text, busy, run };
}
const KB: [RegExp, string][] = [
  [/форма|одежд/i, "Школьная форма обязательна с понедельника по пятницу: тёмный низ, белая или голубая рубашка/блузка. В день физкультуры нужна спортивная форма и сменная обувь."],
  [/режим|во сколько|начал|уроки начина/i, "Занятия начинаются в 08:30, 6 уроков, окончание в 14:05. Вход в школу открыт с 07:20. Продлёнка работает до 17:30."],
  [/каникул/i, "Ближайшие каникулы: зимние с 28 декабря по 11 января. Осенние уже прошли (1–9 ноября)."],
  [/справк|болезн|болеет|заболел/i, "Если ребёнок заболел, сообщите классному руководителю до 08:30. После болезни более 3 дней нужна справка из поликлиники."],
  [/питани|столов|обед|завтрак|меню/i, "Питание: завтрак, обед и полдник (полный план) или только обед. Меню на день смотрите в разделе «Питание», аллергии учитываются по записи в профиле."],
  [/опоздан/i, "Опозданием считается вход после 08:35. Вы получите уведомление в Telegram в момент прохода через турникет."],
  [/забрат|пропуск|выход|доверенн/i, "Ребёнка отпускают с уроков только по заявлению или звонку родителя. Забирать могут лица, указанные в профиле как законные представители."],
  [/контакт|телефон|директор|адрес/i, "Администрация: +998 71 200-00-00, г. Ташкент, ул. Мустакиллик, 24. Директор принимает по вторникам с 15:00 по записи."],
];
interface Msg { bot: boolean; text: string; t: string }
export function AssistantPage() {
  const { db, role } = useApp();
  const x = useExtra();
  const [mode, setMode] = useState<"parent" | "teacher" | "inbox">(role === "parent" ? "parent" : role === "teacher" ? "teacher" : "parent");
  return (
    <>
      <PageHeader title="ИИ-помощники" sub="Отвечает по данным школы и базе правил. Вопросы вне базы передаются администратору" actions={role !== "parent" && role !== "teacher" ? <Segmented value={mode} onChange={setMode} options={[{ value: "parent", label: "Для родителей" }, { value: "teacher", label: "Для учителя" }, { value: "inbox", label: `Передано администратору (${x.handoffs.filter((h) => h.status === "open").length})` }]} /> : undefined} />
      {mode === "parent" && (db.students.length ? <ParentAssistant /> : <Card className="p-8 text-center text-sm text-ink3">Помощник для родителей заработает, когда в базе появятся ученики и ребёнок будет привязан к учётной записи родителя.</Card>)}
      {mode === "teacher" && <TeacherAssistant />}
      {mode === "inbox" && (
        <Card><CardHeader title="Обращения, которые бот не смог решить сам" sub="Ответьте родителю вручную" />
          <ul className="divide-y divide-line2 px-5 pb-3">{x.handoffs.length === 0 && <li className="py-8 text-center text-sm text-ink3">Пока пусто</li>}{x.handoffs.map((h) => <li key={h.id} className="flex items-start gap-3 py-3 text-sm"><Avatar name={h.from} size={32} /><div className="flex-1"><p className="font-medium">{h.from} <span className="font-normal text-ink3">· {db.students.find((s) => s.id === h.studentId)?.first}</span></p><p className="mt-0.5 text-ink2">{h.text}</p><p className="mt-1 text-xs text-ink3">{h.created}</p></div>{h.status === "open" ? <Button size="sm" icon={Check} onClick={() => setExtra((e) => ({ ...e, handoffs: e.handoffs.map((a) => (a.id === h.id ? { ...a, status: "done" } : a)) }))}>Решено</Button> : <Badge tone="ok">Решено</Badge>}</li>)}</ul></Card>)}
    </>
  );
}

function ParentAssistant() {
  const { db, stats, me } = useApp();
  const child = db.students.find((s) => s.id === (myChildId() || db.students[0]?.id))!;
  const ex = useExtra();
  const [msgs, setMsgs] = useState<Msg[]>([{ bot: true, text: `Здравствуйте! Я помощник школы «${db.settings.school}». Могу рассказать про расписание, оплату, посещаемость, оценки и правила школы. Если не смогу ответить, передам вопрос администратору.`, t: nowHM() }]);
  const [input, setInput] = useState(""), [typing, setTyping] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, typing]);
  const answer = (qn: string): { text: string; handoff?: boolean } => {
    const s = child;
    if (/распис|уроки сегодня|какие уроки/i.test(qn)) return { text: "Расписание на сегодня:\n" + db.schedule.filter((a) => a.classId === s.classId && a.day === todayDow()).sort((a, b) => a.slot - b.slot).map((a) => `${SLOT_TIMES[a.slot]} — ${db.subjects.find((z) => z.id === a.subjectId)?.name}, каб. ${a.room}`).join("\n") };
    if (/оплат|долг|плат[её]ж|стоимост|сколько.*(мес|плат)/i.test(qn)) return { text: remaining(s) ? `Стоимость обучения ${s.first}: ${uzs(s.tuition)}/мес. Оплачено ${uzs(s.paid)}, остаток ${uzs(remaining(s))}, срок ${s.dueDay}.11. Оплатить можно в Click, Payme или в кассе.` : `Стоимость обучения: ${uzs(s.tuition)}/мес. Задолженностей нет ✅. Следующий платёж ${fmtDate(s.nextPay)}.` };
    if (/где|пришл|в школе|вошел|вошёл|вышел|посещаем|пропуск(и|ал)/i.test(qn)) return { text: s.today.state === "in" ? `${s.first} в школе: вход в ${s.today.inAt}. Посещаемость уроков за семестр — ${s.lessonPct}%.` : s.today.state === "out" ? `${s.first} покинул школу в ${s.today.outAt}.` : `${s.first} сегодня ещё не проходил через турникет.` };
    if (/оценк|успеваем|дз|домашн/i.test(qn)) { const hw = db.homework.filter((h) => h.classId === s.classId && h.status !== "checked").slice(0, 3); return { text: `Домашние задания класса ${s.classId}:\n` + (hw.map((h) => `• ${db.subjects.find((z) => z.id === h.subjectId)?.name}: ${h.title} (до ${fmtDate(h.due)})`).join("\n") || "Активных заданий нет.") }; }
    if (/кружок|секци/i.test(qn)) return { text: "Кружки на этой неделе: " + ex.clubs.slice(0, 5).map((c) => c.name).join(", ") + ". Запись у администратора или в разделе «Кружки»." };
    for (const [re, a] of KB) if (re.test(qn)) return { text: a };
    return { text: "Это вопрос, на который лучше ответит человек. Я передал его администратору, ответ придёт в Telegram в течение рабочего дня.", handoff: true };
  };
  const send = (qn: string) => {
    if (!qn.trim() || typing) return;
    setMsgs((m) => [...m, { bot: false, text: qn, t: nowHM() }]); setInput(""); setTyping(true);
    setTimeout(() => { const r = answer(qn); if (r.handoff) setExtra((e) => ({ ...e, handoffs: [{ id: `HF-${Date.now()}`, from: me?.name ?? primaryGuardian(child)?.name ?? "Родитель", studentId: child.id, text: qn, created: `${TODAY} ${nowHM()}`, status: "open" }, ...e.handoffs] })); setMsgs((m) => [...m, { bot: true, text: r.text, t: nowHM() }]); setTyping(false); }, 700);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Card className="flex h-[560px] flex-col overflow-hidden">
        <div className="flex items-center gap-3 border-b border-line bg-brand px-4 py-3 text-white"><span className="grid h-9 w-9 place-items-center rounded-full bg-white/15"><Bot size={18} /></span><div className="leading-tight"><p className="font-serif font-semibold">Помощник школы</p><p className="text-xs text-white/70">отвечает по данным школы · {child.fullName.split(" ").slice(0, 2).join(" ")}</p></div></div>
        <div className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50 p-4">{msgs.map((m, i) => <div key={i} className={`flex ${m.bot ? "" : "justify-end"}`}><div className={`max-w-[82%] whitespace-pre-line rounded-xl px-3.5 py-2 text-sm ${m.bot ? "rounded-tl-sm border border-line bg-white" : "rounded-tr-sm bg-brand text-white"}`}>{m.text}<p className={`mt-1 text-right text-[10px] ${m.bot ? "text-ink3" : "text-white/60"}`}>{m.t}</p></div></div>)}{typing && <div className="flex"><div className="rounded-xl rounded-tl-sm border border-line bg-white px-3.5 py-2 text-sm text-ink3">печатает…</div></div>}<div ref={end} /></div>
        <div className="border-t border-line p-3"><div className="mb-2 flex flex-wrap gap-1.5">{["Какое расписание сегодня?", "Сколько нужно оплатить?", "Пришёл ли ребёнок в школу?", "Какая форма нужна?", "Можно ли перевести на продлёнку?"].map((c) => <button key={c} onClick={() => send(c)} className="rounded-full border border-line px-2.5 py-1 text-xs text-ink2 hover:bg-slate-50">{c}</button>)}</div>
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2"><Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Спросите что угодно о школе…" aria-label="Сообщение" /><Button variant="primary" icon={Send} type="submit" disabled={typing}>Отправить</Button></form></div>
      </Card>
      <Card className="h-fit p-5"><p className="text-sm font-semibold">Как это работает</p><ul className="mt-3 space-y-2 text-sm text-ink2"><li>• Берёт ответы из расписания, оплат, турникета и правил школы.</li><li>• Вопросы вне базы уходят администратору как обращение.</li><li>• Видит только данные своего ребёнка.</li></ul><p className="mt-4 rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand">Попробуйте «Можно ли перевести на продлёнку?» — бот передаст вопрос администратору. Сегодня в школе {stats.inSchool} учеников.</p></Card>
    </div>
  );
}

function TeacherAssistant() {
  const { db, patch, toast } = useApp();
  const [tab, setTab] = useState("report");
  const tw = useTypewriter();
  const [cls, setCls] = useState(db.classes[0]?.id ?? ""), [subj, setSubj] = useState("math"), [topic, setTopic] = useState("Дроби и действия с ними"), [sid, setSid] = useState(db.students[0]?.id ?? ""), [tone, setTone] = useState("praise");
  const s = db.students.find((a) => a.id === sid);
  const gen = () => {
    if (tab === "report") {
      const st = db.students.filter((a) => a.classId === cls), p = st.filter((a) => a.today.state !== "absent").length, avgPct = Math.round(st.reduce((a, b) => a + b.lessonPct, 0) / st.length), debt = st.filter((a) => a.payStatus === "overdue").length;
      const sj = [...new Set(db.schedule.filter((a) => a.classId === cls).map((a) => a.subjectId))].slice(0, 4);
      const avg = sj.map((j) => ({ n: db.subjects.find((z) => z.id === j)!.name, v: avgGrade(st.flatMap((b) => [0, 1, 2, 3].map((i) => gradeOf(db, cls, j, b.id, i)))) }));
      tw.run(`Отчёт по классу ${cls} на ${fmtDate(TODAY)}\n\n1. Состав и посещаемость\nВ классе ${st.length} учеников, сегодня в школе ${p} (${Math.round((p / st.length) * 100)}%). Средняя посещаемость уроков за семестр — ${avgPct}%.\n\n2. Успеваемость\n${avg.map((a) => `• ${a.n}: средний балл ${a.v.toFixed(2)}`).join("\n")}\n\n3. Внимание\n${st.filter((a) => a.lessonPct < 88).slice(0, 3).map((a) => `• ${a.last} ${a.first}: посещаемость ${a.lessonPct}%`).join("\n") || "• Критичных пропусков нет"}\nЗадолженность по оплате у ${debt} семей.\n\n4. Рекомендации\n• Провести беседу с учениками из блока «Внимание».\n• Разобрать темы с самым низким средним баллом на ближайшем уроке повторения.`);
    } else if (tab === "plan") {
      const sn = db.subjects.find((a) => a.id === subj)!.name;
      tw.run(`План урока: ${sn}, ${cls} класс\nТема: ${topic}\nДлительность: 45 минут\n\nЦель урока: ученики освоят тему «${topic}» и смогут применять её в стандартных заданиях.\n\n1. Организационный момент (3 мин): приветствие, проверка присутствующих.\n2. Актуализация знаний (7 мин): короткий устный опрос по прошлой теме.\n3. Объяснение нового материала (15 мин): разбор на доске, 2–3 примера с нарастающей сложностью.\n4. Практика (12 мин): работа в парах, затем самостоятельное задание из 4 примеров.\n5. Проверка и обратная связь (5 мин): взаимопроверка, разбор типичных ошибок.\n6. Итог и домашнее задание (3 мин): что поняли, 1 вопрос на выходе. ДЗ: упр. ${10 + (hash(topic) % 20)}–${30 + (hash(topic) % 20)}.\n\nДифференциация: сильным ученикам — задача повышенной сложности, ученикам с трудностями — карточки-подсказки.`);
    } else {
      if (!s) return;
      const g = [0, 1, 2, 3].map((i) => gradeOf(db, s.classId, "math", s.id, i)), avg = avgGrade(g);
      const body = tone === "praise" ? `Хочу поделиться хорошей новостью: ${s.first} показывает стабильные результаты (средний балл по математике ${avg.toFixed(1)}), посещаемость уроков ${s.lessonPct}%. Он(а) активно работает на уроках. Благодарим за поддержку дома.` : tone === "concern" ? `Хочу обсудить ${s.first}: в последнее время успеваемость стала ниже (средний балл ${avg.toFixed(1)}), посещаемость уроков ${s.lessonPct}%. Предлагаю встретиться или созвониться на этой неделе, чтобы вместе понять, чем можно помочь.` : `Информирую вас об итогах: средний балл ${s.first} по математике ${avg.toFixed(1)}, посещаемость ${s.lessonPct}%. По всем вопросам я на связи.`;
      tw.run(`Здравствуйте, ${s.guardians[0].name.split(" ")[1] ?? ""}!\n\n${body}\n\nС уважением, классный руководитель ${s.classId}`);
    }
  };
  const send = () => { if (!s) return; patch((d) => ({ ...d, notifications: [{ id: `N-${Date.now()}`, studentId: s.id, kind: "Сообщение администрации", channel: "telegram", date: TODAY, time: nowHM(), status: "pending", to: s.guardians[0]?.phone ?? "", text: tw.text }, ...d.notifications] })); toast("Письмо отправлено родителю в Telegram", "success", shortName(s)); };
  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      <Card className="h-fit space-y-4 p-5"><Tabs value={tab} onChange={(t) => { setTab(t); }} tabs={[{ value: "report", label: "Отчёт" }, { value: "plan", label: "План урока" }, { value: "letter", label: "Письмо" }]} />
        {tab === "report" && <Field label="Класс"><Select value={cls} onChange={(e) => setCls(e.target.value)}>{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></Field>}
        {tab === "plan" && <><Field label="Предмет"><Select value={subj} onChange={(e) => setSubj(e.target.value)}>{db.subjects.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field><Field label="Класс"><Select value={cls} onChange={(e) => setCls(e.target.value)}>{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></Field><Field label="Тема"><Input value={topic} onChange={(e) => setTopic(e.target.value)} /></Field></>}
        {tab === "letter" && <><Field label="Ученик"><Select value={sid} onChange={(e) => setSid(e.target.value)}>{db.students.slice(0, 60).map((a) => <option key={a.id} value={a.id}>{a.last} {a.first} · {a.classId}</option>)}</Select></Field><Field label="Тон"><Select value={tone} onChange={(e) => setTone(e.target.value)}><option value="praise">Похвала</option><option value="concern">Беспокойство</option><option value="neutral">Нейтрально</option></Select></Field></>}
        <Button variant="primary" icon={Sparkles} className="w-full" onClick={gen} disabled={tw.busy}>Сгенерировать черновик</Button></Card>
      <Card className="flex min-h-[420px] flex-col"><CardHeader title="Черновик" sub="Проверьте и отредактируйте перед использованием" action={<div className="flex gap-2"><Button size="sm" icon={ClipboardCopy} disabled={!tw.text} onClick={() => { navigator.clipboard?.writeText(tw.text); toast("Скопировано", "success"); }}>Копировать</Button>{tab === "letter" && <Button size="sm" variant="primary" icon={Send} disabled={!tw.text || tw.busy} onClick={send}>Отправить родителю</Button>}</div>} />
        <div className="flex-1 px-5 pb-5">{tw.text ? <Textarea value={tw.text} readOnly rows={18} className="h-full w-full resize-none font-sans leading-relaxed" /> : <div className="grid h-full place-items-center text-center text-sm text-ink3"><div><Sparkles className="mx-auto mb-2" />Нажмите «Сгенерировать», и помощник составит черновик по данным класса</div></div>}</div></Card>
    </div>
  );
}
