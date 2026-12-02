"use client";
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, GraduationCap, Home, LogOut, MessageCircle, Play, Plus, Star, Trophy, User, Users, X } from "lucide-react";
import { useApp } from "@/lib/store";
import { setExtra, useExtra, type TeacherTask } from "@/lib/extra";
import type { Student } from "@/lib/types";
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select } from "@/components/ui";
import { addDays, fmtDate, MONTHS, nowHM, TODAY } from "@/lib/utils";
import { myChildIds, myTeacherId } from "@/lib/app";
import { SLOT_TIMES } from "@/lib/seed";
import { avgGrade, gradeOf, GRADE_TONE, shortName } from "./Students";

/* ---------- общие помощники ---------- */
const LESSON_MIN = 45;
const addMin = (hm: string, m: number) => { const [h, mm] = hm.split(":").map(Number); const t = h * 60 + mm + m; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
/** День недели для ISO-даты в нумерации расписания: 1 = пн … 7 = вс. */
const dowOf = (iso: string) => { const d = new Date(iso + "T12:00:00").getDay(); return d === 0 ? 7 : d; };
const DOW_SHORT = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const shortDate = (iso: string) => { const d = new Date(iso + "T12:00:00"); return `${DOW_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`; };

/** Рамка телефона на компьютере; на телефоне приложение занимает весь экран. */
export function PhoneFrame({ children, nav }: { children: ReactNode; nav: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[390px] sm:rounded-[44px] sm:border-[10px] sm:border-[#1f2722] sm:bg-[#1f2722] sm:shadow-[0_24px_60px_rgba(31,39,34,.25)]">
      <div className="flex min-h-[calc(100vh-150px)] flex-col overflow-hidden bg-bg sm:h-[760px] sm:min-h-0 sm:rounded-[34px]">
        <div className="hidden items-center justify-between px-7 pb-1 pt-3 text-[13px] font-bold text-ink sm:flex"><span>{nowHM()}</span><span className="h-5 w-24 rounded-full bg-[#1f2722]" /><span className="text-[11px]">●●● 5G</span></div>
        <div className="flex-1 overflow-y-auto px-4 pb-4 pt-2">{children}</div>
        {nav}
      </div>
    </div>
  );
}
export function AppHeader({ subtitle, right }: { subtitle: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between py-2">
      <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-white"><GraduationCap size={19} /></span><div className="leading-tight"><p className="text-[16px] font-bold">SchoolOS</p><p className="text-[11px] text-ink3">{subtitle}</p></div></div>
      {right}
    </div>
  );
}
export function BottomNav<T extends string>({ items, value, onChange }: { items: [T, typeof Home, string, number?][]; value: T; onChange: (t: T) => void }) {
  return (
    <nav className="grid border-t border-line bg-white px-2 pb-3 pt-2" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map(([k, I, l, badge]) => (
        <button key={k} onClick={() => onChange(k)} aria-label={l} aria-current={value === k} className={`relative flex flex-col items-center gap-1 rounded-xl py-1 text-[11px] font-semibold transition ${value === k ? "text-brand" : "text-ink3"}`}>
          <I size={21} />{l}{badge ? <span className="absolute right-[calc(50%-18px)] top-0 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[10px] text-white">{badge}</span> : null}
        </button>))}
    </nav>
  );
}
export const Tile = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`rounded-2xl border border-line/80 bg-white p-3.5 shadow-card ${className}`}>{children}</div>;

/* ======================= Кабинет учителя ======================= */
const DEFAULT_TASKS = (cls?: string): TeacherTask[] => [
  { id: "t1", text: "Выставить оценки за тему", due: TODAY, done: false },
  { id: "t2", text: cls ? `Проверить ДЗ (${cls})` : "Проверить домашние задания", due: TODAY, done: false },
  { id: "t3", text: "Подготовить материалы к уроку", due: addDays(TODAY, 1), done: false },
];

