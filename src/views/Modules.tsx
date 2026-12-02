"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ArrowDownRight, BellRing, BookOpen, BookPlus, Check, CircleDollarSign, Clock3, MessageCircle, Plus, Trophy, Users, X } from "lucide-react";
import { useApp } from "@/lib/store";
import { setExtra, useExtra, type Club, type Question, type Quiz } from "@/lib/extra";
import { Avatar, Badge, Button, Card, CardHeader, CHART, Field, Input, Modal, PageHeader, Progress, Segmented, Select, StatCard, Tabs, tooltipStyle } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { addDays, fmtDate, nowHM, num, TODAY, DOW, hash, uzs } from "@/lib/utils";
import { myTeacherId } from "@/lib/app";
import { avgGrade, gradeOf, primaryGuardian, shortName, useMaps } from "./Students";

/* =============== Раннее предупреждение =============== */
interface RiskRow { id: string; name: string; classId: string; old: number; now: number; drop: number; pct: number; score: number; level: "high" | "mid" | "ok"; reasons: string[] }
export function EarlyWarningPage() {
  const { db, role, patch, toast } = useApp();
  const [lvl, setLvl] = useState("risk");
  const [done, setDone] = useState<Set<string>>(new Set());
  const mine = useMemo(() => (role === "teacher" ? new Set(db.schedule.filter((s) => s.teacherId === myTeacherId()).map((s) => s.classId)) : null), [role, db.schedule]);
  const rows = useMemo<RiskRow[]>(() => {
    const subsByClass: Record<string, string[]> = {};
    db.classes.forEach((c) => (subsByClass[c.id] = [...new Set(db.schedule.filter((x) => x.classId === c.id).map((x) => x.subjectId))].slice(0, 5)));
    return db.students.filter((s) => !mine || mine.has(s.classId)).map((s) => {
      const subs = subsByClass[s.classId] ?? [];
      const avg = (a: number, b: number) => avgGrade(subs.flatMap((sj) => [...Array(b - a)].map((_, i) => gradeOf(db, s.classId, sj, s.id, a + i))));
      const old = avg(0, 4), now = avg(4, 8), drop = old && now ? old - now : 0, pct = s.lessonPct;
      const score = Math.max(0, drop) * 28 + Math.max(0, 92 - pct) * 1.8 + (s.today.late ? 2 : 0) + (s.today.state === "absent" && !s.today.excused ? 4 : 0) + (s.payStatus === "overdue" ? 3 : 0);
      const reasons: string[] = [];
      if (drop >= 0.4) reasons.push(`Оценки упали на ${drop.toFixed(1)}`);
      if (pct < 88) reasons.push(`Пропуски: посещаемость ${pct}%`);
      if (s.today.late) reasons.push("Опоздание сегодня");
      if (s.today.state === "absent" && !s.today.excused) reasons.push("Отсутствует без причины");
      if (s.payStatus === "overdue") reasons.push("Долг по оплате");
      return { id: s.id, name: shortName(s), classId: s.classId, old, now, drop, pct, score, level: score >= 16 ? "high" : score >= 8 ? "mid" : "ok", reasons };
    });
  }, [db, mine]);
  const data = rows.filter((r) => (lvl === "risk" ? r.level !== "ok" : lvl === "all" ? true : r.level === lvl));
  const high = rows.filter((r) => r.level === "high").length, mid = rows.filter((r) => r.level === "mid").length;
  const byClass = useMemo(() => db.classes.filter((c) => !mine || mine.has(c.id)).map((c) => ({ c: c.id, high: rows.filter((r) => r.classId === c.id && r.level === "high").length, mid: rows.filter((r) => r.classId === c.id && r.level === "mid").length })), [db.classes, rows, mine]);
  const act = (r: RiskRow, kind: "parent" | "talk") => {
    const s = db.students.find((x) => x.id === r.id)!;
    if (kind === "parent") patch((d) => ({ ...d, notifications: [{ id: `N-${Date.now()}`, studentId: s.id, kind: "Сообщение администрации", channel: "telegram", date: TODAY, time: nowHM(), status: "pending", to: primaryGuardian(s)?.phone ?? "", text: `Уважаемый родитель! Мы заметили: ${r.reasons.join("; ").toLowerCase()}. Давайте обсудим, как помочь ${s.first}.` }, ...d.notifications] }));
    setDone(new Set([...done, r.id + kind]));
    toast(kind === "parent" ? "Родитель уведомлён" : "Беседа с классным руководителем назначена", "success", r.name);
  };
  const cols = useMemo<ColumnDef<RiskRow>[]>(() => [
    { accessorKey: "name", header: "Ученик", cell: ({ row: { original: r } }) => <Link href={`/students/${r.id}`} className="flex items-center gap-3"><Avatar name={r.name} size={30} /><span className="font-medium">{r.name}</span></Link> },
    { accessorKey: "classId", header: "Класс", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { id: "g", header: "Оценки (было → стало)", accessorFn: (r) => r.drop, cell: ({ row: { original: r } }) => <span className="tnum inline-flex items-center gap-1">{r.old.toFixed(1)} → <b className={r.drop >= 0.4 ? "text-bad" : ""}>{r.now.toFixed(1)}</b>{r.drop >= 0.4 && <ArrowDownRight size={14} className="text-bad" />}</span> },
    { accessorKey: "pct", header: "Посещ. уроков", cell: ({ getValue }) => <span className={`tnum ${Number(getValue()) < 88 ? "font-semibold text-bad" : ""}`}>{String(getValue())}%</span> },
    { id: "r", header: "Причины", enableSorting: false, accessorFn: (r) => r.reasons.join(", "), cell: ({ row: { original: r } }) => <div className="flex max-w-72 flex-wrap gap-1">{r.reasons.map((x) => <Badge key={x} tone="gray">{x}</Badge>)}</div> },
    { accessorKey: "score", header: "Риск", cell: ({ row: { original: r } }) => <Badge tone={r.level === "high" ? "bad" : r.level === "mid" ? "warn" : "ok"} dot>{r.level === "high" ? "Высокий" : r.level === "mid" ? "Средний" : "Норма"} · {r.score.toFixed(0)}</Badge> },
    { id: "a", header: "", enableSorting: false, cell: ({ row: { original: r } }) => <div className="flex gap-1.5"><Button size="sm" icon={done.has(r.id + "parent") ? Check : BellRing} disabled={done.has(r.id + "parent")} onClick={() => act(r, "parent")}>Родителю</Button><Button size="sm" icon={done.has(r.id + "talk") ? Check : MessageCircle} disabled={done.has(r.id + "talk")} onClick={() => act(r, "talk")}>Беседа</Button></div> },
  ], [done]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <PageHeader title="Раннее предупреждение" sub="Система находит учеников, у которых падает успеваемость или растут пропуски, пока ещё можно помочь" />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Высокий риск" value={high} sub="нужна беседа в течение недели" icon={AlertTriangle} tone="bad" /><StatCard label="Средний риск" value={mid} sub="наблюдаем" icon={Clock3} tone="warn" delay={40} />
        <StatCard label="Под наблюдением" value={`${Math.round(((high + mid) / Math.max(1, rows.length)) * 100)}%`} sub={`из ${rows.length} учеников`} icon={Users} tone="brand" delay={80} />
        <StatCard label="Средняя посещаемость" value={`${Math.round(rows.reduce((a, r) => a + r.pct, 0) / Math.max(1, rows.length))}%`} sub="уроков, семестр" icon={Check} tone="ok" delay={120} />
      </div>
      <Card className="mb-4"><CardHeader title="Риск по классам" sub="Сколько учеников в зоне внимания" />
        <div className="h-48 px-2 pb-3"><ResponsiveContainer width="100%" height="100%"><BarChart data={byClass} margin={{ left: -14, right: 12 }}><CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="c" tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} interval={0} /><YAxis tick={{ fontSize: 11, fill: CHART.axis }} axisLine={false} tickLine={false} allowDecimals={false} /><RTooltip contentStyle={tooltipStyle} cursor={{ fill: "#f1f5f9" }} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="high" name="Высокий" stackId="a" fill={CHART.bad} /><Bar dataKey="mid" name="Средний" stackId="a" fill={CHART.warn} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      <DataTable data={data} columns={cols} pageSize={10} initialSort={[{ id: "score", desc: true }]} searchText={(r) => `${r.name} ${r.classId}`}
        filters={<div className="w-44"><Select value={lvl} onChange={(e) => setLvl(e.target.value)} aria-label="Уровень"><option value="risk">Только в зоне риска</option><option value="high">Высокий</option><option value="mid">Средний</option><option value="all">Все ученики</option></Select></div>}
        exportName="rannee-preduprezhdenie" exportRow={(r) => ({ Ученик: r.name, Класс: r.classId, "Было": r.old.toFixed(2), "Стало": r.now.toFixed(2), "Посещ., %": r.pct, Риск: r.score.toFixed(0), Причины: r.reasons.join("; ") })} />
      <p className="mt-3 text-xs text-ink3">Риск = падение среднего балла (последние 4 оценки против предыдущих 4) + пропуски уроков + опоздания и долг. Веса настраиваются.</p>
    </>
  );
}

