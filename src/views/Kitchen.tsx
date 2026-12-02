"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ChefHat, ClipboardList, Cookie, Coffee, HeartPulse, Minus, PackagePlus, Pencil, Plus, Soup, Sparkles, UserCheck, Users, UtensilsCrossed, XCircle } from "lucide-react";
import { useApp, mealEntitled } from "@/lib/store";
import { Avatar, Badge, Button, Card, CardHeader, CHART, Field, Input, Modal, PageHeader, Progress, Segmented, StatCard, Tabs, Textarea, tooltipStyle } from "@/components/ui";
import { addDays, fmtDate, num, TODAY, nowHM, DOW } from "@/lib/utils";
import { shortName } from "./Students";

const PER = { rice: 0.08, beef: 0.07, carrot: 0.07, onion: 0.02, oil: 0.012, milk: 0.2, kefir: 0.2, flour: 0.03 };

const EMPTY_MENU = { breakfast: "", lunch: "", snack: "", special: "" };
interface Need { name: string; unit: string; qty: number; stock: number }
/** Чистый расчёт потребности в продуктах: обеды (с доп. порциями) и завтраки/полдники полного плана. */
function computeNeeds(lunch: number, fullMeals: number, stock: { name: string; qty: number }[]): Need[] {
  const base: { name: string; unit: string; qty: number }[] = [
    { name: "Рис «Девзира»", unit: "кг", qty: lunch * PER.rice + fullMeals * 0.03 }, { name: "Говядина", unit: "кг", qty: lunch * PER.beef }, { name: "Морковь", unit: "кг", qty: lunch * PER.carrot }, { name: "Лук репчатый", unit: "кг", qty: lunch * PER.onion },
    { name: "Масло подсолнечное", unit: "л", qty: lunch * PER.oil }, { name: "Молоко 2.5%", unit: "л", qty: fullMeals * PER.milk }, { name: "Кефир", unit: "л", qty: fullMeals * PER.kefir }, { name: "Мука пшеничная", unit: "кг", qty: fullMeals * PER.flour },
  ];
  return base.map((r) => ({ ...r, qty: Math.round(r.qty * 10) / 10, stock: stock.find((x) => x.name === r.name)?.qty ?? 0 }));
}