export function TeacherCabinet() {
  const { db, toast, me } = useApp();
  const x = useExtra();
  const t = db.teachers.find((a) => a.id === myTeacherId());
  const [offset, setOffset] = useState(0);
  const [newTask, setNewTask] = useState("");
  if (!t) return <EmptyState title="Учётная запись не привязана к преподавателю" text="Попросите администратора указать вашу карточку учителя в разделе «Пользователи и роли»." />;
  const date = addDays(TODAY, offset);
  const dow = dowOf(date);
  const lessons = db.schedule.filter((s) => s.teacherId === t.id && s.day === dow).sort((a, b) => a.slot - b.slot);
  const now = nowHM();
  const myClass = db.classes.find((c) => c.teacherId === t.id);
  const tasks = x.teacherTasks?.[t.id] ?? DEFAULT_TASKS(myClass?.id);
  const saveTasks = (list: TeacherTask[]) => setExtra((e) => ({ ...e, teacherTasks: { ...(e.teacherTasks ?? {}), [t.id]: list } }));
  const msgs = x.handoffs.filter((h) => h.status === "open").slice(0, 3);
  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Мой рабочий день</h1><p className="mt-1 text-sm text-ink2">{t.name.split(" ")[1] ?? t.name} · {shortDate(date)}</p></div>
        <div className="flex items-center gap-1.5"><Button size="sm" icon={ChevronLeft} aria-label="Предыдущий день" onClick={() => setOffset(offset - 1)} /><Button size="sm" variant={offset === 0 ? "soft" : "secondary"} onClick={() => setOffset(0)}>Сегодня</Button><Button size="sm" icon={ChevronRight} aria-label="Следующий день" onClick={() => setOffset(offset + 1)} /></div>
      </div>

      <div className="mb-5 flex gap-3 overflow-x-auto pb-1">
        {dow > 5 ? <Card className="w-full p-6 text-center text-sm text-ink2">Выходной день — уроков нет</Card> : lessons.length === 0 ? <Card className="w-full p-6 text-center text-sm text-ink2">В этот день у вас нет уроков</Card> : lessons.map((l) => {
          const start = SLOT_TIMES[l.slot], end = addMin(start, LESSON_MIN);
          const live = offset === 0 && now >= start && now < end, past = offset < 0 || (offset === 0 && now >= end);
          const sub = db.subjects.find((s) => s.id === l.subjectId);
          return (
            <Link key={l.id} href="/attendance" className={`relative min-w-[170px] flex-1 rounded-2xl border p-3.5 transition hover:-translate-y-0.5 ${live ? "border-brand bg-brand-50 shadow-card" : "border-line bg-white shadow-card"} ${past ? "opacity-60" : ""}`}>
              <p className="tnum text-xs font-semibold text-ink2">{start} — {end}</p>
              <p className="mt-1.5 font-bold text-ink">{sub?.name ?? "—"}</p>
              <p className="text-sm text-ink2">{l.classId} · каб. {l.room}</p>
              {live && <span className="absolute bottom-3 right-3 grid h-7 w-7 place-items-center rounded-full bg-brand text-white" title="Идёт сейчас — открыть журнал"><Play size={13} fill="currentColor" /></span>}
            </Link>);
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Card className="p-5">
          {myClass ? (() => {
            const st = db.students.filter((s) => s.classId === myClass.id);
            const p = st.filter((s) => s.today.state !== "absent").length;
            const subs = [...new Set(db.schedule.filter((a) => a.classId === myClass.id).map((a) => a.subjectId))].slice(0, 5);
            const avg = (from: number) => avgGrade(st.flatMap((s) => subs.flatMap((sj) => [0, 1, 2, 3].map((i) => gradeOf(db, myClass.id, sj, s.id, from + i)))));
            const now4 = avg(4), before4 = avg(0), d = now4 - before4;
            const hw = db.homework.filter((h) => h.classId === myClass.id && h.status === "active").length;
            return (<>
              <Link href={`/classes/${myClass.id}`} className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-brand"><Users size={20} /></span><div className="flex-1"><p className="text-[17px] font-bold">Мой класс — {myClass.id}</p><p className="text-sm text-ink2">{st.length} учеников</p></div><ChevronRight size={18} className="text-ink3" /></Link>
              <ul className="mt-4 space-y-3">
                <li className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-ok-50 text-ok"><Check size={17} /></span><div><p className="text-sm text-ink2">Посещаемость сегодня</p><p className="tnum font-bold">{p} / {st.length} ({st.length ? Math.round((p / st.length) * 1000) / 10 : 0}%)</p></div></li>
                <li className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-warn-50 text-warn"><Star size={17} /></span><div><p className="text-sm text-ink2">Средний балл</p><p className="tnum font-bold">{now4.toFixed(1)} <span className={`text-sm ${d >= 0 ? "text-ok" : "text-bad"}`}>{d >= 0 ? "+" : ""}{d.toFixed(1)}</span></p></div></li>
                <li className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-sky-50 text-sky"><ClipboardList size={17} /></span><div><p className="text-sm text-ink2">Домашние задания</p><p className="font-bold">{hw} активных</p></div></li>
              </ul></>);
          })() : <EmptyState title="Нет классного руководства" text="Вы не назначены классным руководителем." />}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between"><p className="text-[16px] font-bold">Ближайшие задачи</p></div>
            <ul className="space-y-1">{tasks.map((k) => (
              <li key={k.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                <input type="checkbox" checked={k.done} aria-label={k.text} className="h-4 w-4 accent-[var(--brand)]" onChange={() => saveTasks(tasks.map((a) => (a.id === k.id ? { ...a, done: !a.done } : a)))} />
                <span className={`flex-1 text-sm ${k.done ? "text-ink3 line-through" : ""}`}>{k.text}</span>
                <Badge tone={k.due <= TODAY ? "warn" : "ok"}>{k.due < TODAY ? "Просрочено" : k.due === TODAY ? "Сегодня" : k.due === addDays(TODAY, 1) ? "Завтра" : fmtDate(k.due)}</Badge>
                <button aria-label="Удалить задачу" className="text-ink3 hover:text-bad" onClick={() => saveTasks(tasks.filter((a) => a.id !== k.id))}><X size={14} /></button>
              </li>))}</ul>
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!newTask.trim()) return; saveTasks([...tasks, { id: `t${Date.now()}`, text: newTask.trim(), due: TODAY, done: false }]); setNewTask(""); }}>
              <Input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Новая задача на сегодня" aria-label="Новая задача" /><Button variant="soft" icon={Plus} type="submit">Добавить</Button>
            </form>
          </Card>
          <Card className="p-5">
            <p className="mb-3 text-[16px] font-bold">Последние сообщения</p>
            {msgs.length === 0 ? <p className="text-sm text-ink3">Новых сообщений нет</p> : <ul className="space-y-3">{msgs.map((h) => (
              <li key={h.id} className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-brand"><MessageCircle size={16} /></span>
                <div className="min-w-0 flex-1"><p className="text-sm font-bold">Родитель: {h.from}</p><p className="text-sm text-ink2">{h.text}</p></div>
                <div className="text-right"><p className="tnum text-xs text-ink3">{h.created.slice(11) || fmtDate(h.created)}</p><button className="mt-1 text-xs font-semibold text-brand" onClick={() => { setExtra((e) => ({ ...e, handoffs: e.handoffs.map((a) => (a.id === h.id ? { ...a, status: "done" } : a)) })); toast("Отмечено как отвеченное", "success", h.from); }}>Ответил</button></div></li>))}</ul>}
          </Card>
        </div>
      </div>
      <span className="hidden">{me?.id}</span>
    </>
  );
}