/* =============== Тесты и олимпиады =============== */
export function TestsPage() {
  const { db, toast } = useApp();
  const x = useExtra();
  const { sub } = useMaps();
  const [tab, setTab] = useState<"test" | "olympiad" | "results">("test");
  const [take, setTake] = useState<Quiz | null>(null);
  const [view, setView] = useState<Quiz | null>(null);
  const [create, setCreate] = useState(false);
  const list = x.quizzes.filter((z) => z.kind === tab);
  const stat = (z: Quiz) => { const r = x.results.filter((a) => a.quizId === z.id); return { n: r.length, avg: r.length ? Math.round((r.reduce((a, b) => a + b.score / b.total, 0) / r.length) * 100) : 0 }; };
  const cols = useMemo<ColumnDef<(typeof x.results)[number]>[]>(() => [
    { id: "s", header: "Ученик", accessorFn: (r) => db.students.find((s) => s.id === r.studentId)?.fullName, cell: ({ row: { original: r } }) => { const s = db.students.find((a) => a.id === r.studentId)!; return <Link href={`/students/${s.id}`} className="font-medium text-brand hover:underline">{shortName(s)} <span className="text-ink3">· {s.classId}</span></Link>; } },
    { id: "q", header: "Тест / олимпиада", accessorFn: (r) => x.quizzes.find((z) => z.id === r.quizId)?.title },
    { id: "sc", header: "Балл", accessorFn: (r) => r.score / r.total, cell: ({ row: { original: r } }) => <Badge tone={r.score / r.total >= 0.8 ? "ok" : r.score / r.total >= 0.5 ? "warn" : "bad"}>{r.score}/{r.total} · {Math.round((r.score / r.total) * 100)}%</Badge> },
    { accessorKey: "place", header: "Место", cell: ({ getValue }) => (getValue() ? <Badge tone="warn"><Trophy size={11} />{String(getValue())}</Badge> : <span className="text-ink3">—</span>) },
    { accessorKey: "date", header: "Дата", cell: ({ getValue }) => fmtDate(String(getValue())) },
  ], [db.students, x.quizzes]);
  return (
    <>
      <PageHeader title="Тесты и олимпиады" sub="Автоматическая проверка, результаты сразу попадают в профиль ученика" actions={<><Segmented value={tab} onChange={setTab} options={[{ value: "test", label: "Тесты" }, { value: "olympiad", label: "Олимпиады" }, { value: "results", label: "Все результаты" }]} /><Button variant="primary" icon={Plus} onClick={() => setCreate(true)}>Создать</Button></>} />
      {tab === "results" ? <DataTable data={x.results} columns={cols} pageSize={12} searchText={(r) => `${db.students.find((s) => s.id === r.studentId)?.fullName} ${x.quizzes.find((z) => z.id === r.quizId)?.title}`} exportName="rezultaty-testov" exportRow={(r) => ({ Ученик: db.students.find((s) => s.id === r.studentId)?.fullName ?? "", Тест: x.quizzes.find((z) => z.id === r.quizId)?.title ?? "", Балл: `${r.score}/${r.total}`, Место: r.place ?? "" })} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((z) => { const st = stat(z); return (
          <Card key={z.id} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-2"><Badge tone={z.status === "open" ? "ok" : z.status === "upcoming" ? "brand" : "gray"} dot>{z.status === "open" ? "Идёт" : z.status === "upcoming" ? "Скоро" : "Завершён"}</Badge><span className="text-xs text-ink3">{fmtDate(z.date)}</span></div>
            <h3 className="mt-3 text-[17px] font-semibold leading-snug">{z.title}</h3>
            <p className="mt-1 text-sm text-ink2">{sub.get(z.subjectId)?.name} · {z.grade} кл. · {z.questions.length} вопр. · {z.duration} мин</p>
            <div className="mt-4 flex items-center gap-4 text-sm"><span><b className="tnum">{st.n}</b> <span className="text-ink3">участников</span></span><span><b className="tnum">{st.avg}%</b> <span className="text-ink3">средний балл</span></span></div>
            <Progress value={st.avg} className="mt-2" tone={st.avg >= 70 ? "ok" : "warn"} />
            <div className="mt-auto flex gap-2 pt-4"><Button size="sm" variant="primary" disabled={z.status === "upcoming"} onClick={() => setTake(z)}>{z.kind === "olympiad" ? "Участвовать" : "Пройти тест"}</Button><Button size="sm" onClick={() => setView(z)}>Результаты</Button>{z.status === "upcoming" && <Button size="sm" variant="ghost" onClick={() => toast("Регистрация открыта, родители уведомлены", "success", z.title)}>Регистрация</Button>}</div>
          </Card>); })}</div>)}
      <TakeModal quiz={take} onClose={() => setTake(null)} />
      <Modal open={!!view} onClose={() => setView(null)} title={view?.title ?? ""} sub="Результаты" size="lg">
        {view && <ul className="divide-y divide-line2">{[...x.results.filter((r) => r.quizId === view.id)].sort((a, b) => b.score - a.score).slice(0, 25).map((r, i) => { const s = db.students.find((a) => a.id === r.studentId)!; return <li key={r.id} className="flex items-center gap-3 py-2 text-sm"><span className="tnum w-6 text-ink3">{i + 1}</span><Avatar name={shortName(s)} size={26} /><span className="flex-1 font-medium">{shortName(s)} <span className="text-ink3">· {s.classId}</span></span>{r.place && <Badge tone="warn"><Trophy size={11} />{r.place}</Badge>}<span className="tnum">{r.score}/{r.total}</span></li>; })}</ul>}
      </Modal>
      <CreateQuiz open={create} onClose={() => setCreate(false)} />
    </>
  );
}

