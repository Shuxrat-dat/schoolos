"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ArrowRight, Ban, BellRing, Check, CheckCheck, Clock3, DoorOpen, History, LogIn, LogOut, Plus, Power, RefreshCw, ScanLine, Send, Settings2, ShieldAlert, Timer, Trash2, UserCheck, UserMinus, Users, Wifi, WifiOff } from "lucide-react";
import { useApp, LATE_AFTER, MANUAL_GATE } from "@/lib/store";
import type { AttStatus, Gate, PassEvent, Student } from "@/lib/types";
import { Avatar, Badge, Button, Card, CardHeader, CHART, Field, Input, Modal, PageHeader, Progress, Select, Segmented, StatCard, Tabs, tooltipStyle } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { fmtDate, num, TODAY, nowHM } from "@/lib/utils";
import { useMaps, shortName, PresenceBadge, primaryGuardian } from "./Students";
import { SLOT_TIMES } from "@/lib/seed";
import { myTeacherId } from "@/lib/app";

type Row = { e: PassEvent; s: Student };

function EventsTable({ pageSize = 10 }: { pageSize?: number }) {
  const { db } = useApp();
  const { stu, gate } = useMaps();
  const [type, setType] = useState("all"), [g, setG] = useState("all"), [tm, setTm] = useState("all"), [date, setDate] = useState(TODAY);
  const [hist, setHist] = useState<Student | null>(null);
  const rows = useMemo<Row[]>(() => db.events.filter((e) => {
    const hm = e.time.slice(0, 5);
    const inTime = tm === "all" || (tm === "early" ? hm < "08:00" : tm === "main" ? hm >= "08:00" && hm <= LATE_AFTER : tm === "late" ? hm > LATE_AFTER && e.type === "in" : hm >= "10:00");
    return (!date || e.date === date) && (type === "all" || e.type === type) && (g === "all" || e.gate === g) && inTime;
  }).map((e) => ({ e, s: stu.get(e.studentId)! })).filter((r) => r.s), [db.events, type, g, tm, date, stu]);
  const cols = useMemo<ColumnDef<Row>[]>(() => [
    { id: "ph", header: "Фото", enableSorting: false, cell: ({ row: { original: r } }) => <Avatar name={shortName(r.s)} size={34} /> },
    { id: "n", header: "ФИО", accessorFn: (r) => r.s.fullName, cell: ({ row: { original: r } }) => <span className="font-medium">{shortName(r.s)}</span> },
    { id: "c", header: "Класс", accessorFn: (r) => r.s.classId, cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { id: "t", header: "Событие", accessorFn: (r) => r.e.type, cell: ({ row: { original: r } }) => <Badge tone={r.e.type === "in" ? "ok" : "sky"}>{r.e.type === "in" ? <LogIn size={11} /> : <LogOut size={11} />}{r.e.type === "in" ? "Вход" : "Выход"}</Badge> },
    { id: "tm", header: "Время", accessorFn: (r) => `${r.e.date} ${r.e.time}`, cell: ({ row: { original: r } }) => <span className="tnum whitespace-nowrap">{r.e.date !== TODAY && <span className="mr-1 text-ink3">{fmtDate(r.e.date)}</span>}{r.e.time}</span>, sortingFn: "alphanumeric" },
    { id: "g", header: "Турникет", accessorFn: (r) => gate.get(r.e.gate)?.name, cell: ({ getValue }) => <span className="whitespace-nowrap">{String(getValue())}</span> },
    { id: "rf", header: "RFID ID", accessorFn: (r) => r.e.rfid, cell: ({ getValue }) => <span className="tnum font-mono text-xs text-ink2">{String(getValue())}</span> },
    { id: "nt", header: "Уведомление родителю", accessorFn: (r) => r.e.notify, cell: ({ row: { original: r } }) => { const k = r.e.notify; return <Badge tone={k === "failed" ? "bad" : k === "pending" ? "warn" : k === "sent" ? "sky" : "ok"} dot>{k === "delivered" ? "Telegram · доставлено" : k === "sms" ? "SMS · доставлено" : k === "sent" ? "Отправлено" : k === "pending" ? "В очереди" : "Не доставлено"}</Badge>; } },
    { id: "h", header: "", enableSorting: false, cell: ({ row: { original: r } }) => <Button size="sm" variant="ghost" icon={History} onClick={(ev) => { ev.stopPropagation(); setHist(r.s); }}>История</Button> },
  ], [gate]);
  return (
    <>
      <DataTable data={rows} columns={cols} pageSize={pageSize} initialSort={[{ id: "tm", desc: true }]} searchText={(r) => `${r.s.fullName} ${r.e.rfid} ${r.s.classId}`} searchPlaceholder="Поиск по ученику, классу, RFID…" onRowClick={(r) => setHist(r.s)}
        filters={<>
          <div className="w-40"><Input type="date" value={date} max={TODAY} onChange={(e) => setDate(e.target.value)} aria-label="Дата" title="Пусто — все дни" /></div>
          <div className="w-36"><Select value={tm} onChange={(e) => setTm(e.target.value)} aria-label="Время"><option value="all">Весь день</option><option value="early">До 08:00</option><option value="main">08:00–{LATE_AFTER}</option><option value="late">Опоздавшие (после {LATE_AFTER})</option><option value="day">После 10:00</option></Select></div>
          <div className="w-32"><Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Тип"><option value="all">Вход/выход</option><option value="in">Только вход</option><option value="out">Только выход</option></Select></div>
          <div className="w-44"><Select value={g} onChange={(e) => setG(e.target.value)} aria-label="Турникет"><option value="all">Все турникеты</option>{db.gates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}<option value={MANUAL_GATE.id}>{MANUAL_GATE.name}</option></Select></div>
        </>}
        exportName="zhurnal-prohodov" exportRow={(r) => ({ Дата: fmtDate(r.e.date), Время: r.e.time, ФИО: r.s.fullName, Класс: r.s.classId, Событие: r.e.type === "in" ? "Вход" : "Выход", Турникет: gate.get(r.e.gate)?.name ?? "", RFID: r.e.rfid, Уведомление: r.e.notify })} />
      <Modal open={!!hist} onClose={() => setHist(null)} title={hist ? `История проходов: ${shortName(hist)}` : ""} sub={hist ? `${hist.classId} · RFID ${hist.rfid}` : ""}>
        {hist && <ul className="divide-y divide-line2">{db.events.filter((e) => e.studentId === hist.id).slice(0, 60).map((e) => <li key={e.id} className="flex items-center gap-3 py-2.5"><Badge tone={e.type === "in" ? "ok" : "sky"}>{e.type === "in" ? "Вход" : "Выход"}</Badge><span className="tnum text-sm">{fmtDate(e.date)} {e.time}</span><span className="ml-auto text-sm text-ink2">{gate.get(e.gate)?.name}</span></li>)}</ul>}
      </Modal>
    </>
  );
}

/* ---------------- Turnstiles ---------------- */
export function TurnstilesPage() {
  const { db, stats, simulatePass, toggleGate, toast, role, patch } = useApp();
  const { stu } = useMaps();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Gate | null>(null);
  const [cred, setCred] = useState({ user: "admin", pass: "", has: false });
  const canSetup = ["superadmin", "director", "admin"].includes(role);
  const todayEvents = db.events.filter((e) => e.date === TODAY).length;
  const saveGate = (gt: Gate) => {
    const ip = (gt.ip ?? "").trim();
    if (ip && !/^(10|172\.(1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}(\.\d{1,3})?$/.test(ip)) { toast("Укажите IP-адрес локальной сети, например 192.168.1.64", "error"); return; }
    if (ip && db.gates.some((x) => x.id !== gt.id && x.ip === ip)) { toast("Этот IP уже указан у другого турникета", "error"); return; }
    const next = { ...gt, name: gt.name.trim() || "Турникет", ip: ip || undefined, model: ip ? gt.model || "Hikvision DS-K1T341CM" : gt.model };
    const oldIp = db.gates.find((x) => x.id === gt.id)?.ip;
    patch((d) => ({ ...d, gates: d.gates.some((x) => x.id === next.id) ? d.gates.map((x) => (x.id === next.id ? next : x)) : [...d.gates, next] }));
    setEdit(null); toast("Турникет сохранён", "success", next.name);
    // Логин/пароль для резервного опроса хранятся только на сервере.
    const moved = !!oldIp && oldIp !== ip;
    if (moved && (!ip || !cred.has)) fetch(`/api/hik/devices?ip=${encodeURIComponent(oldIp!)}`, { method: "DELETE" }).catch(() => {});
    if (ip && (cred.pass || (moved && cred.has))) {
      fetch("/api/hik/devices", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ip, user: cred.user, pass: cred.pass || undefined, oldIp: moved ? oldIp : undefined }) })
        .then(async (r) => { if (!r.ok) throw new Error(((await r.json()) as { error?: string }).error); return fetch(`/api/hik/devices?ip=${encodeURIComponent(ip)}`, { method: "POST" }); })
        .then((r) => r.json() as Promise<{ devices: DevicePub[] }>)
        .then((j) => { const dv = j.devices.find((x) => x.ip === ip); if (dv?.lastOk) toast("Резервный опрос подключён", "success", `${next.name}: получено событий ${dv.lastCount ?? 0}`); else toast("Терминал не опрашивается", "error", dv?.lastError ?? "Проверьте IP, логин и пароль"); })
        .catch((e: unknown) => toast("Не удалось сохранить доступ к терминалу", "error", e instanceof Error ? e.message : undefined));
    }
  };
  const openEdit = (gt: Gate) => {
    setEdit(gt); setCred({ user: "admin", pass: "", has: false });
    if (gt.ip) fetch("/api/hik/devices", { cache: "no-store" }).then((r) => r.json() as Promise<{ devices: DevicePub[] }>).then((j) => { const dv = j.devices.find((x) => x.ip === gt.ip); if (dv) setCred({ user: dv.user, pass: "", has: dv.hasPassword }); }).catch(() => {});
  };
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<Student | null>(null);
  const [last, setLast] = useState<{ s: Student; type: "in" | "out"; t: string } | null>(null);
  const matches = q.length >= 2 ? db.students.filter((s) => s.fullName.toLowerCase().includes(q.toLowerCase()) || s.rfid.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];
  const run = (s: Student) => {
    const r = simulatePass(s?.id);
    if (r) { setLast({ s: r.student, type: r.type, t: nowHM() }); setOpen(false); setQ(""); setPick(null); }
  };
  const lastStu = last ? stu.get(last.s.id) : null;
  return (
    <>
      <PageHeader title="Турникеты и контроль доступа" sub="Физическое присутствие учеников в школе в реальном времени"
        actions={<Button variant="primary" icon={ScanLine} onClick={() => setOpen(true)}>Ручная регистрация прохода</Button>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 min-[1600px]:grid-cols-5">
        <StatCard label="Сегодня вошли" value={num(stats.entries)} sub={`из ${stats.total} учеников`} icon={LogIn} tone="ok" />
        <StatCard label="Сейчас в школе" value={num(stats.inSchool)} sub={`${Math.round((stats.inSchool / stats.total) * 100)}% списочного состава`} icon={UserCheck} tone="brand" delay={40} />
        <StatCard label="Сегодня вышли" value={num(stats.exits)} sub="до окончания занятий" icon={LogOut} tone="sky" delay={80} />
        <StatCard label="Заблокированные карты" value={stats.blocked} sub="доступ запрещён" icon={Ban} tone="warn" delay={120} />
        <StatCard label="Ошибки оборудования" value={stats.gatesErr} sub={stats.gatesErr ? "требуется внимание" : "всё работает"} icon={AlertTriangle} tone={stats.gatesErr ? "bad" : "ok"} delay={160} />
      </div>

      {last && lastStu && (
        <Card className="anim-up mt-4 overflow-hidden border-brand/30">
          <div className="flex flex-wrap items-center gap-4 bg-brand-50/60 px-5 py-3">
            <Avatar name={shortName(lastStu)} size={40} />
            <div className="min-w-48 flex-1"><p className="font-semibold">{last.type === "in" ? "Вход" : "Выход"} зафиксирован: {shortName(lastStu)}</p><p className="text-xs text-ink2">{lastStu.classId} · {last.t} · RFID {lastStu.rfid}</p></div>
            <button onClick={() => setLast(null)} className="text-xs text-ink3 hover:text-ink">Скрыть</button>
          </div>
          <ol className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-6 [&>li]:bg-white [&>li]:p-4">
            {[
              ["Событие создано", `${last.type === "in" ? "Вход" : "Выход"} в ${last.t}`, ScanLine, "/turnstiles"],
              ["Журнал проходов", `Записей сегодня: ${todayEvents}`, History, "/access-log"],
              ["Главная", `Пришли: ${stats.present} · отсутствуют: ${stats.absent}`, UserCheck, "/"],
              ["Присутствие в школе", `Сейчас в школе: ${stats.inSchool}`, Users, "/turnstiles"],
              ["Кухня", `Положено порций: ${stats.entitled}`, DoorOpen, "/kitchen"],
              ["Родителю", "Уведомление отправлено", Send, "/telegram"],
            ].map(([t, s, I, href], i) => { const Ic = I as typeof Send; return (
              <li key={String(t)} className="relative"><Link href={String(href)} className="block"><span className="mb-2 grid h-7 w-7 place-items-center rounded-full bg-ok-50 text-ok"><Check size={14} strokeWidth={3} /></span><p className="text-[13px] font-medium">{i + 1}. {String(t)}</p><p className="mt-0.5 flex items-center gap-1 text-xs text-ink2"><Ic size={12} />{String(s)}</p></Link></li>); })}
          </ol>
        </Card>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {db.gates.map((g) => (
          <Card key={g.id} className="p-4">
            <div className="flex items-start justify-between"><span className={`grid h-10 w-10 place-items-center rounded-xl ${g.online ? "bg-ok-50 text-ok" : "bg-bad-50 text-bad"}`}>{g.online ? <Wifi size={18} /> : <WifiOff size={18} />}</span>
              <Badge tone={g.online ? "ok" : "bad"} dot className={g.online ? "" : ""}>{g.online ? "В сети" : "Не в сети"}</Badge></div>
            <p className="mt-3 font-semibold">{g.name}</p>
            <p className="text-xs text-ink3">{g.kind === "in" ? "Вход" : "Выход"} · {g.ip ? <span className="tnum">{g.ip}</span> : "без терминала"} · связь {g.lastPing}</p>
            <div className="mt-3 flex items-end justify-between gap-2"><div><p className="tnum text-2xl font-semibold">{g.today}</p><p className="text-xs text-ink3">проходов сегодня</p></div>
              <div className="flex gap-1.5">
                {canSetup && <Button size="sm" variant="ghost" icon={Settings2} onClick={() => openEdit(g)} aria-label={`Настроить ${g.name}`}>Настроить</Button>}
                {["superadmin", "director", "admin", "security"].includes(role) && (g.ip
                  ? <Button size="sm" icon={RefreshCw} onClick={() => toggleGate(g.id)}>Проверить связь</Button>
                  : <Button size="sm" icon={g.online ? Power : RefreshCw} onClick={() => { toggleGate(g.id); toast(g.online ? `${g.name}: отмечен как неисправный` : `${g.name}: отмечен как работающий`, g.online ? "warn" : "success"); }}>{g.online ? "Неисправен" : "Работает"}</Button>)}
              </div></div>
          </Card>))}
        {canSetup && <button onClick={() => openEdit({ id: `G-${Date.now()}`, name: "", kind: "in", online: false, firmware: "—", lastPing: "—", today: 0, ip: "" })} className="grid min-h-36 place-items-center rounded-2xl border-2 border-dashed border-line p-4 text-sm text-ink2 transition hover:border-brand hover:text-brand"><span className="flex items-center gap-2"><Plus size={16} />Добавить терминал</span></button>}
      </div>

      {canSetup && <HikSetupCard />}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit && db.gates.some((x) => x.id === edit.id) ? "Настройка турникета" : "Новый турникет"} sub="Терминал распознавания лиц Hikvision на турникете"
        footer={<>{edit && db.gates.some((x) => x.id === edit.id) && <Button variant="ghost" icon={Trash2} className="mr-auto text-bad" onClick={() => { const oldIp = db.gates.find((x) => x.id === edit.id)?.ip; if (oldIp) fetch(`/api/hik/devices?ip=${encodeURIComponent(oldIp)}`, { method: "DELETE" }).catch(() => {}); patch((d) => ({ ...d, gates: d.gates.filter((x) => x.id !== edit.id) })); toast("Турникет удалён", "info", edit.name); setEdit(null); }}>Удалить</Button>}<Button onClick={() => setEdit(null)}>Отмена</Button><Button variant="primary" icon={Check} onClick={() => edit && saveGate(edit)}>Сохранить</Button></>}>
        {edit && <div className="grid gap-3">
          <Field label="Название"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Например: Главный вход — вход" /></Field>
          <Field label="Направление прохода" hint="Все распознавания на этом терминале считаются входом или выходом"><Segmented value={edit.kind} onChange={(v) => setEdit({ ...edit, kind: v as Gate["kind"] })} options={[{ value: "in", label: "Вход в школу" }, { value: "out", label: "Выход из школы" }]} /></Field>
          <Field label="IP-адрес терминала" hint="Смотрите в меню терминала: Связь → Проводная сеть. Пусто — турникет без терминала"><Input value={edit.ip ?? ""} onChange={(e) => setEdit({ ...edit, ip: e.target.value })} placeholder="192.168.1.64" inputMode="decimal" /></Field>
          {!!edit.ip?.trim() && <div className="rounded-xl border border-line p-3">
            <p className="text-sm font-medium">Резервный опрос терминала</p>
            <p className="mb-3 mt-0.5 text-xs text-ink2">Раз в минуту сервер забирает журнал проходов из памяти терминала — проходы не теряются, даже если сервер был выключен. Логин и пароль хранятся только на сервере.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Логин терминала"><Input value={cred.user} onChange={(e) => setCred({ ...cred, user: e.target.value })} autoComplete="off" /></Field>
              <Field label="Пароль терминала" hint={cred.has ? "Сохранён. Оставьте пустым, чтобы не менять" : undefined}><Input type="password" value={cred.pass} onChange={(e) => setCred({ ...cred, pass: e.target.value })} autoComplete="new-password" placeholder={cred.has ? "••••••••" : ""} /></Field>
            </div>
          </div>}
        </div>}
      </Modal>

      <div className="mt-5"><div className="mb-2 flex items-center justify-between"><h2 className="text-[15px] font-semibold">Последние события</h2><Link href="/access-log" className="flex items-center gap-1 text-xs font-medium text-brand">Журнал проходов <ArrowRight size={12} /></Link></div><EventsTable /></div>

      <Modal open={open} onClose={() => setOpen(false)} title="Ручная регистрация прохода" sub="Если карта забыта или не считалась. Ученик вне школы — регистрируется вход, в школе — выход."
        footer={<><Button onClick={() => setOpen(false)}>Отмена</Button><Button variant="primary" icon={ScanLine} disabled={!pick} onClick={() => pick && run(pick)}>Зарегистрировать</Button></>}>
        {/* Enter (в т.ч. от сканера карт) регистрирует проход: выбранный ученик, точное совпадение RFID или единственный найденный */}
        <form onSubmit={(e) => {
          e.preventDefault();
          const exact = db.students.find((x) => x.rfid.toLowerCase() === q.trim().toLowerCase());
          const target = pick ?? exact ?? (matches.length === 1 ? matches[0] : undefined);
          if (target) run(target); else toast(matches.length > 1 ? "Найдено несколько учеников — выберите одного" : "Карта или ученик не найдены", "error", q.trim());
        }}>
          <Field label="Ученик или RFID"><Input value={q} onChange={(e) => { setQ(e.target.value); setPick(null); }} placeholder="Фамилия или номер карты (RF-…)" autoFocus autoComplete="off" /></Field>
          <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
        </form>
        <div className="mt-3 space-y-1">{matches.map((s) => <button key={s.id} onClick={() => { setPick(s); setQ(shortName(s)); }} className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left ${pick?.id === s.id ? "border-brand bg-brand-50" : "border-line hover:bg-slate-50"}`}><Avatar name={shortName(s)} size={30} /><div className="flex-1"><p className="text-sm font-medium">{s.fullName}</p><p className="text-xs text-ink3">{s.classId} · {s.rfid}</p></div>{s.blocked ? <Badge tone="bad">Заблокирована</Badge> : <PresenceBadge s={s} />}</button>)}</div>
        {!matches.length && <p className="mt-4 text-xs text-ink3">Введите не меньше двух букв фамилии или номер карты.</p>}
        {role === "security" && <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-warn-50 px-3 py-2 text-xs text-warn"><ShieldAlert size={13} />Заблокированные карты будут отклонены с предупреждением.</p>}
      </Modal>
    </>
  );
}

/* ---------------- Подключение терминалов Hikvision ---------------- */
type HikStats = { last: number; devices: { ip: string; lastSeen: string; events: number; rejected: number }[] };
/** Настройка резервного опроса терминала с сервера (без пароля). */
type DevicePub = { ip: string; user: string; enabled: boolean; hasPassword: boolean; lastPoll?: string; lastOk?: boolean; lastError?: string; lastCount?: number; lastTime?: string };
function HikSetupCard() {
  const { db, toast } = useApp();
  const [st, setSt] = useState<HikStats | null>(null);
  const [polls, setPolls] = useState<DevicePub[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  const load = () => Promise.all([
    fetch("/api/hik/events?stats=1", { cache: "no-store" }).then((r) => r.json() as Promise<HikStats>),
    fetch("/api/hik/devices", { cache: "no-store" }).then((r) => r.json() as Promise<{ devices: DevicePub[] }>),
  ]).then(([a, b]) => { setSt(a); setPolls(b.devices); setErr(false); }).catch(() => setErr(true));
  const pollNow = () => { setBusy(true); fetch("/api/hik/devices", { method: "POST" }).then((r) => r.json() as Promise<{ devices: DevicePub[] }>).then((j) => { setPolls(j.devices); const bad = j.devices.filter((x) => x.lastOk === false); toast(bad.length ? `Опрос: ошибок ${bad.length}` : "Журналы терминалов получены", bad.length ? "warn" : "success"); return load(); }).catch(() => toast("Сервер приложения недоступен", "error")).finally(() => setBusy(false)); };
  const local = /localhost|127\.0\.0\.1/.test(origin);
  const url = `${origin}/api/hik/event`;
  const gateByIp = new Map(db.gates.filter((g) => g.ip).map((g) => [g.ip!, g]));
  return (
    <Card className="mt-4">
      <CardHeader title="Подключение терминалов Hikvision" sub="DS-K1T341CM и другие терминалы распознавания лиц с протоколом ISAPI" action={<Button size="sm" icon={RefreshCw} onClick={load}>Проверить приём</Button>} />
      <div className="grid gap-5 px-5 pb-5 lg:grid-cols-2">
        <ol className="list-decimal space-y-2 pl-4 text-sm text-ink2">
          <li>Откройте веб-интерфейс терминала в браузере по его IP-адресу и войдите под администратором.</li>
          <li><b className="text-ink">Конфигурация → Сеть → Расширенные → HTTP Listening</b> (Прослушивание HTTP): включите и укажите адрес этого сервера:
            <code className="mt-1.5 block break-all rounded-lg bg-slate-100 px-3 py-2 text-xs text-ink">{url}</code>
            {local && <span className="mt-1 block text-xs text-warn">Сейчас приложение открыто через localhost. В терминале укажите IP компьютера-сервера в сети школы, например http://192.168.1.10:3000/api/hik/event</span>}</li>
          <li>Добавьте терминал на этой странице («Добавить терминал»), укажите его IP и направление: вход или выход.</li>
          <li>В терминале у каждого ученика в поле <b className="text-ink">Employee No.</b> должен стоять номер, указанный в карточке ученика в поле «ID в терминале» (или его ID в системе).</li>
          <li>Пройдите через турникет — проход появится в журнале в течение 3 секунд.</li>
        </ol>
        <div>
          <p className="mb-2 text-sm font-medium">Терминалы, от которых сервер получал события</p>
          {err && <p className="rounded-lg bg-bad-50 px-3 py-2 text-xs text-bad">Сервер приложения не отвечает. Запустите приложение на школьном компьютере командой npm run start.</p>}
          {!st && !err && <p className="text-xs text-ink3">Нажмите «Проверить приём».</p>}
          {st && (st.devices.length ? <ul className="divide-y divide-line2 text-sm">{st.devices.map((d) => { const gt = gateByIp.get(d.ip); return (
            <li key={d.ip} className="flex items-center gap-3 py-2"><Wifi size={14} className="text-ok" /><div className="min-w-0 flex-1"><p className="font-medium">{gt?.name ?? `Не настроен: ${d.ip}`}</p><p className="text-xs text-ink3"><span className="tnum">{d.ip}</span> · последнее событие {new Date(d.lastSeen).toLocaleString("ru-RU")}</p></div><span className="tnum text-xs text-ink2">{d.events} прох. · {d.rejected} откл.</span></li>); })}</ul>
            : <p className="rounded-lg bg-warn-50 px-3 py-2 text-xs text-warn">Сервер ещё не получил ни одного события. Проверьте адрес в настройке HTTP Listening и что терминал и сервер в одной сети.</p>)}
          {st && <div className="mt-4">
            <div className="mb-2 flex items-center justify-between gap-2"><p className="text-sm font-medium">Резервный опрос (раз в минуту)</p><Button size="sm" icon={RefreshCw} disabled={busy || !polls.length} onClick={pollNow}>{busy ? "Опрашиваю…" : "Опросить сейчас"}</Button></div>
            {polls.length ? <ul className="divide-y divide-line2 text-sm">{polls.map((d) => (
              <li key={d.ip} className="flex items-center gap-3 py-2">{d.lastOk === false ? <WifiOff size={14} className="text-bad" /> : <Wifi size={14} className={d.lastOk ? "text-ok" : "text-ink3"} />}<div className="min-w-0 flex-1"><p className="font-medium">{gateByIp.get(d.ip)?.name ?? d.ip}</p><p className={`text-xs ${d.lastOk === false ? "text-bad" : "text-ink3"}`}>{d.lastOk === false ? d.lastError : d.lastPoll ? `Опрошен ${new Date(d.lastPoll).toLocaleTimeString("ru-RU")} · событий в последнем опросе: ${d.lastCount ?? 0}` : "Ещё не опрашивался"}</p></div></li>))}</ul>
              : <p className="text-xs text-ink3">Не настроен. Откройте «Настроить» у турникета и введите логин и пароль терминала.</p>}
          </div>}
        </div>
      </div>
    </Card>
  );
}

/* ---------------- Access log ---------------- */
export function AccessLogPage() {
  const { db, stats } = useApp();
  const todayEv = useMemo(() => db.events.filter((e) => e.date === TODAY), [db.events]);
  const hours = useMemo(() => { const m: Record<string, { h: string; in: number; out: number }> = {}; for (let h = 7; h <= 18; h++) m[h] = { h: `${String(h).padStart(2, "0")}:00`, in: 0, out: 0 }; todayEv.forEach((e) => { const h = parseInt(e.time.slice(0, 2)); if (m[h]) m[h][e.type]++; }); return Object.values(m); }, [todayEv]);
  const failed = todayEv.filter((e) => e.notify === "failed").length;
  return (
    <>
      <PageHeader title="Журнал проходов" sub={`Все события турникетов за ${fmtDate(TODAY)}`} actions={<Link href="/turnstiles"><Button icon={ScanLine}>К турникетам</Button></Link>} />
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2"><CardHeader title="Проходы по часам" sub="Входы и выходы за сегодня" />
          <div className="h-56 px-2 pb-3"><ResponsiveContainer width="100%" height="100%"><BarChart data={hours} margin={{ left: -14, right: 12 }}><CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="h" tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} /><RTooltip contentStyle={tooltipStyle} cursor={{ fill: "#f1f5f9" }} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="in" name="Вход" fill={CHART.brand} radius={[4, 4, 0, 0]} maxBarSize={26} /><Bar dataKey="out" name="Выход" fill={CHART.sky} radius={[4, 4, 0, 0]} maxBarSize={26} /></BarChart></ResponsiveContainer></div></Card>
        <Card className="p-5"><p className="text-sm font-semibold">Итоги дня</p><dl className="mt-3 space-y-3 text-sm">{[["Всего событий", num(todayEv.length)], ["Входов", num(stats.entries)], ["Выходов", num(stats.exits)], [`Опоздали (после ${LATE_AFTER})`, num(stats.late)], ["Ошибки уведомлений", String(failed)]].map(([k, v]) => <div key={k} className="flex justify-between border-b border-line2 pb-2"><dt className="text-ink2">{k}</dt><dd className="tnum font-semibold">{v}</dd></div>)}</dl></Card>
      </div>
      <EventsTable pageSize={15} />
    </>
  );
}

/* ---------------- Lesson attendance ---------------- */
const ATT: { v: AttStatus; label: string; tone: string; short: string }[] = [
  { v: "present", label: "Присутствует", tone: "bg-ok text-white", short: "П" }, { v: "absent", label: "Отсутствует", tone: "bg-bad text-white", short: "Н" },
  { v: "late", label: "Опоздал", tone: "bg-warn text-white", short: "О" }, { v: "excused", label: "Уважительная причина", tone: "bg-slate-500 text-white", short: "У" },
];
export function AttendancePage() {
  const { db, saveAttendance, toast, role } = useApp();
  const { sub: subMap } = useMaps();
  const myClasses = role === "teacher" ? [...new Set(db.schedule.filter((x) => x.teacherId === myTeacherId()).map((x) => x.classId))] : db.classes.map((c) => c.id);
  const [date, setDate] = useState(TODAY);
  const [cls, setCls] = useState(myClasses[0] ?? db.classes[0]?.id ?? "");
  const subjects = useMemo(() => [...new Set(db.schedule.filter((x) => x.classId === cls).map((x) => x.subjectId))], [db.schedule, cls]);
  const [subj, setSubj] = useState("");
  const subjectId = subjects.includes(subj) ? subj : subjects[0];
  const teacherDefault = db.schedule.find((x) => x.classId === cls && x.subjectId === subjectId)?.teacherId ?? (db.teachers[0]?.id ?? "");
  const [teacher, setTeacher] = useState("");
  const teacherId = teacher && db.teachers.some((t) => t.id === teacher) ? teacher : teacherDefault;
  const key = `${date}|${cls}|${subjectId}`;
  const students = useMemo(() => db.students.filter((s) => s.classId === cls), [db.students, cls]);
  const [draft, setDraft] = useState<{ key: string; map: Record<string, AttStatus | undefined> } | null>(null);
  const map = (draft?.key === key ? draft.map : db.att[key]) ?? {};
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<AttStatus>("present");
  const set = (m: Record<string, AttStatus | undefined>) => setDraft({ key, map: m });
  const counts = ATT.map((a) => ({ ...a, n: students.filter((s) => map[s.id] === a.v).length }));
  const marked = students.filter((s) => map[s.id]).length;
  const dirty = draft?.key === key;
  const logs = db.attLog.filter((l) => l.classId === cls).slice(0, 6);
  const pct = students.length ? Math.round(students.reduce((a, s) => a + s.lessonPct, 0) / students.length) : 0;

  return (
    <>
      <PageHeader title="Посещаемость уроков" sub="Отмечает учитель на уроке. Не связана с проходом через турникет — это отдельный показатель."
        actions={<><Button icon={CheckCheck} onClick={() => { const m: Record<string, AttStatus> = {}; students.forEach((s) => (m[s.id] = "present")); set(m); toast("Все отмечены присутствующими", "info"); }}>Отметить всех присутствующими</Button>
          <Button variant="primary" icon={Check} disabled={!marked} onClick={() => { saveAttendance(key, map as Record<string, AttStatus>, { classId: cls, subjectId, text: `Сохранено: ${counts.map((c) => `${c.short}=${c.n}`).join(", ")}` }); setDraft(null); toast("Посещаемость сохранена", "success", `${cls} · ${subMap.get(subjectId)?.name} · ${marked} из ${students.length}`); }}>Сохранить{dirty ? " *" : ""}</Button></>} />
      <Card className="mb-4 p-4"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Дата"><Input type="date" value={date} max={TODAY} onChange={(e) => setDate(e.target.value || TODAY)} /></Field>
        <Field label="Класс"><Select value={cls} onChange={(e) => { setCls(e.target.value); setSel(new Set()); }}>{myClasses.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="Предмет"><Select value={subjectId} onChange={(e) => setSubj(e.target.value)}>{subjects.map((s) => <option key={s} value={s}>{subMap.get(s)?.name}</option>)}</Select></Field>
        <Field label="Учитель"><Select value={teacherId} onChange={(e) => setTeacher(e.target.value)} disabled={role === "teacher"}>{db.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
      </div></Card>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 min-[1600px]:grid-cols-5">
        {counts.map((c) => <Card key={c.v} className="flex items-center gap-3 p-3.5"><span className={`grid h-9 w-9 place-items-center rounded-lg text-sm font-semibold ${c.tone}`}>{c.short}</span><div><p className="tnum text-lg font-semibold leading-none">{c.n}</p><p className="mt-1 text-[11px] text-ink3">{c.label}</p></div></Card>)}
        <Card className="col-span-2 flex items-center gap-3 p-3.5 lg:col-span-1"><div className="flex-1"><p className="text-[11px] text-ink3">Отмечено</p><p className="tnum text-lg font-semibold leading-none">{marked}/{students.length}</p><Progress value={(marked / Math.max(1, students.length)) * 100} className="mt-2" /></div></Card>
      </div>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3"><span className="text-sm text-ink2">{sel.size ? `Выбрано: ${sel.size}` : "Выберите учеников для массового изменения"}</span>
          <div className="ml-auto flex items-center gap-2"><div className="w-48"><Select value={bulk} onChange={(e) => setBulk(e.target.value as AttStatus)} aria-label="Статус">{ATT.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}</Select></div><Button disabled={!sel.size} onClick={() => { const m = { ...map }; sel.forEach((id) => (m[id] = bulk)); set(m); setSel(new Set()); toast(`Статус изменён у ${sel.size} учеников`, "info"); }}>Применить к выбранным</Button></div></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead className="bg-slate-50/70 text-xs text-ink2"><tr><th className="w-10 px-4 py-2.5"><input type="checkbox" aria-label="Выбрать всех" className="accent-[var(--brand)]" checked={sel.size === students.length && students.length > 0} onChange={(e) => setSel(e.target.checked ? new Set(students.map((s) => s.id)) : new Set())} /></th><th className="px-2 py-2.5 text-left font-medium">Ученик</th><th className="px-2 text-left font-medium">В школе (турникет)</th><th className="px-2 text-left font-medium">Статус на уроке</th><th className="px-2 text-right font-medium">% посещ. уроков</th></tr></thead>
          <tbody>{students.map((s, i) => (
            <tr key={s.id} className="border-t border-line2 hover:bg-slate-50/60">
              <td className="px-4 py-2"><input type="checkbox" aria-label={`Выбрать ${shortName(s)}`} className="accent-[var(--brand)]" checked={sel.has(s.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(s.id); else n.delete(s.id); setSel(n); }} /></td>
              <td className="px-2 py-2"><div className="flex items-center gap-3"><span className="tnum w-5 text-xs text-ink3">{i + 1}</span><Avatar name={shortName(s)} size={30} /><span className="font-medium">{s.fullName}</span></div></td>
              <td className="px-2"><PresenceBadge s={s} /></td>
              <td className="px-2"><div className="flex gap-1">{ATT.map((a) => <button key={a.v} title={a.label} aria-label={a.label} aria-pressed={map[s.id] === a.v} onClick={() => set({ ...map, [s.id]: a.v })} className={`h-8 min-w-8 rounded-lg px-2 text-xs font-semibold transition active:scale-95 ${map[s.id] === a.v ? a.tone : "bg-slate-100 text-ink3 hover:bg-slate-200"}`}>{a.short}</button>)}</div></td>
              <td className="px-2 text-right"><span className={`tnum font-medium ${s.lessonPct < 85 ? "text-warn" : ""}`}>{s.lessonPct}%</span></td>
            </tr>))}</tbody></table></div>
        <div className="border-t border-line px-4 py-2.5 text-xs text-ink2">Средняя посещаемость класса: <b>{pct}%</b> · {SLOT_TIMES[0]}–{SLOT_TIMES[5]}</div>
      </Card>
      <Card className="mt-4"><CardHeader title="История изменений" sub={`Класс ${cls}`} />
        <ul className="divide-y divide-line2 px-5 pb-3">{logs.length ? logs.map((l) => <li key={l.id} className="flex items-start gap-3 py-2.5 text-sm"><History size={15} className="mt-0.5 text-ink3" /><div className="flex-1"><p>{l.text}</p><p className="text-xs text-ink3">{l.user} · {subMap.get(l.subjectId)?.name}</p></div><span className="tnum text-xs text-ink3">{fmtDate(l.date)} {l.time}</span></li>) : <li className="py-4 text-sm text-ink3">Изменений пока нет</li>}</ul></Card>
    </>
  );
}

/* ---------------- Late / absent ---------------- */
export function LateAbsencePage() {
  const { db, stats, upsert, toast, patch } = useApp();
  const [tab, setTab] = useState("late");
  const [fc, setFc] = useState("all");
  const late = db.students.filter((s) => s.today.late && s.today.state !== "absent" && (fc === "all" || s.classId === fc)).sort((a, b) => (b.today.inAt ?? "").localeCompare(a.today.inAt ?? ""));
  const absent = db.students.filter((s) => s.today.state === "absent" && (fc === "all" || s.classId === fc));
  const notify = (s: Student, kind: string, text: string) => patch((d) => ({ ...d, notifications: [{ id: `N-${Date.now()}${s.id}`, studentId: s.id, kind, channel: "telegram", date: TODAY, time: nowHM(), status: "pending", to: primaryGuardian(s).phone, text }, ...d.notifications] }));
  const lateCols: ColumnDef<Student>[] = [
    { id: "n", header: "Ученик", accessorFn: (s) => s.fullName, cell: ({ row: { original: s } }) => <Link href={`/students/${s.id}`} className="flex items-center gap-3"><Avatar name={shortName(s)} size={32} /><span className="font-medium">{shortName(s)}</span></Link> },
    { accessorKey: "classId", header: "Класс", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { id: "t", header: "Время входа", accessorFn: (s) => s.today.inAt, cell: ({ getValue }) => <span className="tnum font-medium text-warn">{String(getValue())}</span> },
    { id: "m", header: "Опоздание", accessorFn: (s) => s.today.inAt, cell: ({ row: { original: s } }) => { const [h, m] = (s.today.inAt ?? "08:30").split(":").map(Number); return <span className="tnum">{Math.max(0, h * 60 + m - 510)} мин</span>; } },
    { id: "p", header: "Родитель", accessorFn: (s) => primaryGuardian(s).name, cell: ({ row: { original: s } }) => <span className="text-ink2">{primaryGuardian(s).phone}</span> },
    { id: "a", header: "", enableSorting: false, cell: ({ row: { original: s } }) => <Button size="sm" icon={BellRing} onClick={() => { notify(s, "Опоздание", `Ваш ребёнок ${shortName(s)} опоздал на занятия. Время входа: ${s.today.inAt}`); toast("Родитель уведомлён", "success", shortName(s)); }}>Уведомить</Button> },
  ];
  const absCols: ColumnDef<Student>[] = [
    { id: "n", header: "Ученик", accessorFn: (s) => s.fullName, cell: ({ row: { original: s } }) => <Link href={`/students/${s.id}`} className="flex items-center gap-3"><Avatar name={shortName(s)} size={32} /><span className="font-medium">{shortName(s)}</span></Link> },
    { accessorKey: "classId", header: "Класс", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { id: "r", header: "Причина", accessorFn: (s) => (s.today.excused ? 1 : 0), cell: ({ row: { original: s } }) => <Badge tone={s.today.excused ? "gray" : "warn"} dot>{s.today.excused ? "Уважительная" : "Не выяснена"}</Badge> },
    { id: "p", header: "Родитель", accessorFn: (s) => primaryGuardian(s).name, cell: ({ row: { original: s } }) => <div><p>{primaryGuardian(s).name}</p><p className="tnum text-xs text-ink3">{primaryGuardian(s).phone}</p></div> },
    { id: "a", header: "", enableSorting: false, cell: ({ row: { original: s } }) => <div className="flex gap-1.5"><Button size="sm" onClick={() => { upsert("students", { ...s, today: { ...s.today, excused: !s.today.excused } }); toast(s.today.excused ? "Причина снята" : "Отмечено: уважительная причина", "info", shortName(s)); }}>{s.today.excused ? "Снять" : "Уважительная"}</Button><Button size="sm" icon={BellRing} onClick={() => { notify(s, "Отсутствие", `Ваш ребёнок ${shortName(s)} отсутствует на занятиях сегодня.`); toast("Родитель уведомлён", "success", shortName(s)); }}>Уведомить</Button></div> },
  ];
  return (
    <>
      <PageHeader title="Опоздания и отсутствия" sub="По данным турникетов за сегодня" actions={<Button icon={BellRing} onClick={() => { absent.filter((s) => !s.today.excused).forEach((s) => notify(s, "Отсутствие", `Ваш ребёнок ${shortName(s)} отсутствует на занятиях сегодня.`)); toast(`Отправлено ${absent.filter((s) => !s.today.excused).length} уведомлений`, "success"); }}>Уведомить всех родителей</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Опоздали" value={stats.late} sub={`вход после ${LATE_AFTER}`} icon={Timer} tone="warn" /><StatCard label="Отсутствуют" value={stats.absent} sub={`${((stats.absent / stats.total) * 100).toFixed(1)}% учеников`} icon={UserMinus} tone="bad" delay={40} />
        <StatCard label="Уважительная причина" value={stats.excusedAbs} sub="подтверждено" icon={Check} tone="sky" delay={80} /><StatCard label="Без объяснения" value={stats.absent - stats.excusedAbs} sub="нужно связаться" icon={Clock3} tone="warn" delay={120} />
      </div>
      <div className="mb-3 flex items-center justify-between gap-3"><Segmented value={tab} onChange={setTab} options={[{ value: "late", label: `Опоздания (${late.length})` }, { value: "abs", label: `Отсутствия (${absent.length})` }]} /><div className="w-32"><Select value={fc} onChange={(e) => setFc(e.target.value)} aria-label="Класс"><option value="all">Все классы</option>{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></div></div>
      {tab === "late" ? <DataTable data={late} columns={lateCols} searchText={(s) => s.fullName} pageSize={10} exportName="opozdaniya" exportRow={(s) => ({ ФИО: s.fullName, Класс: s.classId, Вход: s.today.inAt ?? "" })} /> : <DataTable data={absent} columns={absCols} searchText={(s) => s.fullName} pageSize={10} exportName="otsutstviya" exportRow={(s) => ({ ФИО: s.fullName, Класс: s.classId, Причина: s.today.excused ? "уважительная" : "не выяснена" })} />}
      <span className="hidden">{Tabs.name}</span>
    </>
  );
}