/* ======================= Приложение ученика ======================= */
type STab = "home" | "schedule" | "hw" | "profile";
export function StudentAppPage() {
  const { db, role } = useApp();
  const mine = myChildIds();
  const [sid, setSid] = useState(() => mine[0] || db.students[0]?.id || "");
  const s = db.students.find((a) => a.id === sid) ?? (role === "student" ? undefined : db.students[0]);
  if (!s) return <EmptyState title="К учётной записи не привязан ученик" text="Обратитесь в администрацию школы." />;
  if (role === "student") return <StudentMobile s={s} />;
  return (
    <>
      <PageHeader title="Кабинет ученика" sub="Мобильное приложение ученика: расписание, домашние задания, оценки" />
      <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
        <StudentMobile s={s} key={s.id} />
        <Card className="h-fit p-5"><Field label="Ученик"><Select value={s.id} onChange={(e) => setSid(e.target.value)}>{[...db.students].sort((a, b) => a.fullName.localeCompare(b.fullName)).map((d) => <option key={d.id} value={d.id}>{d.fullName} · {d.classId}</option>)}</Select></Field><p className="mt-2 text-xs text-ink3">Так приложение выглядит у выбранного ученика. Ученик входит под своей учётной записью с ролью «Ученик».</p></Card>
      </div>
    </>
  );
}