function TakeModal({ quiz, onClose }: { quiz: Quiz | null; onClose: () => void }) {
  const { db, toast } = useApp();
  const [sid, setSid] = useState(""), [qs, setQs] = useState(""), [ans, setAns] = useState<Record<string, number>>({}), [res, setRes] = useState<{ score: number } | null>(null);
  const hits = qs.length >= 2 ? db.students.filter((s) => s.fullName.toLowerCase().includes(qs.toLowerCase())).slice(0, 5) : [];
  const stu = db.students.find((s) => s.id === sid);
  const close = () => { setSid(""); setQs(""); setAns({}); setRes(null); onClose(); };
  const finish = () => {
    if (!quiz || !stu) return;
    const score = quiz.questions.filter((q) => ans[q.id] === q.correct).length;
    setExtra((x) => {
      const results = [...x.results.filter((r) => !(r.quizId === quiz.id && r.studentId === stu.id)), { id: `R-${Date.now()}`, quizId: quiz.id, studentId: stu.id, score, total: quiz.questions.length, date: TODAY }];
      if (quiz.kind === "olympiad") { results.filter((r) => r.quizId === quiz.id).forEach((r) => (r.place = undefined)); results.filter((r) => r.quizId === quiz.id).sort((a, b) => b.score - a.score).slice(0, 3).forEach((r, i) => (r.place = i + 1)); }
      return { ...x, results };
    });
    setRes({ score });
    toast("Работа проверена автоматически", "success", `${shortName(stu)}: ${score} из ${quiz.questions.length} — результат в профиле`);
  };
  return (
    <Modal open={!!quiz} onClose={close} size="lg" title={quiz?.title ?? ""} sub={res ? "Результат" : "Выберите ученика и ответьте на вопросы"}
      footer={res ? <><Link href={`/students/${sid}`}><Button>Открыть профиль</Button></Link><Button variant="primary" onClick={close}>Готово</Button></> : <><Button onClick={close}>Отмена</Button><Button variant="primary" disabled={!stu || Object.keys(ans).length < (quiz?.questions.length ?? 0)} onClick={finish}>Завершить и проверить</Button></>}>
      {quiz && (res ? (
        <div className="space-y-3"><div className="rounded-xl bg-brand-50 p-4 text-center"><p className="font-serif text-4xl font-semibold text-brand">{res.score}/{quiz.questions.length}</p><p className="text-sm text-ink2">{Math.round((res.score / quiz.questions.length) * 100)}% правильных ответов</p></div>
          {quiz.questions.map((q, i) => <div key={q.id} className="flex items-start gap-2 text-sm">{ans[q.id] === q.correct ? <Check size={16} className="mt-0.5 text-ok" /> : <X size={16} className="mt-0.5 text-bad" />}<span>{i + 1}. {q.text} <span className="text-ink3">— верно: {q.options[q.correct]}</span></span></div>)}</div>
      ) : (
        <div className="space-y-5">
          <Field label="Ученик">{stu ? <div className="flex items-center gap-2 rounded-lg border border-line p-2"><Avatar name={shortName(stu)} size={26} /><span className="text-sm font-medium">{stu.fullName}</span><button className="ml-auto text-xs text-brand" onClick={() => setSid("")}>Изменить</button></div> : <div className="relative"><Input value={qs} onChange={(e) => setQs(e.target.value)} placeholder="Начните вводить ФИО…" />{hits.length > 0 && <div className="absolute z-10 mt-1 w-full rounded-xl border border-line bg-white p-1 shadow-xl">{hits.map((s) => <button key={s.id} onClick={() => setSid(s.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50">{s.fullName}<span className="ml-auto text-xs text-ink3">{s.classId}</span></button>)}</div>}</div>}</Field>
          {quiz.questions.map((q, i) => (<div key={q.id}><p className="mb-2 text-sm font-medium">{i + 1}. {q.text}</p><div className="grid gap-2 sm:grid-cols-2">{q.options.map((o, k) => <button key={k} onClick={() => setAns({ ...ans, [q.id]: k })} className={`rounded-lg border px-3 py-2 text-left text-sm transition ${ans[q.id] === k ? "border-brand bg-brand-50 text-brand" : "border-line hover:bg-slate-50"}`}>{o}</button>)}</div></div>))}
        </div>))}
    </Modal>
  );
}

/** Пустой вопрос. id — последовательный счётчик: без Math.random и без побочных эффектов во время рендера. */
let questionSeq = 0;
const blank = (): Question => ({ id: `q${++questionSeq}`, text: "", options: ["", "", "", ""], correct: 0 });

function CreateQuiz({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, toast } = useApp();
  const [title, setTitle] = useState(""), [subj, setSubj] = useState("math"), [kind, setKind] = useState<"test" | "olympiad">("test"), [qsn, setQsn] = useState<Question[]>(() => [blank()]);
  const save = () => {
    const valid = qsn.filter((q) => q.text.trim() && q.options.every((o) => o.trim()));
    if (!title.trim() || !valid.length) { toast("Укажите название и хотя бы один полный вопрос", "error"); return; }
    setExtra((x) => ({ ...x, quizzes: [{ id: `Q-${Date.now()}`, title, subjectId: subj, grade: "1–11", kind, date: TODAY, status: "open", duration: 20, questions: valid }, ...x.quizzes] }));
    toast("Тест создан и открыт для учеников", "success", title); setTitle(""); setQsn([blank()]); onClose();
  };
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Новый тест / олимпиада" footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" onClick={save}>Создать</Button></>}>
      <div className="grid gap-4 sm:grid-cols-3"><Field label="Название" className="sm:col-span-3"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Предмет"><Select value={subj} onChange={(e) => setSubj(e.target.value)}>{db.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="Тип"><Select value={kind} onChange={(e) => setKind(e.target.value as "test")}><option value="test">Тест</option><option value="olympiad">Олимпиада</option></Select></Field></div>
      {qsn.map((q, i) => (<div key={q.id} className="mt-4 rounded-xl border border-line p-3"><Field label={`Вопрос ${i + 1}`}><Input value={q.text} onChange={(e) => setQsn(qsn.map((a) => (a.id === q.id ? { ...a, text: e.target.value } : a)))} /></Field>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">{q.options.map((o, k) => <div key={k} className="flex items-center gap-2"><input type="radio" aria-label={`Верный ответ ${k + 1}`} checked={q.correct === k} onChange={() => setQsn(qsn.map((a) => (a.id === q.id ? { ...a, correct: k } : a)))} className="accent-[var(--brand)]" /><Input value={o} placeholder={`Вариант ${k + 1}`} onChange={(e) => setQsn(qsn.map((a) => (a.id === q.id ? { ...a, options: a.options.map((p, j) => (j === k ? e.target.value : p)) } : a)))} /></div>)}</div></div>))}
      <Button className="mt-3" icon={Plus} onClick={() => setQsn([...qsn, blank()])}>Ещё вопрос</Button>
    </Modal>
  );
}

/* =============== Библиотека =============== */
export function LibraryPage() {
  const { db, toast } = useApp();
  const x = useExtra();
  const [tab, setTab] = useState("catalog");
  const [issue, setIssue] = useState<string | null>(null);
  const [add, setAdd] = useState(false);
  const active = x.loans.filter((l) => !l.returned);
  const overdue = active.filter((l) => l.due < TODAY);
  const out = (id: string) => active.filter((l) => l.bookId === id).length;
  const books = x.books.map((b) => ({ ...b, avail: b.copies - out(b.id) }));
  const cols = useMemo<ColumnDef<(typeof books)[number]>[]>(() => [
    { accessorKey: "title", header: "Книга", cell: ({ row: { original: b } }) => <div className="flex items-center gap-3"><span className="grid h-9 w-7 place-items-center rounded-sm bg-brand-50 text-brand"><BookOpen size={14} /></span><div><p className="font-medium">{b.title}</p><p className="text-xs text-ink3">{b.author}, {b.year}</p></div></div> },
    { accessorKey: "category", header: "Раздел", cell: ({ getValue }) => <Badge>{String(getValue())}</Badge> }, { accessorKey: "isbn", header: "ISBN", cell: ({ getValue }) => <span className="tnum font-mono text-xs text-ink2">{String(getValue())}</span> },
    { accessorKey: "copies", header: "Экз." }, { accessorKey: "avail", header: "В наличии", cell: ({ getValue }) => <Badge tone={Number(getValue()) > 0 ? "ok" : "bad"} dot>{String(getValue())}</Badge> },
    { id: "a", header: "", enableSorting: false, cell: ({ row: { original: b } }) => <Button size="sm" disabled={b.avail < 1} onClick={() => setIssue(b.id)}>Выдать</Button> },
  ], []);
  const lcols = useMemo<ColumnDef<(typeof x.loans)[number]>[]>(() => [
    { id: "b", header: "Книга", accessorFn: (l) => x.books.find((b) => b.id === l.bookId)?.title, cell: ({ getValue }) => <span className="font-medium">{String(getValue())}</span> },
    { id: "s", header: "Читатель", accessorFn: (l) => db.students.find((s) => s.id === l.studentId)?.fullName, cell: ({ row: { original: l } }) => { const s = db.students.find((a) => a.id === l.studentId)!; return <Link href={`/students/${s.id}`} className="text-brand hover:underline">{shortName(s)} · {s.classId}</Link>; } },
    { accessorKey: "issued", header: "Выдана", cell: ({ getValue }) => fmtDate(String(getValue())) },
    { accessorKey: "due", header: "Вернуть до", cell: ({ row: { original: l } }) => <span className={!l.returned && l.due < TODAY ? "font-semibold text-bad" : ""}>{fmtDate(l.due)}</span> },
    { id: "st", header: "Статус", accessorFn: (l) => (l.returned ? 2 : l.due < TODAY ? 0 : 1), cell: ({ row: { original: l } }) => l.returned ? <Badge tone="ok">Возвращена {fmtDate(l.returned)}</Badge> : l.due < TODAY ? <Badge tone="bad" dot>Просрочена {Math.round((Date.parse(TODAY) - Date.parse(l.due)) / 864e5)} дн.</Badge> : <Badge tone="brand" dot>На руках</Badge> },
    { id: "a", header: "", enableSorting: false, cell: ({ row: { original: l } }) => !l.returned && <Button size="sm" icon={Check} onClick={() => { setExtra((e) => ({ ...e, loans: e.loans.map((a) => (a.id === l.id ? { ...a, returned: TODAY } : a)) })); toast("Книга возвращена", "success"); }}>Вернуть</Button> },
  ], [x.books, db.students, toast]);
  return (
    <>
      <PageHeader title="Библиотека" sub="Каталог, выдача и возврат книг" actions={<Button variant="primary" icon={BookPlus} onClick={() => setAdd(true)}>Добавить книгу</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Названий" value={x.books.length} sub={`${num(x.books.reduce((a, b) => a + b.copies, 0))} экземпляров`} icon={BookOpen} /><StatCard label="На руках" value={active.length} sub="сейчас выдано" icon={Users} tone="sky" delay={40} />
        <StatCard label="Просрочено" value={overdue.length} sub="нужно напомнить" icon={AlertTriangle} tone={overdue.length ? "bad" : "ok"} delay={80} /><StatCard label="Выдач в этом месяце" value={x.loans.filter((l) => l.issued >= "2026-11-01").length} sub="ноябрь" icon={Check} tone="ok" delay={120} />
      </div>
      <Card><div className="px-3"><Tabs value={tab} onChange={setTab} tabs={[{ value: "catalog", label: "Каталог", count: x.books.length }, { value: "loans", label: "Выдачи", count: active.length }, { value: "overdue", label: "Должники", count: overdue.length }]} /></div>
        <div className="p-4">{tab === "catalog" ? <DataTable data={books} columns={cols} pageSize={10} searchText={(b) => `${b.title} ${b.author} ${b.category} ${b.isbn}`} searchPlaceholder="Название, автор, ISBN…" /> : tab === "loans" ? <DataTable data={x.loans} columns={lcols} pageSize={10} initialSort={[{ id: "st", desc: false }]} searchText={(l) => `${x.books.find((b) => b.id === l.bookId)?.title} ${db.students.find((s) => s.id === l.studentId)?.fullName}`} /> : <DataTable data={overdue} columns={lcols} pageSize={10} empty="Просрочек нет" actions={<Button icon={BellRing} onClick={() => toast(`Напоминание отправлено: ${overdue.length} родителям`, "success")}>Напомнить всем</Button>} />}</div></Card>
      <IssueModal bookId={issue} onClose={() => setIssue(null)} />
      <AddBook open={add} onClose={() => setAdd(false)} />
    </>
  );
}
function IssueModal({ bookId, onClose }: { bookId: string | null; onClose: () => void }) {
  const { db, toast } = useApp();
  const x = useExtra();
  const [q, setQ] = useState(""), [sid, setSid] = useState("");
  const b = x.books.find((a) => a.id === bookId);
  const hits = q.length >= 2 ? db.students.filter((s) => s.fullName.toLowerCase().includes(q.toLowerCase())).slice(0, 5) : [];
  const s = db.students.find((a) => a.id === sid);
  const done = () => { setQ(""); setSid(""); onClose(); };
  return (
    <Modal open={!!b} onClose={done} title="Выдать книгу" sub={b?.title} footer={<><Button onClick={done}>Отмена</Button><Button variant="primary" disabled={!s} onClick={() => { setExtra((e) => ({ ...e, loans: [{ id: `LN-${Date.now()}`, bookId: b!.id, studentId: s!.id, issued: TODAY, due: addDays(TODAY, 14) }, ...e.loans] })); toast("Книга выдана на 14 дней", "success", `${shortName(s!)} · вернуть до ${fmtDate(addDays(TODAY, 14))}`); done(); }}>Выдать</Button></>}>
      <Field label="Читатель">{s ? <div className="flex items-center gap-2 rounded-lg border border-line p-2"><Avatar name={shortName(s)} size={26} /><span className="text-sm font-medium">{s.fullName}</span><button className="ml-auto text-xs text-brand" onClick={() => setSid("")}>Изменить</button></div> : <div className="relative"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ФИО ученика…" autoFocus />{hits.length > 0 && <div className="absolute z-10 mt-1 w-full rounded-xl border border-line bg-white p-1 shadow-xl">{hits.map((h) => <button key={h.id} onClick={() => setSid(h.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50">{h.fullName}<span className="ml-auto text-xs text-ink3">{h.classId}</span></button>)}</div>}</div>}</Field>
    </Modal>
  );
}
function AddBook({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useApp();
  const [f, setF] = useState({ title: "", author: "", year: "2024", category: "Классика", copies: "3" });
  return (
    <Modal open={open} onClose={onClose} title="Новая книга" footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" onClick={() => { if (!f.title.trim() || !f.author.trim()) { toast("Укажите название и автора", "error"); return; } setExtra((e) => ({ ...e, books: [{ id: `BK-${Date.now() % 100000}`, title: f.title, author: f.author, year: Number(f.year) || 2024, category: f.category, copies: Math.max(1, Number(f.copies) || 1), isbn: `978-9943-${Date.now() % 10000}-0` }, ...e.books] })); toast("Книга добавлена в каталог", "success", f.title); setF({ ...f, title: "", author: "" }); onClose(); }}>Добавить</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Название" className="sm:col-span-2"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field><Field label="Автор"><Input value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} /></Field><Field label="Год"><Input type="number" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} /></Field>
        <Field label="Раздел"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{["Классика", "Детская", "Учебник", "Наука", "Справочник"].map((c) => <option key={c}>{c}</option>)}</Select></Field><Field label="Экземпляров"><Input type="number" min={1} value={f.copies} onChange={(e) => setF({ ...f, copies: e.target.value })} /></Field></div>
    </Modal>
  );
}

/* =============== Кружки и секции =============== */
export function ClubsPage() {
  const { db, stats } = useApp();
  const x = useExtra();
  const { tea } = useMaps();
  const [open, setOpen] = useState<string | null>(null);
  const [add, setAdd] = useState(false);
  const revenue = x.clubs.reduce((a, c) => a + c.price * c.enrolled.length, 0);
  const att = x.clubs.flatMap((c) => Object.values(c.att).map((p) => p.length / Math.max(1, c.enrolled.length)));
  const club = x.clubs.find((c) => c.id === open);
  return (
    <>
      <PageHeader title="Кружки и секции" sub="Запись, расписание, оплата и посещаемость" actions={<Button variant="primary" icon={Plus} onClick={() => setAdd(true)}>Новый кружок</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Кружков" value={x.clubs.length} sub="работают сейчас" icon={Trophy} /><StatCard label="Занимаются" value={new Set(x.clubs.flatMap((c) => c.enrolled)).size} sub={`${Math.round((new Set(x.clubs.flatMap((c) => c.enrolled)).size / stats.total) * 100)}% учеников школы`} icon={Users} tone="sky" delay={40} />
        <StatCard label="Выручка в месяц" value={<span className="text-[22px]">{uzs(revenue, true)}</span>} sub="по текущей записи" icon={CircleDollarSign} tone="ok" delay={80} /><StatCard label="Посещаемость" value={`${att.length ? Math.round((att.reduce((a, b) => a + b, 0) / att.length) * 100) : 0}%`} sub="последние занятия" icon={Check} tone="warn" delay={120} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{x.clubs.map((c) => (
        <button key={c.id} onClick={() => setOpen(c.id)} className="text-left"><Card className="h-full p-4 transition hover:-translate-y-0.5">
          <div className="flex items-center justify-between"><Badge tone="brand">{DOW[c.day % 7]}, {c.time}</Badge><span className="tnum text-xs text-ink3">{num(c.price)}/мес</span></div>
          <h3 className="mt-3 text-[17px] font-semibold leading-snug">{c.name}</h3><p className="mt-1 text-xs text-ink2">{c.desc}</p>
          <p className="mt-3 text-xs text-ink3">{tea.get(c.teacherId)?.name} · {c.room}</p>
          <div className="mt-3 flex items-center justify-between text-xs"><span><b className="tnum text-sm">{c.enrolled.length}</b>/{c.capacity}</span>{c.enrolled.length >= c.capacity && <Badge tone="warn">Мест нет</Badge>}</div><Progress value={(c.enrolled.length / c.capacity) * 100} className="mt-1.5" tone={c.enrolled.length >= c.capacity ? "warn" : "brand"} />
        </Card></button>))}</div>
      {club && <ClubModal club={club} onClose={() => setOpen(null)} />}
      <AddClub open={add} onClose={() => setAdd(false)} />
      <span className="hidden">{db.students.length}</span>
    </>
  );
}
function ClubModal({ club, onClose }: { club: Club; onClose: () => void }) {
  const { db, addPayment, toast } = useApp();
  const [tab, setTab] = useState("members"), [q, setQ] = useState("");
  const dates = Object.keys(club.att).sort().reverse();
  const [date, setDate] = useState(dates[0] ?? TODAY);
  const present = new Set(club.att[date] ?? []);
  const hits = q.length >= 2 ? db.students.filter((s) => s.fullName.toLowerCase().includes(q.toLowerCase()) && !club.enrolled.includes(s.id)).slice(0, 5) : [];
  const paid = (sid: string) => hash(sid + club.id) % 10 > 2 || db.txns.some((t) => t.studentId === sid && t.note === `Кружок: ${club.name}, ноябрь`);
  const upd = (fn: (c: Club) => Club) => setExtra((e) => ({ ...e, clubs: e.clubs.map((c) => (c.id === club.id ? fn(c) : c)) }));
  const members = club.enrolled.map((id) => db.students.find((s) => s.id === id)!).filter(Boolean);
  return (
    <Modal open onClose={onClose} size="lg" title={club.name} sub={`${DOW[club.day % 7]} ${club.time} · ${club.room} · ${num(club.price)} UZS/мес`}>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "members", label: "Участники", count: members.length }, { value: "att", label: "Посещаемость" }, { value: "pay", label: "Оплата" }]} />
      <div className="pt-4">
        {tab === "members" && (<div><div className="relative mb-3"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={club.enrolled.length >= club.capacity ? "Мест нет" : "Записать ученика: ФИО…"} disabled={club.enrolled.length >= club.capacity} />{hits.length > 0 && <div className="absolute z-10 mt-1 w-full rounded-xl border border-line bg-white p-1 shadow-xl">{hits.map((s) => <button key={s.id} onClick={() => { upd((c) => ({ ...c, enrolled: [...c.enrolled, s.id] })); setQ(""); toast("Ученик записан в кружок", "success", `${shortName(s)} → ${club.name}`); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50">{s.fullName}<span className="ml-auto text-xs text-ink3">{s.classId}</span></button>)}</div>}</div>
          <ul className="divide-y divide-line2">{members.map((s) => <li key={s.id} className="flex items-center gap-3 py-2 text-sm"><Avatar name={shortName(s)} size={28} /><span className="flex-1 font-medium">{shortName(s)} <span className="text-ink3">· {s.classId}</span></span><Button size="sm" variant="ghost" icon={X} aria-label="Отчислить" onClick={() => upd((c) => ({ ...c, enrolled: c.enrolled.filter((i) => i !== s.id) }))} /></li>)}</ul></div>)}
        {tab === "att" && (<div><div className="mb-3 flex items-center gap-2"><div className="w-44"><Input type="date" value={date} max={TODAY} onChange={(e) => setDate(e.target.value)} aria-label="Дата занятия" /></div><Button size="sm" onClick={() => upd((c) => ({ ...c, att: { ...c.att, [date]: c.enrolled } }))}>Все присутствуют</Button><span className="ml-auto text-xs text-ink2">{present.size} из {members.length}</span></div>
          <ul className="divide-y divide-line2">{members.map((s) => <li key={s.id} className="flex items-center gap-3 py-2 text-sm"><input type="checkbox" className="accent-[var(--brand)]" aria-label={shortName(s)} checked={present.has(s.id)} onChange={(e) => upd((c) => ({ ...c, att: { ...c.att, [date]: e.target.checked ? [...(c.att[date] ?? []), s.id] : (c.att[date] ?? []).filter((i) => i !== s.id) } }))} /><span>{shortName(s)}</span><Badge className="ml-auto" tone={s.today.state === "absent" ? "warn" : "ok"}>{s.today.state === "absent" ? "сегодня нет в школе" : "в школе"}</Badge></li>)}</ul></div>)}
        {tab === "pay" && (<ul className="divide-y divide-line2">{members.map((s) => { const p = paid(s.id); return <li key={s.id} className="flex items-center gap-3 py-2 text-sm"><span className="flex-1 font-medium">{shortName(s)}</span><Badge tone={p ? "ok" : "bad"} dot>{p ? "Оплачено" : "Долг " + num(club.price)}</Badge>{!p && <Button size="sm" onClick={() => { addPayment({ studentId: s.id, amount: club.price, method: "Наличные", kind: "other", note: `Кружок: ${club.name}, ноябрь` }); toast("Оплата кружка принята", "success", shortName(s)); }}>Принять</Button>}</li>; })}</ul>)}
      </div>
    </Modal>
  );
}
function AddClub({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, toast } = useApp();
  const [f, setF] = useState({ name: "", teacherId: (db.teachers[0]?.id ?? ""), day: "2", time: "15:30", room: "101", price: "200000", capacity: "15" });
  return (
    <Modal open={open} onClose={onClose} title="Новый кружок" footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" onClick={() => { if (!f.name.trim()) { toast("Укажите название", "error"); return; } setExtra((e) => ({ ...e, clubs: [{ id: `CL-${Date.now() % 10000}`, name: f.name, teacherId: f.teacherId, day: Number(f.day), time: f.time, room: f.room, price: Number(f.price), capacity: Number(f.capacity), enrolled: [], desc: "Новый кружок", att: {} }, ...e.clubs] })); toast("Кружок создан", "success", f.name); setF({ ...f, name: "" }); onClose(); }}>Создать</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Название" className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Руководитель"><Select value={f.teacherId} onChange={(e) => setF({ ...f, teacherId: e.target.value })}>{db.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field><Field label="День"><Select value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })}>{["Пн", "Вт", "Ср", "Чт", "Пт"].map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</Select></Field>
        <Field label="Время"><Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field><Field label="Кабинет"><Select value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })}>{db.rooms.map((r) => <option key={r.id}>{r.name}</option>)}</Select></Field>
        <Field label="Цена, UZS/мес"><Input type="number" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field><Field label="Мест"><Input type="number" value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} /></Field></div>
    </Modal>
  );
}