export function KitchenPage() {
  const { db, stats, patch, toast, generateKitchenPlan, role } = useApp();
  const [day, setDay] = useState<"today" | "tomorrow">("today");
  const [tab, setTab] = useState("menu");
  const [plan, setPlan] = useState(false);
  const [editMenu, setEditMenu] = useState(false);
  const [usage, setUsage] = useState(false);
  const k = db.kitchen;
  const date = day === "today" ? TODAY : addDays(TODAY, 1);
  const menu = k.menu[date] ?? EMPTY_MENU;
  const menuMissing = !k.menu[date];
  const tomorrow = day === "tomorrow";

  const perClass = useMemo(() => db.classes.map((c) => {
    const st = db.students.filter((s) => s.classId === c.id);
    const plan = st.filter((s) => s.mealPlan !== "none" && !s.mealExempt && s.mealPaid && s.status === "active");
    const present = st.filter((s) => s.today.state !== "absent").length;
    const entitled = tomorrow ? Math.round(plan.length * 0.92) : st.filter(mealEntitled).length;
    return { id: c.id, total: st.length, present: tomorrow ? Math.round(st.length * 0.92) : present, entitled, prepared: tomorrow ? 0 : k.prepared[c.id] ?? 0, served: tomorrow ? 0 : k.served[c.id] ?? 0 };
  }), [db.classes, db.students, k.prepared, k.served, tomorrow]);
  const tot = perClass.reduce((a, c) => ({ total: a.total + c.total, present: a.present + c.present, entitled: a.entitled + c.entitled, prepared: a.prepared + c.prepared, served: a.served + c.served }), { total: 0, present: 0, entitled: 0, prepared: 0, served: 0 });

  const presentSt = db.students.filter((s) => s.today.state !== "absent");
  const noPlan = presentSt.filter((s) => s.mealPlan === "none").length;
  const unpaid = presentSt.filter((s) => s.mealPlan !== "none" && !s.mealPaid && !s.mealExempt).length;
  const exempt = presentSt.filter((s) => s.mealPlan !== "none" && s.mealExempt).length;
  const entitled = tomorrow ? tot.entitled : stats.entitled;
  const full = db.students.filter((s) => mealEntitled(s) && s.mealPlan === "full").length;
  const extra = k.extra;
  const stockList = k.stock;
  // Доп. порции (персонал, гости, резерв) добавляются к каждому приёму пищи.
  const portions = { breakfast: full + extra, lunch: entitled + extra, snack: full + extra };
  const needs = useMemo(() => computeNeeds(portions.lunch, portions.breakfast, stockList), [portions.lunch, portions.breakfast, stockList]);
  const approvedToday = k.planApprovedOn === TODAY;

  const special = db.students.filter((s) => (s.medical || s.diet) && /лактоз|орех|мёд|цитрус|яйц|глютен|диабет/i.test(s.medical)).sort((a, b) => Number(b.today.state !== "absent") - Number(a.today.state !== "absent"));

  const serveClass = (id: string, n: number) => patch((d) => ({ ...d, kitchen: { ...d.kitchen, served: { ...d.kitchen.served, [id]: Math.min(d.kitchen.prepared[id] ?? 0, (d.kitchen.served[id] ?? 0) + n) } } }));
  const setStock = (id: string, dq: number) => patch((d) => ({ ...d, kitchen: { ...d.kitchen, stock: d.kitchen.stock.map((s) => (s.id === id ? { ...s, qty: Math.max(0, s.qty + dq) } : s)) } }));
  const approve = () => {
    if (approvedToday) { toast("План на сегодня уже утверждён", "warn", "Продукты списаны ранее, повторного списания не будет"); setPlan(false); return; }
    const stamp = Date.now();
    patch((d) => {
      if (d.kitchen.planApprovedOn === TODAY) return d;
      const stock = d.kitchen.stock.map((s) => { const n = needs.find((x) => x.name === s.name); return n ? { ...s, qty: Math.max(0, Math.round((s.qty - n.qty) * 10) / 10) } : s; });
      const rows = needs.map((n, i) => ({ id: `US-${stamp}-${i}`, date: TODAY, item: n.name, qty: n.qty, unit: n.unit, note: "План кухни на сегодня" }));
      return { ...d, kitchen: { ...d.kitchen, stock, usage: [...rows, ...d.kitchen.usage], planApprovedOn: TODAY } };
    });
    toast("План утверждён, продукты списаны со склада", "success", `${portions.lunch} обедов, ${portions.breakfast} завтраков`);
    setPlan(false);
  };
  const lacks = needs.filter((n) => n.stock < n.qty);

  return (
    <>
      <PageHeader title="Кухня и питание" sub={<>{DOW[new Date(date + "T12:00:00").getDay()]}, {fmtDate(date)} · порции считаются по индивидуальным планам, а не по числу вошедших</>}
        actions={<><Segmented value={day} onChange={setDay} options={[{ value: "today", label: "Сегодня" }, { value: "tomorrow", label: "Завтра" }]} />
          <Button variant="primary" icon={Sparkles} onClick={() => { generateKitchenPlan(); setPlan(true); }}>Сформировать план кухни</Button></>} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 min-[1600px]:grid-cols-5">
        <StatCard label={tomorrow ? "Ожидается учеников" : "Ожидаемых учеников"} value={num(tomorrow ? tot.present : stats.total - stats.excusedAbs)} sub={tomorrow ? "прогноз по истории (92%)" : `${stats.total} всего − ${stats.excusedAbs} уваж. причина`} icon={Users} tone="brand" />
        <StatCard label="Вошли" value={tomorrow ? "—" : num(stats.present)} sub="проход через турникет" icon={UserCheck} tone="sky" delay={40} />
        <StatCard label="Количество порций" value={num(entitled)} sub="по планам и оплате" icon={UtensilsCrossed} tone="ok" delay={80} />
        <StatCard label="Дополнительные порции" value={<div className="flex items-center gap-2">{num(k.extra)}<span className="flex gap-1"><button aria-label="Меньше" className="grid h-6 w-6 place-items-center rounded-md bg-slate-100 hover:bg-slate-200" onClick={() => patch((d) => ({ ...d, kitchen: { ...d.kitchen, extra: Math.max(0, d.kitchen.extra - 1) } }))}><Minus size={12} /></button><button aria-label="Больше" className="grid h-6 w-6 place-items-center rounded-md bg-slate-100 hover:bg-slate-200" onClick={() => patch((d) => ({ ...d, kitchen: { ...d.kitchen, extra: d.kitchen.extra + 1 } }))}><Plus size={12} /></button></span></div>} sub="персонал, гости, резерв" icon={Plus} tone="warn" delay={120} />
        <StatCard label="Отменённые порции" value={tomorrow ? "—" : num(stats.cancelled)} sub="ученик отсутствует" icon={XCircle} tone="bad" delay={160} />
      </div>

      <Card className="mt-4 p-4">
        <p className="mb-3 text-sm font-semibold">Почему порций {entitled}, а не {stats.present}?</p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone="sky" className="!text-sm">Вошли: {stats.present}</Badge><span className="text-ink3">−</span><Badge tone="gray" className="!text-sm">нет плана питания: {noPlan}</Badge><span className="text-ink3">−</span>
          <Badge tone="warn" className="!text-sm">питание не оплачено: {unpaid}</Badge><span className="text-ink3">−</span><Badge tone="gray" className="!text-sm">освобождены: {exempt}</Badge><span className="text-ink3">=</span><Badge tone="ok" className="!text-sm">к приготовлению: {entitled}</Badge>
        </div>
      </Card>

      <Card className="mt-4 overflow-hidden">
        <CardHeader title="Порции по классам" sub={tomorrow ? "Прогноз на завтра" : k.planGeneratedAt ? `План сформирован в ${k.planGeneratedAt}` : "План ещё не сформирован"} action={!tomorrow && <Button size="sm" onClick={() => { perClass.forEach((c) => serveClass(c.id, c.prepared)); toast("Выдача отмечена для всех классов", "success"); }} disabled={!tot.prepared}>Выдать всем</Button>} />
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead className="bg-slate-50/70 text-xs text-ink2"><tr>{["Класс", "Всего учеников", "Пришли", "Положено порций", "Подготовлено", "Выдано", ""].map((h, i) => <th key={i} className={`px-4 py-2.5 font-medium ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead><tbody>
          {perClass.map((c) => (<tr key={c.id} className="border-t border-line2 hover:bg-slate-50/60"><td className="px-4 py-2"><Badge tone="brand">{c.id}</Badge></td><td className="tnum px-4 text-right">{c.total}</td><td className="tnum px-4 text-right">{c.present}</td><td className="tnum px-4 text-right font-semibold">{c.entitled}</td>
            <td className="tnum px-4 text-right">{c.prepared || <span className="text-ink3">—</span>}</td>
            <td className="px-4 text-right"><div className="ml-auto flex w-28 items-center justify-end gap-2"><Progress value={c.prepared ? (c.served / c.prepared) * 100 : 0} tone="ok" className="w-14" /><span className="tnum w-8 text-right">{c.served}</span></div></td>
            <td className="px-4 text-right">{!tomorrow && <Button size="sm" disabled={!c.prepared || c.served >= c.prepared} onClick={() => serveClass(c.id, 5)}>+5 выдано</Button>}</td></tr>))}
        </tbody><tfoot className="border-t-2 border-line bg-slate-50/70 font-semibold"><tr><td className="px-4 py-2.5">Итого</td><td className="tnum px-4 text-right">{tot.total}</td><td className="tnum px-4 text-right">{tot.present}</td><td className="tnum px-4 text-right">{tot.entitled}</td><td className="tnum px-4 text-right">{tot.prepared || "—"}</td><td className="tnum px-4 text-right">{tot.served}</td><td /></tr></tfoot></table></div>
      </Card>

      <Card className="mt-4"><div className="px-3"><Tabs value={tab} onChange={setTab} tabs={[{ value: "menu", label: "Меню", icon: Soup }, { value: "special", label: "Спецпитание и аллергии", icon: HeartPulse, count: special.length }, { value: "stock", label: "Склад продуктов", icon: PackagePlus }, { value: "usage", label: "Расход продуктов", icon: ClipboardList }, { value: "hist", label: "История питания", icon: ChefHat }]} /></div>
        <div className="p-5">
          {tab === "menu" && (<div><div className="mb-3 flex items-center justify-between"><p className="text-sm text-ink2">Меню на {fmtDate(date)}{menuMissing && <span className="ml-2 text-warn">— не составлено, нажмите «Изменить меню»</span>}</p>{role !== "parent" && <Button size="sm" icon={Pencil} onClick={() => setEditMenu(true)}>Изменить меню</Button>}</div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Завтрак", menu.breakfast, Coffee, portions.breakfast, "08:00"], ["Обед", menu.lunch, Soup, portions.lunch, "12:20"], ["Полдник", menu.snack, Cookie, portions.snack, "14:30"], ["Специальное питание", menu.special, HeartPulse, special.filter((s) => s.today.state !== "absent").length, "по запросу"]].map(([t, v, I, n, tm]) => { const Ic = I as typeof Coffee; return (
              <div key={String(t)} className="rounded-xl border border-line p-4"><div className="mb-2 flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-semibold"><span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand"><Ic size={14} /></span>{String(t)}</span><span className="tnum text-xs text-ink3">{String(tm)}</span></div><p className="text-sm text-ink2">{String(v) || <span className="text-ink3">Не задано</span>}</p><p className="mt-3 text-xs text-ink3">Порций: <b className="tnum text-ink">{String(n)}</b></p></div>); })}</div>
            <div className="mt-4"><p className="mb-2 text-xs font-medium text-ink3">Меню на неделю</p><div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">{Array.from({ length: 6 }, (_, i) => addDays(TODAY, i - 1)).filter((d) => k.menu[d]).map((d) => <div key={d} className={`rounded-lg border p-2.5 text-xs ${d === date ? "border-brand bg-brand-50" : "border-line"}`}><p className="font-semibold">{DOW[new Date(d + "T12:00:00").getDay()].slice(0, 2)} {d.slice(8)}.{d.slice(5, 7)}</p><p className="mt-1 line-clamp-2 text-ink2">{k.menu[d].lunch}</p></div>)}</div></div></div>)}
          {tab === "special" && (<div><p className="mb-3 text-sm text-ink2">Дети с аллергиями и диетами — повара видят это на планшете. Сегодняшние в школе отмечены.</p>
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{special.map((s) => <Link key={s.id} href={`/students/${s.id}`} className="flex items-center gap-3 rounded-xl border border-line p-3 hover:bg-slate-50"><Avatar name={shortName(s)} size={34} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{shortName(s)} <span className="text-ink3">· {s.classId}</span></p><p className="truncate text-xs text-bad">{s.medical}</p></div>{s.today.state !== "absent" ? <Badge tone="ok">В школе</Badge> : <Badge>Нет</Badge>}</Link>)}</div></div>)}
          {tab === "stock" && (<div><div className="mb-3 flex items-center justify-between"><p className="text-sm text-ink2">Остатки на складе. Красным — ниже минимального запаса.</p><span className="text-xs text-ink3">{k.stock.filter((s) => s.qty < s.min).length} позиций требуют закупки</span></div>
            <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><thead className="text-left text-xs text-ink3"><tr><th className="py-2">Продукт</th><th>Категория</th><th className="w-52">Запас</th><th className="text-right">Остаток</th><th className="text-right">Приход / расход</th></tr></thead><tbody>
              {k.stock.map((s) => { const low = s.qty < s.min; return <tr key={s.id} className="border-t border-line2"><td className="py-2.5 font-medium">{s.name}</td><td><Badge>{s.cat}</Badge></td><td><Progress value={(s.qty / (s.min * 3)) * 100} tone={low ? "bad" : s.qty < s.min * 1.5 ? "warn" : "ok"} /></td><td className={`tnum text-right font-semibold ${low ? "text-bad" : ""}`}>{s.qty} {s.unit}</td>
                <td className="text-right"><div className="inline-flex gap-1"><Button size="sm" icon={Minus} aria-label="Списать 10" onClick={() => setStock(s.id, -10)} /><Button size="sm" icon={Plus} aria-label="Приход 10" onClick={() => { setStock(s.id, 10); toast(`Приход: ${s.name} +10 ${s.unit}`, "success"); }} /></div></td></tr>; })}</tbody></table></div></div>)}
          {tab === "usage" && (<div><div className="mb-3 flex items-center justify-between"><p className="text-sm text-ink2">Журнал расхода продуктов</p><Button size="sm" icon={Plus} onClick={() => setUsage(true)}>Записать расход</Button></div>
            <table className="w-full text-sm"><thead className="text-left text-xs text-ink3"><tr><th className="py-2">Дата</th><th>Продукт</th><th className="text-right">Количество</th><th>Комментарий</th></tr></thead><tbody>{k.usage.slice(0, 14).map((u) => <tr key={u.id} className="border-t border-line2"><td className="py-2.5">{fmtDate(u.date)}</td><td className="font-medium">{u.item}</td><td className="tnum text-right">{u.qty} {u.unit}</td><td className="text-ink2">{u.note}</td></tr>)}</tbody></table></div>)}
          {tab === "hist" && (<div><div className="h-52"><ResponsiveContainer width="100%" height="100%"><AreaChart data={[...k.history.map((h) => ({ d: h.date.slice(8) + "." + h.date.slice(5, 7), p: h.portions, s: h.served })), { d: `${TODAY.slice(8, 10)}.${TODAY.slice(5, 7)}`, p: entitled, s: tot.served || entitled - 4 }]} margin={{ left: -14, right: 12 }}><CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="d" tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><YAxis domain={[200, 300]} tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><RTooltip contentStyle={tooltipStyle} /><Area dataKey="p" name="Порций" stroke={CHART.brand} fill={CHART.brand} fillOpacity={0.12} strokeWidth={2} /><Area dataKey="s" name="Выдано" stroke={CHART.ok} fill={CHART.ok} fillOpacity={0.12} strokeWidth={2} /></AreaChart></ResponsiveContainer></div>
            <table className="mt-3 w-full text-sm"><thead className="text-left text-xs text-ink3"><tr><th className="py-2">Дата</th><th className="text-right">Ожидалось</th><th className="text-right">Порций</th><th className="text-right">Выдано</th><th className="text-right">Доп.</th></tr></thead><tbody>{[...k.history].reverse().slice(0, 7).map((h) => <tr key={h.date} className="border-t border-line2"><td className="py-2">{fmtDate(h.date)}</td><td className="tnum text-right">{h.expected}</td><td className="tnum text-right">{h.portions}</td><td className="tnum text-right">{h.served}</td><td className="tnum text-right">{h.extra}</td></tr>)}</tbody></table></div>)}
        </div>
      </Card>

      <Modal open={plan} onClose={() => setPlan(false)} size="lg" title="План кухни на сегодня" sub={`Сформирован в ${k.planGeneratedAt ?? nowHM()} · ${fmtDate(TODAY)}`}
        footer={<><Button onClick={() => setPlan(false)}>Закрыть</Button><Button variant="primary" icon={ChefHat} onClick={approve} disabled={approvedToday}>{approvedToday ? "План на сегодня утверждён" : "Утвердить и списать продукты"}</Button></>}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Завтрак", portions.breakfast], ["Обед", portions.lunch], ["Полдник", portions.snack], ["Доп. порции", k.extra]].map(([a, b]) => <div key={String(a)} className="rounded-xl bg-brand-50 p-3 text-center"><p className="tnum text-2xl font-semibold text-brand">{String(b)}</p><p className="text-xs text-ink2">{String(a)}</p></div>)}</div>
        <p className="mb-2 mt-4 text-sm font-semibold">Необходимые продукты</p>
        <table className="w-full text-sm"><thead className="text-left text-xs text-ink3"><tr><th className="py-1.5">Продукт</th><th className="text-right">Нужно</th><th className="text-right">На складе</th><th className="text-right">Статус</th></tr></thead><tbody>{needs.map((n) => <tr key={n.name} className="border-t border-line2"><td className="py-2">{n.name}</td><td className="tnum text-right font-medium">{n.qty} {n.unit}</td><td className="tnum text-right">{n.stock} {n.unit}</td><td className="text-right">{n.stock >= n.qty ? <Badge tone="ok">Хватает</Badge> : <Badge tone="bad">Не хватает {Math.round((n.qty - n.stock) * 10) / 10}</Badge>}</td></tr>)}</tbody></table>
        {lacks.length > 0 && <p className="mt-3 flex items-center gap-2 rounded-lg bg-bad-50 px-3 py-2 text-sm text-bad"><AlertTriangle size={15} />Не хватает продуктов: {lacks.map((l) => l.name).join(", ")}. Нужна срочная закупка.</p>}
        <p className="mb-1 mt-4 text-sm font-semibold">Особое внимание</p><p className="text-sm text-ink2">{special.filter((s) => s.today.state !== "absent").length} детей с аллергиями и диетами сегодня в школе. Раздача по классам: {perClass.filter((c) => c.entitled).slice(0, 8).map((c) => `${c.id} — ${c.entitled}`).join(" · ")}…</p>
      </Modal>
      <MenuModal open={editMenu} onClose={() => setEditMenu(false)} date={date} />
      {db.kitchen.stock.length > 0 && <UsageModal open={usage} onClose={() => setUsage(false)} />}
    </>
  );
}

function MenuModal({ open, onClose, date }: { open: boolean; onClose: () => void; date: string }) {
  const { db, patch, toast } = useApp();
  const m = db.kitchen.menu[date] ?? EMPTY_MENU;
  const [v, setV] = useState(m);
  const [seen, setSeen] = useState("");
  if (open && seen !== date + open) { setSeen(date + open); setV(m); }
  return (
    <Modal open={open} onClose={onClose} title="Меню дня" sub={fmtDate(date)} footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" onClick={() => { patch((d) => ({ ...d, kitchen: { ...d.kitchen, menu: { ...d.kitchen.menu, [date]: v } } })); toast("Меню сохранено", "success"); onClose(); }}>Сохранить</Button></>}>
      <div className="space-y-3">{([["breakfast", "Завтрак"], ["lunch", "Обед"], ["snack", "Полдник"], ["special", "Специальное питание"]] as const).map(([k, l]) => <Field key={k} label={l}><Textarea rows={2} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>)}</div>
    </Modal>
  );
}
function UsageModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, patch, toast } = useApp();
  const [item, setItem] = useState(""), [qty, setQty] = useState(""), [note, setNote] = useState("");
  const cur = db.kitchen.stock.find((s) => s.id === item) ?? db.kitchen.stock[0];
  return (
    <Modal open={open} onClose={onClose} title="Записать расход продуктов" footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" onClick={() => { const q = Number(qty); if (!(q > 0)) { toast("Введите количество", "error"); return; } patch((d) => ({ ...d, kitchen: { ...d.kitchen, stock: d.kitchen.stock.map((s) => (s.id === cur.id ? { ...s, qty: Math.max(0, s.qty - q) } : s)), usage: [{ id: `US-${Date.now()}`, date: TODAY, item: cur.name, qty: q, unit: cur.unit, note: note || "Ручная запись" }, ...d.kitchen.usage] } })); toast("Расход записан", "success", `${cur.name}: −${q} ${cur.unit}`); setQty(""); setNote(""); onClose(); }}>Записать</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Продукт" className="sm:col-span-2"><select className="h-9 w-full rounded-lg border border-line bg-white px-3 text-sm" value={cur.id} onChange={(e) => setItem(e.target.value)}>{db.kitchen.stock.map((s) => <option key={s.id} value={s.id}>{s.name} (остаток {s.qty} {s.unit})</option>)}</select></Field><Field label={`Количество, ${cur.unit}`}><Input type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} /></Field><Field label="Комментарий"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Например: плов, обед" /></Field></div>
    </Modal>
  );
}