function StudentMobile({ s }: { s: Student }) {
  const { db, logout, role } = useApp();
  const [tab, setTab] = useState<STab>("home");
  const dow = dowOf(TODAY);
  const today = db.schedule.filter((a) => a.classId === s.classId && a.day === dow).sort((a, b) => a.slot - b.slot);
  const hw = db.homework.filter((h) => h.classId === s.classId && h.status !== "checked").sort((a, b) => a.due.localeCompare(b.due));
  const now = nowHM();
  const sub = (id: string) => db.subjects.find((z) => z.id === id);
  const subs = useMemo(() => [...new Set(db.schedule.filter((a) => a.classId === s.classId).map((a) => a.subjectId))], [db.schedule, s.classId]);
  const lessonRow = (l: (typeof today)[number]) => { const start = SLOT_TIMES[l.slot], end = addMin(start, LESSON_MIN), done = now >= end; return (
    <li key={l.id} className="flex items-center gap-3 py-2"><span className={`grid h-6 w-6 place-items-center rounded-md ${done ? "bg-brand text-white" : "border border-line text-transparent"}`}><Check size={14} strokeWidth={3} /></span>
      <div className="flex-1"><p className="text-sm font-bold">{sub(l.subjectId)?.name ?? "—"}</p><p className="tnum text-xs text-ink3">{start} — {end}</p></div><span className="text-xs text-ink2">каб. {l.room}</span></li>); };
  return (
    <PhoneFrame nav={<BottomNav<STab> value={tab} onChange={setTab} items={[["home", Home, "Главная"], ["schedule", CalendarDays, "Расписание"], ["hw", BookOpen, "ДЗ", hw.length], ["profile", User, "Профиль"]]} />}>
      <AppHeader subtitle="Кабинет ученика" />
      {tab === "home" && (<div className="space-y-3">
        <div><p className="text-[22px] font-bold">Привет, {s.first}! 👋</p><p className="text-sm text-ink2">{s.classId} класс</p></div>
        <Tile><p className="mb-1 text-sm font-bold">Сегодня, {shortDate(TODAY)}</p>{today.length ? <ul className="divide-y divide-line2">{today.map(lessonRow)}</ul> : <p className="py-3 text-sm text-ink3">Уроков нет — выходной</p>}</Tile>
        <Tile><div className="mb-1 flex items-center justify-between"><p className="text-sm font-bold">Домашние задания</p>{hw.length > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1.5 text-[11px] font-bold text-white">{hw.length}</span>}</div>
          {hw.slice(0, 3).map((h) => <div key={h.id} className="flex items-start gap-3 border-t border-line2 py-2 first:border-0"><span className="mt-0.5 grid h-7 w-7 place-items-center rounded-lg bg-warn-50 text-warn"><BookOpen size={14} /></span><div className="min-w-0"><p className="text-sm font-bold">{sub(h.subjectId)?.name}</p><p className="truncate text-xs text-ink2">{h.title}</p></div></div>)}
          {!hw.length && <p className="py-2 text-sm text-ink3">Заданий нет</p>}</Tile>
      </div>)}
      {tab === "schedule" && (<div className="space-y-3"><p className="text-lg font-bold">Расписание на неделю</p>{[1, 2, 3, 4, 5].map((d) => { const list = db.schedule.filter((a) => a.classId === s.classId && a.day === d).sort((a, b) => a.slot - b.slot); return (
        <Tile key={d} className={d === dow ? "border-brand" : ""}><p className="mb-1 text-sm font-bold">{["Понедельник", "Вторник", "Среда", "Четверг", "Пятница"][d - 1]}{d === dow && <span className="ml-2 text-xs font-semibold text-brand">сегодня</span>}</p>
          <ul>{list.map((l) => <li key={l.id} className="flex justify-between py-1 text-sm"><span>{sub(l.subjectId)?.name}</span><span className="tnum text-xs text-ink3">{SLOT_TIMES[l.slot]} · {l.room}</span></li>)}</ul></Tile>); })}</div>)}
      {tab === "hw" && (<div className="space-y-3"><p className="text-lg font-bold">Домашние задания</p>{hw.length ? hw.map((h) => (
        <Tile key={h.id}><div className="flex items-center justify-between"><p className="text-sm font-bold">{sub(h.subjectId)?.name}</p><Badge tone={h.due < TODAY ? "bad" : h.due === TODAY ? "warn" : "gray"}>до {fmtDate(h.due)}</Badge></div><p className="mt-1 text-sm text-ink2">{h.title}</p></Tile>)) : <p className="text-sm text-ink3">Заданий нет</p>}</div>)}
      {tab === "profile" && (<div className="space-y-3">
        <Tile className="flex items-center gap-3"><Avatar name={shortName(s)} size={48} /><div><p className="font-bold">{s.fullName}</p><p className="text-sm text-ink2">{s.classId} класс · ID {s.id}</p></div></Tile>
        <Tile><p className="mb-2 text-sm font-bold">Оценки</p>{subs.map((sj) => { const g = [4, 5, 6, 7].map((i) => gradeOf(db, s.classId, sj, s.id, i)); return (
          <div key={sj} className="flex items-center gap-2 py-1"><span className="flex-1 truncate text-sm">{sub(sj)?.name}</span>{g.map((v, i) => <span key={i} className={`grid h-6 w-6 place-items-center rounded-md text-xs font-bold ${GRADE_TONE[v]}`}>{v || "·"}</span>)}</div>); })}</Tile>
        <Tile className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-bold"><Trophy size={16} className="text-warn" />Посещаемость уроков</span><span className="tnum font-bold">{s.lessonPct}%</span></Tile>
        {role === "student" && <Button className="w-full" icon={LogOut} onClick={logout}>Выйти</Button>}
      </div>)}
    </PhoneFrame>
  );
}
