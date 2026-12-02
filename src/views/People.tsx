"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, BookOpen, KeyRound, Plus, School, Send, Trash2, UserPlus, Users } from "lucide-react";
import { useApp, remaining, passwordProblem } from "@/lib/store";
import type { AppUser, Room, SchoolClass, Staff, Student, Subject, Teacher, Role } from "@/lib/types";
import { Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, PayBadge, Progress, Select, StatCard, Tabs } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { CrudPage, FormModal, type FieldDef } from "@/components/CrudPage";
import { ACCESS, ALL_ITEMS, NAV, ROLES } from "@/lib/app";
import { fmtDate, num, uzs, TODAY } from "@/lib/utils";
import { useMaps, primaryGuardian, shortName, PresenceBadge } from "./Students";
import { ScheduleGrid } from "./Learning";

const nextId = (prefix: string, arr: { id: string }[]) => `${prefix}-${String(Math.max(0, ...arr.map((x) => parseInt(x.id.split("-").pop() ?? "0") || 0)) + 1).padStart(2, "0")}`;

/* ---------------- Parents ---------------- */
export function ParentsPage() {
  const { db, upsert, toast, patch, role } = useApp();
  const router = useRouter();
  const [add, setAdd] = useState(false);
  const rows = useMemo(() => db.students.flatMap((s) => s.guardians.map((g) => ({ g, s }))), [db.students]);
  const tg = rows.filter((r) => r.g.telegram).length;
  const cols = useMemo<ColumnDef<{ g: Student["guardians"][number]; s: Student }>[]>(() => [
    { id: "name", header: "ФИО", accessorFn: (r) => r.g.name, cell: ({ row: { original: r } }) => <div className="flex items-center gap-3"><Avatar name={r.g.name} size={32} /><div><p className="font-medium">{r.g.name}</p><p className="text-xs text-ink3">{r.g.relation}</p></div></div> },
    { id: "phone", header: "Телефон", accessorFn: (r) => r.g.phone, cell: ({ getValue }) => <span className="tnum whitespace-nowrap">{String(getValue())}</span> },
    { id: "child", header: "Ребёнок", accessorFn: (r) => r.s.fullName, cell: ({ row: { original: r } }) => <Link href={`/students/${r.s.id}`} onClick={(e) => e.stopPropagation()} className="text-brand hover:underline">{shortName(r.s)}</Link> },
    { id: "cls", header: "Класс", accessorFn: (r) => r.s.classId, cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { id: "tg", header: "Канал", accessorFn: (r) => (r.g.telegram ? 1 : 0), cell: ({ row: { original: r } }) => <Badge tone={r.g.telegram ? "ok" : "gray"} dot>{r.g.telegram ? "Telegram" : "Только SMS"}</Badge> },
    { id: "pr", header: "Статус", accessorFn: (r) => (r.g.primary ? 1 : 0), cell: ({ row: { original: r } }) => (r.g.primary ? <Badge tone="brand">Основной</Badge> : <span className="text-xs text-ink3">Дополнительный</span>) },
    { id: "a", header: "", enableSorting: false, cell: ({ row: { original: r } }) => <div className="flex justify-end" onClick={(e) => e.stopPropagation()}><Button size="sm" icon={Send} onClick={() => { patch((d) => ({ ...d, notifications: [{ id: `N-${Date.now()}`, studentId: r.s.id, kind: "Сообщение администрации", channel: r.g.telegram ? "telegram" : "sms", date: TODAY, time: "12:00", status: "pending", to: r.g.phone, text: "Тестовое сообщение от школы" }, ...d.notifications] })); toast("Тестовое сообщение отправлено", "success", r.g.name); }}>Тест</Button></div> },
  ], [patch, toast]);
  const fields: FieldDef[] = [
    { name: "studentId", label: "Ребёнок", type: "select", required: true, full: true, options: db.students.map((s) => ({ value: s.id, label: `${s.fullName} · ${s.classId}` })) },
    { name: "name", label: "ФИО родителя", required: true, full: true }, { name: "relation", label: "Кем приходится", type: "select", required: true, options: ["Мать", "Отец", "Опекун", "Бабушка", "Дедушка", "Другое"].map((x) => ({ value: x, label: x })) },
    { name: "phone", label: "Телефон", type: "tel", required: true, placeholder: "+998 90 123 45 67" }, { name: "telegram", label: "Подключён к Telegram", type: "checkbox" },
  ];
  return (
    <>
      <PageHeader title="Родители" sub="Родители и законные представители всех учеников" actions={role !== "teacher" && <Button variant="primary" icon={UserPlus} onClick={() => setAdd(true)}>Добавить родителя</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Всего контактов" value={num(rows.length)} sub={`${db.students.length} семей`} icon={Users} />
        <StatCard label="Подключены к Telegram" value={num(tg)} sub={`${Math.round((tg / rows.length) * 100)}% охват`} icon={Send} tone="sky" />
        <StatCard label="Только SMS" value={num(rows.length - tg)} sub="получают SMS-уведомления" icon={Users} tone="warn" />
        <StatCard label="Основные контакты" value={num(rows.filter((r) => r.g.primary).length)} sub="получают все уведомления" icon={Users} tone="ok" />
      </div>
      <DataTable data={rows} columns={cols} onRowClick={(r) => router.push(`/students/${r.s.id}`)} searchText={(r) => `${r.g.name} ${r.g.phone} ${r.s.fullName}`} searchPlaceholder="Поиск: родитель, телефон, ребёнок…"
        exportName="roditeli" exportRow={(r) => ({ ФИО: r.g.name, Роль: r.g.relation, Телефон: r.g.phone, Ребёнок: r.s.fullName, Класс: r.s.classId, Telegram: r.g.telegram ? "да" : "нет" })} />
      <FormModal<Record<string, unknown>> open={add} onClose={() => setAdd(false)} title="Новый родитель" fields={fields} initial={{ relation: "Мать", telegram: true }}
        onSubmit={(v) => { const s = db.students.find((x) => x.id === v.studentId); if (!s) return; upsert("students", { ...s, guardians: [...s.guardians, { id: `P-${s.id}-${Date.now()}`, name: String(v.name), relation: String(v.relation), phone: String(v.phone), telegram: !!v.telegram, primary: false }] }); toast("Родитель добавлен", "success", String(v.name)); setAdd(false); }} />
    </>
  );
}

/* ---------------- Teachers ---------------- */
const T_STATUS: Record<string, ["ok" | "warn" | "bad", string]> = { active: ["ok", "Работает"], vacation: ["warn", "В отпуске"], sick: ["bad", "На больничном"] };
export function TeachersPage() {
  const { db, role } = useApp();
  const router = useRouter();
  const [fs, setFs] = useState("all"), [fsub, setFsub] = useState("all");
  const load = useMemo(() => { const m: Record<string, { n: number; cls: string[] }> = {}; db.schedule.forEach((x) => { (m[x.teacherId] ??= { n: 0, cls: [] }).n++; if (!m[x.teacherId].cls.includes(x.classId)) m[x.teacherId].cls.push(x.classId); }); return m; }, [db.schedule]);
  const data = useMemo(() => db.teachers.filter((t) => (fs === "all" || t.status === fs) && (fsub === "all" || t.subjects.includes(fsub))), [db.teachers, fs, fsub]);
  const cols = useMemo<ColumnDef<Teacher>[]>(() => [
    { id: "name", header: "ФИО", accessorFn: (t) => t.name, cell: ({ row: { original: t } }) => <div className="flex items-center gap-3"><Avatar name={t.name} size={34} /><div><p className="font-medium">{t.name}</p><p className="text-xs text-ink3">{t.id}</p></div></div> },
    { id: "sub", header: "Предмет", accessorFn: (t) => t.subjects.join(", "), cell: ({ row: { original: t } }) => <div className="flex max-w-52 flex-wrap gap-1">{t.subjects.slice(0, 3).map((s) => <Badge key={s} tone="brand">{s}</Badge>)}</div> },
    { id: "cls", header: "Классы", enableSorting: false, accessorFn: (t) => load[t.id]?.cls.join(", ") ?? "", cell: ({ row: { original: t } }) => <span className="text-ink2">{(load[t.id]?.cls ?? []).slice(0, 5).join(", ")}{(load[t.id]?.cls.length ?? 0) > 5 ? "…" : ""}</span> },
    { accessorKey: "phone", header: "Телефон", cell: ({ getValue }) => <span className="tnum whitespace-nowrap">{String(getValue())}</span> },
    { id: "n", header: "Уроков/нед", accessorFn: (t) => load[t.id]?.n ?? 0, cell: ({ getValue }) => <span className="tnum font-medium">{String(getValue())}</span> },
    { accessorKey: "status", header: "Статус", cell: ({ row: { original: t } }) => <Badge tone={T_STATUS[t.status][0]} dot>{T_STATUS[t.status][1]}</Badge> },
  ], [load]);
  const fields: FieldDef[] = [
    { name: "name", label: "ФИО", required: true, full: true }, { name: "subjects", label: "Предметы (через запятую)", required: true, full: true, placeholder: "Математика, Алгебра" },
    { name: "phone", label: "Телефон", type: "tel", required: true }, { name: "email", label: "E-mail", type: "email" },
    { name: "status", label: "Статус", type: "select", required: true, options: [{ value: "active", label: "Работает" }, { value: "vacation", label: "В отпуске" }, { value: "sick", label: "На больничном" }] },
    { name: "hired", label: "Дата приёма", type: "date", required: true }, { name: "education", label: "Образование", full: true }, { name: "rate", label: "Ставка", type: "number", min: 0.25, max: 2 },
  ];
  return (
    <CrudPage<Teacher> coll="teachers" title="Учителя" sub={`${db.teachers.length} преподавателей`} items={data} columns={cols} fields={fields} name={(t) => t.name} noAdd={!["superadmin", "director", "deputy", "admin"].includes(role)} noDelete={!["superadmin", "director", "deputy", "admin"].includes(role)}
      addLabel="Добавить учителя" makeNew={() => ({ id: nextId("T", db.teachers), name: "", subjects: [], phone: "", email: "", status: "active", hired: TODAY, education: "", rate: 1 })}
      toForm={(t) => ({ ...t, subjects: t.subjects.join(", ") })} fromForm={(v, o) => ({ ...o, ...(v as object), id: o.id, subjects: String(v.subjects).split(",").map((x) => x.trim()).filter(Boolean), rate: Number(v.rate) || 1 }) as Teacher}
      searchText={(t) => `${t.name} ${t.subjects.join(" ")} ${t.phone}`} onRowClick={(t) => router.push(`/teachers/${t.id}`)}
      filters={<><div className="w-40"><Select value={fs} onChange={(e) => setFs(e.target.value)} aria-label="Статус"><option value="all">Любой статус</option><option value="active">Работают</option><option value="vacation">В отпуске</option><option value="sick">На больничном</option></Select></div>
        <div className="w-44"><Select value={fsub} onChange={(e) => setFsub(e.target.value)} aria-label="Предмет"><option value="all">Все предметы</option>{db.subjects.map((s) => <option key={s.id}>{s.name}</option>)}</Select></div></>}
      exportName="uchitelya" exportRow={(t) => ({ ID: t.id, ФИО: t.name, Предметы: t.subjects.join("; "), Телефон: t.phone, "Уроков/нед": load[t.id]?.n ?? 0, Статус: T_STATUS[t.status][1] })} />
  );
}

export function TeacherProfile({ id }: { id: string }) {
  const { db } = useApp();
  const t = db.teachers.find((x) => x.id === id);
  const [tab, setTab] = useState("info");
  if (!t) return <EmptyState title="Учитель не найден" action={<Link href="/teachers"><Button>К списку</Button></Link>} />;
  const mine = db.schedule.filter((x) => x.teacherId === t.id);
  const classes = [...new Set(mine.map((x) => x.classId))].sort();
  const bySub = db.subjects.map((s) => ({ s, n: mine.filter((x) => x.subjectId === s.id).length })).filter((x) => x.n);
  const perDay = [1, 2, 3, 4, 5].map((d) => mine.filter((x) => x.day === d).length);
  const home = db.classes.filter((c) => c.teacherId === t.id);
  return (
    <>
      <Link href="/teachers" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink2 hover:text-ink"><ArrowLeft size={15} />Все учителя</Link>
      <Card className="mb-4 flex flex-wrap items-center gap-5 p-5">
        <Avatar name={t.name} size={68} />
        <div className="min-w-52 flex-1"><h1 className="text-xl font-semibold">{t.name}</h1><p className="mt-1 text-sm text-ink2">{t.subjects.join(" · ")}</p><div className="mt-2 flex gap-2"><Badge tone={T_STATUS[t.status][0]} dot>{T_STATUS[t.status][1]}</Badge>{home.map((c) => <Badge key={c.id} tone="brand">Классный рук. {c.id}</Badge>)}</div></div>
        <div className="grid grid-cols-3 gap-6 text-center"><div><p className="tnum text-xl font-semibold">{mine.length}</p><p className="text-xs text-ink3">уроков/нед</p></div><div><p className="tnum text-xl font-semibold">{classes.length}</p><p className="text-xs text-ink3">классов</p></div><div><p className="tnum text-xl font-semibold">{t.rate}</p><p className="text-xs text-ink3">ставка</p></div></div>
      </Card>
      <Card>
        <div className="px-3"><Tabs value={tab} onChange={setTab} tabs={[{ value: "info", label: "Личные данные" }, { value: "subjects", label: "Предметы" }, { value: "schedule", label: "Расписание" }, { value: "classes", label: "Классы" }, { value: "att", label: "Посещаемость уроков" }, { value: "load", label: "Нагрузка" }, { value: "hist", label: "История работы" }]} /></div>
        <div className="p-5">
          {tab === "info" && <dl className="grid gap-x-10 gap-y-3 text-sm sm:grid-cols-2">{[["Телефон", t.phone], ["E-mail", t.email], ["Дата приёма", fmtDate(t.hired)], ["Образование", t.education], ["Ставка", String(t.rate)], ["Кабинет", home[0]?.room ?? "—"]].map(([k, v]) => <div key={k} className="flex justify-between border-b border-line2 pb-2"><dt className="text-ink3">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>}
          {tab === "subjects" && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{bySub.map(({ s, n }) => <div key={s.id} className="flex items-center gap-3 rounded-xl border border-line p-4"><span className="h-10 w-1.5 rounded-full" style={{ background: s.color }} /><div><p className="font-medium">{s.name}</p><p className="text-xs text-ink3">{n} уроков в неделю</p></div></div>)}</div>}
          {tab === "schedule" && <ScheduleGrid items={mine} mode="teacher" />}
          {tab === "classes" && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{classes.map((c) => <Link key={c} href={`/classes/${c}`} className="rounded-xl border border-line p-4 hover:bg-slate-50"><p className="text-lg font-semibold">{c}</p><p className="text-xs text-ink3">{db.students.filter((s) => s.classId === c).length} учеников · {mine.filter((x) => x.classId === c).length} ур/нед</p></Link>)}</div>}
          {tab === "att" && <div className="space-y-3">{classes.slice(0, 6).map((c) => { const st = db.students.filter((s) => s.classId === c); const p = Math.round((st.length > 0 ? st.reduce((a, s) => a + s.lessonPct, 0) / st.length : 0)); return <div key={c} className="flex items-center gap-4"><span className="w-12 text-sm font-medium">{c}</span><Progress value={p} tone={p >= 90 ? "ok" : "warn"} className="flex-1" /><span className="tnum w-12 text-right text-sm">{p}%</span></div>; })}<p className="text-xs text-ink3">Средняя посещаемость уроков учителя по классам (отмечается в журнале).</p></div>}
          {tab === "load" && <div className="space-y-4"><div className="grid grid-cols-5 gap-3">{["Пн", "Вт", "Ср", "Чт", "Пт"].map((d, i) => <div key={d} className="text-center"><div className="mx-auto flex h-28 w-10 items-end rounded-lg bg-slate-100"><div className="w-full rounded-lg bg-brand transition-all" style={{ height: `${(perDay[i] / 6) * 100}%` }} /></div><p className="mt-1.5 text-xs text-ink3">{d} · {perDay[i]}</p></div>)}</div><p className="text-sm text-ink2">Нагрузка: <b>{mine.length}</b> часов в неделю при норме {Math.round(18 * t.rate)} на ставку ({Math.round((mine.length / (18 * t.rate)) * 100)}%).</p></div>}
          {tab === "hist" && <ol className="space-y-3 border-l-2 border-line pl-4">{[[fmtDate(t.hired), "Принят(а) в школу"], ["01.09.2024", "Повышение квалификации (ТГПУ)"], ["01.09.2025", "Назначен(а) куратором предметной кафедры"], ["15.03.2026", "Победа учеников на городской олимпиаде"]].map(([d, x]) => <li key={d + x} className="relative text-sm"><span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand" /><span className="tnum text-ink3">{d}</span> — {x}</li>)}</ol>}
        </div>
      </Card>
    </>
  );
}

/* ---------------- Classes ---------------- */
export function ClassesPage() {
  const { db, upsert, toast, role } = useApp();
  const [add, setAdd] = useState(false);
  const fields: FieldDef[] = [
    { name: "id", label: "Название (например 6-Б)", required: true }, { name: "teacherId", label: "Классный руководитель", type: "select", required: true, options: db.teachers.map((t) => ({ value: t.id, label: t.name })) },
    { name: "room", label: "Кабинет", type: "select", required: true, options: db.rooms.map((r) => ({ value: r.name, label: r.name })) },
  ];
  return (
    <>
      <PageHeader title="Классы и группы" sub={`${db.classes.length} классов · ${db.students.length} учеников`} actions={["superadmin", "director", "deputy", "admin"].includes(role) && <Button variant="primary" icon={Plus} onClick={() => setAdd(true)}>Добавить класс</Button>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {db.classes.map((c, i) => {
          const st = db.students.filter((s) => s.classId === c.id);
          const p = st.filter((s) => s.today.state !== "absent").length;
          const debt = st.filter((s) => s.payStatus === "overdue").length;
          const tch = db.teachers.find((t) => t.id === c.teacherId);
          return (
            <Link key={c.id} href={`/classes/${c.id}`} className="anim-up" style={{ animationDelay: `${i * 25}ms` }}>
              <Card className="p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between"><span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-brand to-violet-500 text-base font-semibold text-white">{c.id}</span>{debt > 0 && <Badge tone="bad">{debt} долж.</Badge>}</div>
                <p className="mt-3 text-sm font-medium">{tch?.name}</p><p className="text-xs text-ink3">Классный руководитель · каб. {c.room}</p>
                <div className="mt-4 flex items-end justify-between text-xs text-ink2"><span><b className="tnum text-lg text-ink">{st.length}</b> учеников</span><span>сегодня {p}/{st.length}</span></div>
                <Progress value={(st.length > 0 ? p / st.length : 0) * 100} className="mt-2" tone={st.length > 0 && p / st.length >= 0.9 ? "ok" : "warn"} />
              </Card>
            </Link>);
        })}
      </div>
      <FormModal<Record<string, unknown>> open={add} onClose={() => setAdd(false)} title="Новый класс" fields={fields} initial={{ teacherId: (db.teachers[0]?.id ?? ""), room: (db.rooms[0]?.name ?? "") }}
        onSubmit={(v) => { const id = String(v.id).trim().toUpperCase(); if (db.classes.some((c) => c.id === id)) { toast("Класс с таким названием уже есть", "error"); return; } upsert("classes", { id, grade: parseInt(id) || 1, teacherId: String(v.teacherId), room: String(v.room), year: "2026/27" } as SchoolClass); toast("Класс создан", "success", id); setAdd(false); }} />
    </>
  );
}

export function ClassProfile({ id }: { id: string }) {
  const { db, remove, toast, upsert } = useApp();
  const router = useRouter();
  const [tab, setTab] = useState("students");
  const [del, setDel] = useState(false);
  const { tea, sub } = useMaps();
  const c = db.classes.find((x) => x.id === id);
  if (!c) return <EmptyState title="Класс не найден" action={<Link href="/classes"><Button>К списку</Button></Link>} />;
  const st = db.students.filter((s) => s.classId === c.id);
  const p = st.filter((s) => s.today.state !== "absent").length;
  const sched = db.schedule.filter((x) => x.classId === c.id);
  const debtors = st.filter((s) => s.payStatus === "overdue");
  const subs = db.subjects.map((s) => ({ s, items: sched.filter((x) => x.subjectId === s.id) })).filter((x) => x.items.length);
  const cols: ColumnDef<Student>[] = [
    { id: "n", header: "Ученик", accessorFn: (s) => s.fullName, cell: ({ row: { original: s } }) => <div className="flex items-center gap-3"><Avatar name={shortName(s)} size={30} /><span className="font-medium">{s.fullName}</span></div> },
    { id: "ph", header: "Родитель", accessorFn: (s) => primaryGuardian(s).phone, cell: ({ row: { original: s } }) => <span className="tnum text-ink2">{primaryGuardian(s).phone}</span> },
    { id: "pr", header: "Сегодня", accessorFn: (s) => s.today.state, cell: ({ row: { original: s } }) => <PresenceBadge s={s} /> },
    { accessorKey: "lessonPct", header: "Уроки", cell: ({ getValue }) => <span className="tnum">{String(getValue())}%</span> },
    { accessorKey: "payStatus", header: "Оплата", cell: ({ row: { original: s } }) => <PayBadge status={s.payStatus} /> },
  ];
  return (
    <>
      <Link href="/classes" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink2 hover:text-ink"><ArrowLeft size={15} />Все классы</Link>
      <Card className="mb-4 flex flex-wrap items-center gap-5 p-5">
        <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand to-violet-500 text-xl font-semibold text-white">{c.id}</span>
        <div className="min-w-52 flex-1"><h1 className="text-xl font-semibold">Класс {c.id}</h1><p className="mt-1 text-sm text-ink2">Классный руководитель: <Link href={`/teachers/${c.teacherId}`} className="font-medium text-brand">{tea.get(c.teacherId)?.name}</Link> · кабинет {c.room}</p></div>
        <div className="grid grid-cols-3 gap-6 text-center"><div><p className="tnum text-xl font-semibold">{st.length}</p><p className="text-xs text-ink3">учеников</p></div><div><p className="tnum text-xl font-semibold text-ok">{p}</p><p className="text-xs text-ink3">в школе</p></div><div><p className="tnum text-xl font-semibold text-bad">{debtors.length}</p><p className="text-xs text-ink3">должников</p></div></div>
        <div className="flex gap-2"><div className="w-48"><Select value={c.teacherId} onChange={(e) => { upsert("classes", { ...c, teacherId: e.target.value }); toast("Классный руководитель изменён", "success"); }} aria-label="Классный руководитель">{db.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></div><Button variant="ghost" icon={Trash2} onClick={() => setDel(true)}>Удалить</Button></div>
      </Card>
      <Card>
        <div className="px-3"><Tabs value={tab} onChange={setTab} tabs={[{ value: "students", label: "Ученики", count: st.length }, { value: "schedule", label: "Расписание" }, { value: "subjects", label: "Предметы", count: subs.length }, { value: "att", label: "Посещаемость" }, { value: "debt", label: "Долги по оплате", count: debtors.length }]} /></div>
        <div className="p-5">
          {tab === "students" && <DataTable data={st} columns={cols} pageSize={25} dense onRowClick={(s) => router.push(`/students/${s.id}`)} />}
          {tab === "schedule" && <ScheduleGrid items={sched} mode="class" />}
          {tab === "subjects" && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{subs.map(({ s, items }) => <div key={s.id} className="flex items-center gap-3 rounded-xl border border-line p-4"><span className="h-10 w-1.5 rounded-full" style={{ background: s.color }} /><div className="min-w-0"><p className="font-medium">{s.name}</p><p className="truncate text-xs text-ink3">{items.length} ур/нед · {tea.get(items[0].teacherId)?.name}</p></div></div>)}</div>}
          {tab === "att" && <div><p className="mb-3 text-sm text-ink2">Сегодня в школе (турникет): <b>{p}</b> из {st.length}. Посещаемость уроков (средняя): <b>{Math.round((st.length > 0 ? st.reduce((a, s) => a + s.lessonPct, 0) / st.length : 0))}%</b></p><div className="grid gap-2 sm:grid-cols-2">{st.filter((s) => s.today.state === "absent").map((s) => <Link key={s.id} href={`/students/${s.id}`} className="flex items-center gap-3 rounded-lg border border-line p-3 hover:bg-slate-50"><Avatar name={shortName(s)} size={30} /><span className="text-sm font-medium">{shortName(s)}</span><Badge tone={s.today.excused ? "gray" : "warn"} className="ml-auto">{s.today.excused ? "Уваж. причина" : "Отсутствует"}</Badge></Link>)}{p === st.length && <p className="text-sm text-ok">Все ученики на месте</p>}</div></div>}
          {tab === "debt" && (debtors.length ? <div className="divide-y divide-line2">{debtors.map((s) => <Link key={s.id} href={`/students/${s.id}`} className="flex items-center gap-3 py-3"><Avatar name={shortName(s)} size={32} /><div className="flex-1"><p className="text-sm font-medium">{s.fullName}</p><p className="text-xs text-ink3">срок оплаты {s.dueDay}.11.2026</p></div><p className="tnum font-semibold text-bad">{uzs(remaining(s))}</p></Link>)}</div> : <EmptyState title="Задолженностей нет" text="Все ученики класса оплатили обучение." />)}
        </div>
      </Card>
      <ConfirmDialog open={del} onClose={() => setDel(false)} title="Удалить класс?" text={st.length ? `В классе ${st.length} учеников. Сначала переведите их в другой класс.` : `Класс ${c.id} будет удалён.`} confirmLabel={st.length ? "Понятно" : "Удалить"}
        onConfirm={() => { if (st.length) { toast("Нельзя удалить класс с учениками", "error"); return; } remove("classes", c.id); toast("Класс удалён", "info"); router.push("/classes"); }} />
      <span className="hidden">{sub.size}</span>
    </>
  );
}

/* ---------------- Subjects / Staff / Rooms / Users ---------------- */
export function SubjectsPage() {
  const { db } = useApp();
  const cols = useMemo<ColumnDef<Subject>[]>(() => [
    { accessorKey: "name", header: "Предмет", cell: ({ row: { original: s } }) => <div className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-lg text-white" style={{ background: s.color }}><BookOpen size={15} /></span><span className="font-medium">{s.name}</span></div> },
    { accessorKey: "grades", header: "Классы", cell: ({ getValue }) => <Badge>{String(getValue())}</Badge> },
    { accessorKey: "hoursWeek", header: "Часов/нед (база)", cell: ({ getValue }) => <span className="tnum">{String(getValue())}</span> },
    { id: "t", header: "Учителей", accessorFn: (s) => db.teachers.filter((t) => t.subjects.includes(s.name)).length, cell: ({ getValue }) => <span className="tnum">{String(getValue())}</span> },
    { id: "l", header: "Уроков в расписании", accessorFn: (s) => db.schedule.filter((x) => x.subjectId === s.id).length, cell: ({ getValue }) => <span className="tnum">{String(getValue())}</span> },
  ], [db.teachers, db.schedule]);
  const fields: FieldDef[] = [{ name: "name", label: "Название", required: true, full: true }, { name: "hoursWeek", label: "Часов в неделю", type: "number", required: true, min: 1, max: 10 }, { name: "grades", label: "Классы", required: true, placeholder: "1–11" }, { name: "color", label: "Цвет (HEX)", required: true, placeholder: "#6366f1" }];
  return <CrudPage<Subject> coll="subjects" title="Предметы" sub="Учебный план 2026/27" items={db.subjects} columns={cols} fields={fields} name={(s) => s.name} addLabel="Добавить предмет"
    makeNew={() => ({ id: `sub${Date.now() % 10000}`, name: "", hoursWeek: 2, grades: "1–11", color: "#6366f1" })} searchText={(s) => s.name} exportName="predmety" exportRow={(s) => ({ Предмет: s.name, Классы: s.grades, "Часов/нед": s.hoursWeek })} />;
}

export function StaffPage() {
  const { db } = useApp();
  const [dept, setDept] = useState("all");
  const data = db.staff.filter((s) => dept === "all" || s.dept === dept);
  const cols = useMemo<ColumnDef<Staff>[]>(() => [
    { accessorKey: "name", header: "ФИО", cell: ({ row: { original: s } }) => <div className="flex items-center gap-3"><Avatar name={s.name} size={32} /><div><p className="font-medium">{s.name}</p><p className="text-xs text-ink3">{s.position}</p></div></div> },
    { accessorKey: "dept", header: "Подразделение", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { accessorKey: "phone", header: "Телефон", cell: ({ getValue }) => <span className="tnum">{String(getValue())}</span> },
    { accessorKey: "hired", header: "Принят", cell: ({ getValue }) => fmtDate(String(getValue())) },
    { accessorKey: "salary", header: "Оклад", cell: ({ getValue }) => <span className="tnum">{num(Number(getValue()))}</span> },
    { accessorKey: "status", header: "Статус", cell: ({ getValue }) => <Badge tone={getValue() === "active" ? "ok" : "warn"} dot>{getValue() === "active" ? "Работает" : "В отпуске"}</Badge> },
  ], []);
  const depts = ["Администрация", "Охрана", "Кухня", "Медпункт", "Техперсонал"];
  const fields: FieldDef[] = [{ name: "name", label: "ФИО", required: true, full: true }, { name: "position", label: "Должность", required: true }, { name: "dept", label: "Подразделение", type: "select", required: true, options: depts.map((d) => ({ value: d, label: d })) }, { name: "phone", label: "Телефон", type: "tel", required: true }, { name: "hired", label: "Дата приёма", type: "date", required: true }, { name: "salary", label: "Оклад, UZS", type: "number", required: true, min: 0 }, { name: "status", label: "Статус", type: "select", required: true, options: [{ value: "active", label: "Работает" }, { value: "vacation", label: "В отпуске" }] }];
  return <CrudPage<Staff> coll="staff" title="Сотрудники" sub={<>Администрация и обслуживающий персонал · {db.staff.length} человек · фонд оплаты {uzs(db.staff.reduce((a, s) => a + s.salary, 0), true)}</>} items={data} columns={cols} fields={fields} name={(s) => s.name} addLabel="Добавить сотрудника"
    makeNew={() => ({ id: nextId("ST", db.staff), name: "", position: "", dept: "Администрация", phone: "", status: "active", hired: TODAY, salary: 4000000 })} searchText={(s) => `${s.name} ${s.position} ${s.dept}`}
    filters={<div className="w-44"><Select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Подразделение"><option value="all">Все подразделения</option>{depts.map((d) => <option key={d}>{d}</option>)}</Select></div>} exportName="sotrudniki" exportRow={(s) => ({ ФИО: s.name, Должность: s.position, Подразделение: s.dept, Телефон: s.phone, Оклад: s.salary })} />;
}

export function RoomsPage() {
  const { db } = useApp();
  const cols = useMemo<ColumnDef<Room>[]>(() => [
    { accessorKey: "name", header: "Кабинет", cell: ({ row: { original: r } }) => <div className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand"><School size={15} /></span><span className="font-medium">{r.name}</span></div> },
    { accessorKey: "type", header: "Тип", cell: ({ getValue }) => <Badge>{String(getValue())}</Badge> }, { accessorKey: "floor", header: "Этаж" }, { accessorKey: "capacity", header: "Вместимость" },
    { id: "u", header: "Занятость (ур/нед)", accessorFn: (r) => db.schedule.filter((x) => x.room === r.name).length, cell: ({ getValue }) => <div className="flex w-32 items-center gap-2"><Progress value={(Number(getValue()) / 30) * 100} className="flex-1" /><span className="tnum text-xs">{String(getValue())}</span></div> },
    { accessorKey: "responsible", header: "Ответственный" },
  ], [db.schedule]);
  const fields: FieldDef[] = [{ name: "name", label: "Название / номер", required: true }, { name: "type", label: "Тип", required: true }, { name: "floor", label: "Этаж", type: "number", required: true, min: 1, max: 5 }, { name: "capacity", label: "Вместимость", type: "number", required: true, min: 1 }, { name: "responsible", label: "Ответственный", required: true, full: true }];
  return <CrudPage<Room> coll="rooms" title="Кабинеты" sub={`${db.rooms.length} помещений`} items={db.rooms} columns={cols} fields={fields} name={(r) => r.name} addLabel="Добавить кабинет"
    makeNew={() => ({ id: nextId("R", db.rooms), name: "", floor: 1, capacity: 26, type: "Учебный класс", responsible: "" })} searchText={(r) => `${r.name} ${r.type} ${r.responsible}`} exportName="kabinety" exportRow={(r) => ({ Кабинет: r.name, Тип: r.type, Этаж: r.floor, Вместимость: r.capacity })} />;
}

export function UsersPage() {
  const { db, role: cur, me, setUserPassword, toast } = useApp();
  const [tab, setTab] = useState("users");
  const [roleF, setRoleF] = useState("all");
  const [pwFor, setPwFor] = useState<AppUser | null>(null);
  const [tmp, setTmp] = useState("");
  const data = db.users.filter((u) => roleF === "all" || u.role === roleF);
  const linkOf = (u: AppUser) => u.role === "teacher" ? db.teachers.find((t) => t.id === u.teacherId)?.name ?? "не привязан"
    : u.role === "parent" || u.role === "student" ? (u.studentIds ?? []).map((id) => { const s = db.students.find((x) => x.id === id); return s ? `${shortName(s)} (${s.classId})` : null; }).filter(Boolean).join(", ") || "ребёнок не привязан" : "";
  const cols = useMemo<ColumnDef<AppUser>[]>(() => [
    { accessorKey: "name", header: "Пользователь", cell: ({ row: { original: u } }) => <div className="flex items-center gap-3"><Avatar name={u.name} size={32} /><div><p className="font-medium">{u.name}{u.id === me?.id && <span className="ml-1.5 text-xs text-ink3">(вы)</span>}</p><p className="text-xs text-ink3">{u.email}</p></div></div> },
    { accessorKey: "role", header: "Роль", cell: ({ getValue }) => <Badge tone="brand">{ROLES.find((r) => r.id === getValue())?.ru}</Badge> },
    { id: "link", header: "Привязка", enableSorting: false, cell: ({ row: { original: u } }) => { const l = linkOf(u); return l ? <span className={`text-xs ${/не привязан/.test(l) ? "text-warn" : "text-ink2"}`}>{l}</span> : <span className="text-ink3">—</span>; } },
    { id: "pw", header: "Пароль", accessorFn: (u) => (u.hasPassword ? 1 : 0), cell: ({ row: { original: u } }) => !u.hasPassword ? <Badge tone="warn" dot>Не задан</Badge> : u.mustChangePassword ? <Badge tone="sky" dot>Временный</Badge> : <Badge tone="ok" dot>Задан</Badge> },
    { accessorKey: "lastLogin", header: "Последний вход", cell: ({ getValue }) => <span className="tnum text-ink2">{String(getValue())}</span> },
    { accessorKey: "status", header: "Статус", cell: ({ getValue }) => <Badge tone={getValue() === "active" ? "ok" : "bad"} dot>{getValue() === "active" ? "Активен" : "Заблокирован"}</Badge> },
  ], [db.teachers, db.students, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const fields: FieldDef[] = [
    { name: "name", label: "ФИО", required: true, full: true }, { name: "email", label: "E-mail (логин)", type: "email", required: true },
    { name: "role", label: "Роль", type: "select", required: true, options: ROLES.map((r) => ({ value: r.id, label: r.ru })) },
    { name: "status", label: "Статус", type: "select", required: true, options: [{ value: "active", label: "Активен" }, { value: "blocked", label: "Заблокирован" }] },
    { name: "teacherId", label: "Карточка учителя (для роли «Учитель»)", type: "select", options: db.teachers.map((t) => ({ value: t.id, label: t.name })) },
    { name: "childIds", label: "Ученики (для ролей «Родитель» и «Ученик»): ID через запятую", full: true, placeholder: "S-2026-0001, S-2026-0002", hint: "ID ученика указан в его профиле" },
  ];
  const genTmp = () => { const a = "abcdefghjkmnpqrstuvwxyz", d = "23456789"; const r = crypto.getRandomValues(new Uint32Array(10)); return Array.from(r, (n, i) => (i % 3 === 2 ? d[n % d.length] : a[n % a.length])).join("") + d[r[0] % d.length]; };
  const savePw = async () => {
    if (!pwFor) return;
    const problem = passwordProblem(tmp);
    if (problem) { toast(problem, "error"); return; }
    if (pwFor.id === me?.id) { toast("Свой пароль меняйте в меню профиля → «Сменить пароль»", "info"); return; }
    const err = await setUserPassword(pwFor.id, tmp, true);
    if (err) { toast(err, "error"); return; }
    toast("Временный пароль задан", "success", `${pwFor.email} сменит его при первом входе`);
    setPwFor(null); setTmp("");
  };
  return (
    <>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: "users", label: "Пользователи", count: db.users.length }, { value: "roles", label: "Роли и права доступа" }]} /></div>
      {tab === "users" ? (
        <CrudPage<AppUser> coll="users" title="Пользователи" sub="Учётные записи сотрудников и родителей. Войти может только пользователь с заданным паролем" items={data} columns={cols} fields={fields} name={(u) => u.name} addLabel="Добавить пользователя"
          makeNew={() => ({ id: `U-${Date.now() % 1000000}`, name: "", email: "", role: "admin" as Role, status: "active", lastLogin: "—" })} searchText={(u) => `${u.name} ${u.email}`}
          toForm={(u) => ({ ...u, teacherId: u.teacherId ?? "", childIds: (u.studentIds ?? []).join(", ") })}
          fromForm={(v, o) => {
            const email = String(v.email).trim().toLowerCase();
            const ids = String(v.childIds ?? "").split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter((x) => db.students.some((s) => s.id === x));
            const { childIds: _c, ...rest } = v as Record<string, unknown>; void _c;
            return { ...o, ...rest, email, id: o.id, teacherId: v.role === "teacher" ? String(v.teacherId || "") || undefined : undefined, studentIds: v.role === "parent" || v.role === "student" ? ids : undefined } as AppUser;
          }}
          onSaved={(u, isNew) => { if (db.users.some((x) => x.id !== u.id && x.email.toLowerCase() === u.email)) toast("Такой e-mail уже есть у другого пользователя", "warn", "Измените e-mail, иначе вход будет неоднозначным"); if (isNew) { setPwFor(u); setTmp(genTmp()); } }}
          rowActions={(u) => [{ label: u.hasPassword ? "Сбросить пароль" : "Задать пароль", icon: KeyRound, onClick: () => { setPwFor(u); setTmp(genTmp()); } }]}
          filters={<div className="w-44"><Select value={roleF} onChange={(e) => setRoleF(e.target.value)} aria-label="Роль"><option value="all">Все роли</option>{ROLES.map((r) => <option key={r.id} value={r.id}>{r.ru}</option>)}</Select></div>} />
      ) : (
        <>
          <PageHeader title="Роли и права доступа" sub="Какие разделы доступны каждой роли. Роль назначается пользователю в его учётной записи." />
          <Card className="overflow-x-auto"><table className="w-full min-w-[820px] text-sm"><thead className="bg-slate-50/70 text-xs text-ink2"><tr><th className="px-4 py-3 text-left font-medium">Раздел</th>{ROLES.map((r) => <th key={r.id} className={`px-2 py-3 text-center font-medium ${r.id === cur ? "text-brand" : ""}`}>{r.ru}</th>)}</tr></thead><tbody>
            {NAV.map((sec) => [<tr key={sec.ru} className="bg-slate-50/40"><td colSpan={ROLES.length + 1} className="px-4 py-1.5 text-[10.5px] font-semibold tracking-wider text-ink3">{sec.ru}</td></tr>, ...sec.items.map((i) => <tr key={i.href} className="border-t border-line2"><td className="px-4 py-2 font-medium">{i.ru}</td>{ROLES.map((r) => <td key={r.id} className="px-2 py-2 text-center"><span className={`inline-block h-2.5 w-2.5 rounded-full ${ACCESS[r.id].includes(i.href) ? "bg-ok" : "bg-slate-200"}`} /></td>)}</tr>)])}
          </tbody></table></Card>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{ROLES.map((r) => <Card key={r.id} className="p-4"><div className="flex items-center justify-between"><p className="font-semibold">{r.ru}</p><Badge tone="brand">{ACCESS[r.id].length} из {ALL_ITEMS.length}</Badge></div><p className="mt-1 text-xs text-ink2">{r.hint}</p></Card>)}</div>
        </>
      )}
      <Modal open={!!pwFor} onClose={() => setPwFor(null)} title={pwFor?.hasPassword ? "Сброс пароля" : "Пароль для входа"} sub={pwFor ? `${pwFor.name} · ${pwFor.email}` : ""}
        footer={<><Button onClick={() => setPwFor(null)}>Отмена</Button><Button variant="primary" icon={KeyRound} onClick={savePw}>Сохранить пароль</Button></>}>
        <Field label="Временный пароль" hint="Передайте его пользователю лично. При первом входе система попросит задать собственный пароль.">
          <div className="flex gap-2"><Input value={tmp} onChange={(e) => setTmp(e.target.value)} className="tnum font-mono" autoComplete="off" /><Button onClick={() => setTmp(genTmp())}>Сгенерировать</Button></div>
        </Field>
      </Modal>
    </>
  );
}
