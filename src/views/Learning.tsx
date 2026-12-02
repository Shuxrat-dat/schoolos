"use client";
import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeftRight, CalendarPlus, ChevronLeft, ChevronRight, Download, FileSpreadsheet, Pencil, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/lib/store";
import type { Homework, Lesson, ScheduleItem } from "@/lib/types";
import { Avatar, Badge, Button, Card, Field, Input, Modal, PageHeader, Segmented, Select } from "@/components/ui";
import { readTable } from "@/lib/importStudents";
import { applyScheduleImport, buildScheduleImport, downloadScheduleTemplate, lessonsFromSchedule, type ScheduleImport } from "@/lib/importSchedule";
import { CrudPage, type FieldDef } from "@/components/CrudPage";
import { SLOT_TIMES } from "@/lib/seed";
import { myChildId } from "@/lib/app";
import { addDays, fmtDate, MONTHS, TODAY, DOW, nowHM } from "@/lib/utils";
import { avgGrade, gradeOf, GRADE_TONE, shortName, useMaps } from "./Students";

const DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт"];
const surname = (n: string) => n.split(" ")[0];

export function ScheduleGrid({ items, mode, onCell, onEmpty }: { items: ScheduleItem[]; mode: "class" | "teacher"; onCell?: (it: ScheduleItem) => void; onEmpty?: (day: number, slot: number) => void }) {
  const { db } = useApp();
  const { sub, tea } = useMaps();
  void db;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-separate border-spacing-1.5 text-sm">
      <thead><tr><th className="w-20" />{DAYS.map((d, i) => <th key={d} className={`pb-1 text-xs font-medium ${i === 0 ? "text-brand" : "text-ink3"}`}>{["Понедельник", "Вторник", "Среда", "Четверг", "Пятница"][i]}</th>)}</tr></thead>
      <tbody>{SLOT_TIMES.map((t, slot) => (
        <tr key={t}><td className="align-top pt-2 text-xs text-ink3"><span className="tnum font-medium text-ink2">{slot + 1} урок</span><br />{t}</td>
          {[1, 2, 3, 4, 5].map((day) => { const it = items.find((x) => x.day === day && x.slot === slot); const s = it && sub.get(it.subjectId); return (
            <td key={day} className="h-[62px] align-top">{it && s ? (
              <button onClick={() => onCell?.(it)} disabled={!onCell} className={`h-full w-full rounded-lg border-l-[3px] bg-slate-50 px-2.5 py-1.5 text-left transition ${onCell ? "hover:bg-brand-50" : ""}`} style={{ borderColor: s.color }}>
                <p className="truncate text-[13px] font-medium text-ink">{s.name}{it.substituted && <span className="ml-1 text-[10px] font-semibold text-warn">ЗАМЕНА</span>}</p>
                <p className="truncate text-[11px] text-ink3">{mode === "class" ? surname(tea.get(it.teacherId)?.name ?? "") : it.classId} · {it.room}</p>
              </button>) : onEmpty ? <button onClick={() => onEmpty(day, slot)} aria-label="Добавить урок" className="group grid h-full w-full place-items-center rounded-lg border border-dashed border-line text-ink3 transition hover:border-brand hover:bg-brand-50 hover:text-brand"><Plus size={16} className="opacity-40 group-hover:opacity-100" /></button> : <div className="h-full rounded-lg border border-dashed border-line" />}</td>); })}
        </tr>))}</tbody></table></div>
  );
}

/* ---------------- Schedule ---------------- */
export function SchedulePage() {
  const { db, role, upsert, patch, toast } = useApp();
  const { tea, sub, cls: clsMap } = useMaps();
  const [view, setView] = useState<"day" | "week" | "month">("week");
  const [by, setBy] = useState<"class" | "teacher">(role === "teacher" ? "teacher" : "class");
  const [cls, setCls] = useState(role === "parent" ? db.students.find((s) => s.id === myChildId())?.classId ?? (db.classes[0]?.id ?? "") : (db.classes[0]?.id ?? ""));
  const [teacher, setTeacher] = useState((db.teachers[0]?.id ?? ""));
  const [date, setDate] = useState(TODAY);
  const [edit, setEdit] = useState<ScheduleItem | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [imp, setImp] = useState(false);
  const [form, setForm] = useState({ subjectId: "", teacherId: "", room: "" });
  const canEdit = ["superadmin", "director", "deputy", "admin"].includes(role);
  const items = db.schedule.filter((x) => (by === "class" ? x.classId === cls : x.teacherId === teacher));
  const dow = (new Date(date + "T12:00:00").getDay() + 6) % 7 + 1;
  const open = (it: ScheduleItem) => { setIsNew(false); setEdit(it); setForm({ subjectId: it.subjectId, teacherId: it.teacherId, room: it.room }); };
  const openNew = (day: number, slot: number) => {
    if (!cls) { toast("Сначала создайте класс", "error"); return; }
    const prev = items.filter((x) => x.day === day).sort((a, b) => b.slot - a.slot)[0];
    setIsNew(true);
    setEdit({ id: `SC-${cls}-${day}-${slot}`, classId: cls, day, slot, subjectId: "", teacherId: "", room: "" });
    setForm({ subjectId: db.subjects[0]?.id ?? "", teacherId: "", room: prev?.room ?? clsMap.get(cls)?.room ?? "" });
  };
  const removeItem = () => { if (!edit) return; patch((d) => ({ ...d, schedule: d.schedule.filter((x) => x.id !== edit.id) })); toast("Урок удалён из расписания", "info"); setEdit(null); };
  const save = (substitute: boolean) => {
    if (!edit) return;
    if (isNew) {
      if (!form.subjectId) { toast("Выберите предмет", "error"); return; }
      upsert("schedule", { ...edit, ...form });
      toast("Урок добавлен", "success", `${edit.classId} · ${DAYS[edit.day - 1]} · ${edit.slot + 1} урок`);
      setEdit(null); return;
    }
    const changedTeacher = form.teacherId !== edit.teacherId;
    upsert("schedule", { ...edit, ...form, substituted: substitute || changedTeacher ? true : edit.substituted });
    if (changedTeacher) {
      const kids = db.students.filter((s) => s.classId === edit.classId);
      patch((d) => ({ ...d, notifications: [...kids.map((s, i) => ({ id: `N-${Date.now()}-${i}`, studentId: s.id, kind: "Изменение расписания", channel: "telegram" as const, date: TODAY, time: nowHM(), status: "pending" as const, to: s.guardians[0]?.phone ?? "", text: `Замена в расписании ${edit.classId}: ${DAYS[edit.day - 1]}, ${edit.slot + 1} урок — ${sub.get(form.subjectId)?.name}, учитель ${tea.get(form.teacherId)?.name}` })), ...d.notifications] }));
    }
    toast(changedTeacher ? "Учитель заменён, родители уведомлены" : "Расписание обновлено", "success", `${edit.classId} · ${DAYS[edit.day - 1]} · ${edit.slot + 1} урок`);
    setEdit(null);
  };
  const monthDays = useMemo(() => { const first = new Date("2026-11-01T12:00:00"); const lead = (first.getDay() + 6) % 7; return Array.from({ length: lead + 30 }, (_, i) => (i < lead ? null : i - lead + 1)); }, []);
  const dayLessons = items.filter((x) => x.day === dow).sort((a, b) => a.slot - b.slot);
  const conflict = !!edit && !!form.teacherId && db.schedule.some((x) => x.id !== edit.id && x.teacherId === form.teacherId && x.day === edit.day && x.slot === edit.slot);
  // Кабинет занят другим классом в то же время (лаборатории и спортзал общие, поэтому проверяем все помещения).
  const roomBusy = edit && form.room ? db.schedule.find((x) => x.id !== edit.id && x.room === form.room && x.day === edit.day && x.slot === edit.slot) : undefined;
  const roomConflict = !!roomBusy;
  return (
    <>
      <PageHeader title="Расписание" sub="Календарь уроков: день, неделя, месяц" actions={<>{canEdit && <Button icon={FileSpreadsheet} onClick={() => setImp(true)}>Загрузить из Excel</Button>}<Segmented value={view} onChange={setView} options={[{ value: "day", label: "День" }, { value: "week", label: "Неделя" }, { value: "month", label: "Месяц" }]} /></>} />
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-3.5">
        {role !== "parent" && <Segmented value={by} onChange={setBy} options={[{ value: "class", label: "По классу" }, { value: "teacher", label: "По учителю" }]} />}
        {by === "class" ? <div className="w-32"><Select value={cls} disabled={role === "parent"} onChange={(e) => setCls(e.target.value)} aria-label="Класс">{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></div>
          : <div className="w-64"><Select value={teacher} onChange={(e) => setTeacher(e.target.value)} aria-label="Учитель">{db.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></div>}
        {view === "day" && <div className="ml-auto flex items-center gap-1"><Button size="sm" icon={ChevronLeft} aria-label="Назад" onClick={() => setDate(addDays(date, -1))} /><span className="min-w-44 text-center text-sm font-medium">{DOW[new Date(date + "T12:00:00").getDay()]}, {fmtDate(date)}</span><Button size="sm" icon={ChevronRight} aria-label="Вперёд" onClick={() => setDate(addDays(date, 1))} /></div>}
        {by === "class" && <span className="ml-auto text-xs text-ink3">{clsMap.get(cls) ? `Классный руководитель: ${tea.get(clsMap.get(cls)!.teacherId)?.name}` : ""}</span>}
      </Card>

      {view === "week" && <Card className="p-3"><ScheduleGrid items={items} mode={by} onCell={canEdit ? open : undefined} onEmpty={canEdit && by === "class" ? openNew : undefined} />{canEdit && <p className="px-2 pb-1 pt-2 text-xs text-ink3">Нажмите на пустую клетку «+», чтобы добавить урок; на урок — чтобы изменить предмет, кабинет, заменить учителя или удалить. Всё расписание сразу — кнопка «Загрузить из Excel».</p>}</Card>}
      {view === "day" && (
        <Card className="p-2"><ul>{dow > 5 ? <li className="py-10 text-center text-sm text-ink3">Выходной день</li> : dayLessons.map((x) => { const s = sub.get(x.subjectId)!; return (
          <li key={x.id} className="flex items-center gap-4 rounded-lg px-4 py-3 hover:bg-slate-50"><span className="tnum w-14 text-sm font-medium text-ink2">{SLOT_TIMES[x.slot]}</span><span className="h-11 w-1.5 rounded-full" style={{ background: s.color }} />
            <div className="min-w-0 flex-1"><p className="font-medium">{s.name}{x.substituted && <Badge tone="warn" className="ml-2">Замена</Badge>}</p><p className="text-sm text-ink2">{by === "class" ? tea.get(x.teacherId)?.name : `Класс ${x.classId}`} · кабинет {x.room}</p></div>
            {canEdit && <Button size="sm" icon={Pencil} onClick={() => open(x)}>Изменить</Button>}</li>); })}</ul></Card>)}
      {view === "month" && (
        <Card className="p-4"><p className="mb-3 text-sm font-semibold">Ноябрь 2026 · {MONTHS[10]}</p>
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs text-ink3">{["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => <div key={d} className="py-1">{d}</div>)}
            {monthDays.map((d, i) => { if (!d) return <div key={i} />; const wd = i % 7; const n = wd < 5 ? items.filter((x) => x.day === wd + 1).length : 0; const iso = `2026-11-${String(d).padStart(2, "0")}`; return (
              <button key={i} disabled={wd > 4} onClick={() => { setDate(iso); setView("day"); }} className={`aspect-[1.3] rounded-lg border p-1.5 text-left transition ${iso === TODAY ? "border-brand bg-brand-50" : "border-line hover:bg-slate-50"} ${wd > 4 ? "bg-slate-50/60 opacity-60" : ""}`}><span className={`text-sm font-medium ${iso === TODAY ? "text-brand" : "text-ink"}`}>{d}</span>{n > 0 && <span className="mt-1 block text-[11px] text-ink2">{n} ур.</span>}</button>); })}</div></Card>)}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={isNew ? "Новый урок" : "Изменить урок"} sub={edit ? `${edit.classId} · ${DOW[(edit.day % 7)]} · ${edit.slot + 1} урок (${SLOT_TIMES[edit.slot]})` : ""}
        footer={<>{!isNew && <Button variant="ghost" icon={Trash2} className="sm:mr-auto" onClick={removeItem}>Удалить</Button>}<Button onClick={() => setEdit(null)}>Отмена</Button><Button variant="primary" icon={isNew ? Plus : ArrowLeftRight} disabled={conflict || roomConflict} onClick={() => save(false)}>{isNew ? "Добавить" : "Сохранить"}</Button></>}>
        <div className="grid gap-4">
          <Field label="Предмет"><Select value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>{db.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
          <Field label={isNew ? "Учитель" : "Учитель (замена)"} hint={conflict || isNew ? undefined : "При смене учителя родителям класса уйдёт уведомление"} error={conflict ? "Учитель занят в это время в другом классе" : undefined}><Select value={form.teacherId} onChange={(e) => setForm({ ...form, teacherId: e.target.value })}><option value="">— не выбран —</option>{db.teachers.filter((t) => t.status === "active" || t.id === edit?.teacherId).map((t) => <option key={t.id} value={t.id}>{t.name}{t.subjects[0] ? ` — ${t.subjects[0]}` : ""}</option>)}</Select></Field>
          <Field label="Кабинет" error={roomBusy ? `Кабинет занят: ${roomBusy.classId}, ${sub.get(roomBusy.subjectId)?.name ?? ""}` : undefined}><Input list="rooms-list" value={form.room} placeholder="Например: 201" onChange={(e) => setForm({ ...form, room: e.target.value })} /><datalist id="rooms-list">{db.rooms.map((r) => <option key={r.id} value={r.name} />)}</datalist></Field>
        </div>
      </Modal>
      {imp && <ScheduleImportModal onClose={() => setImp(false)} />}
    </>
  );
}

/** Загрузка всего расписания из Excel/CSV с предпросмотром и проверкой накладок. */
function ScheduleImportModal({ onClose }: { onClose: () => void }) {
  const { db, patch, toast } = useApp();
  const [res, setRes] = useState<{ name: string; r: ScheduleImport } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const pick = (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    readTable(f).then((rows) => setRes({ name: f.name, r: buildScheduleImport(rows, db) })).catch((e: Error) => setErr(e.message || "Не удалось прочитать файл"));
  };
  const r = res?.r;
  const apply = () => {
    if (!r?.items.length) return;
    patch((d) => applyScheduleImport(d, r));
    toast(`Загружено уроков: ${r.items.length}`, "success", `Классы: ${r.replaceClasses.join(", ")}`);
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Расписание из Excel" sub="Одна строка — один урок. Расписание классов из файла заменяется целиком" size="lg"
      footer={<><Button icon={Download} className="sm:mr-auto" onClick={downloadScheduleTemplate}>Шаблон</Button><Button onClick={onClose}>Отмена</Button><Button variant="primary" disabled={!r?.items.length} onClick={apply}>Загрузить {r?.items.length ? r.items.length : ""}</Button></>}>
      <div className="space-y-4 text-sm">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line p-6 text-center hover:bg-slate-50">
          <FileSpreadsheet size={26} className="text-brand" />
          <span className="font-medium">{res?.name || "Выберите файл (.xlsx или .csv)"}</span>
          <span className="text-xs text-ink3">Колонки: Класс, День (Пн или Понедельник), Урок (1–{SLOT_TIMES.length}), Предмет, Учитель, Кабинет. Новые предметы, учителя и классы создаются сами.</span>
          <input type="file" accept=".xlsx,.csv,.txt" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {err && <p role="alert" className="rounded-lg bg-bad-50 px-3 py-2 text-bad">{err}</p>}
        {r && <div className="space-y-2">
          <p><b>{r.items.length}</b> уроков для классов: <b>{r.replaceClasses.join(", ") || "—"}</b>.
            {r.classes.length > 0 && <> Новые классы: <b>{r.classes.map((c) => c.id).join(", ")}</b>.</>}
            {r.subjects.length > 0 && <> Новые предметы: <b>{r.subjects.map((x) => x.name).join(", ")}</b>.</>}
            {r.teachers.length > 0 && <> Новые учителя: <b>{r.teachers.map((x) => x.name).join(", ")}</b>.</>}</p>
          {r.warnings.length > 0 && <div className="max-h-32 overflow-auto rounded-lg bg-warn-50 p-3 text-xs text-warn"><p className="mb-1 font-semibold">Проверьте накладки:</p>{r.warnings.map((w) => <p key={w}>{w}</p>)}</div>}
          {r.skipped.length > 0 && <div className="max-h-32 overflow-auto rounded-lg bg-bad-50 p-3 text-xs text-bad">{r.skipped.map((x) => <p key={x.row}>Строка {x.row}: {x.reason}</p>)}</div>}
        </div>}
      </div>
    </Modal>
  );
}

/** Журнал уроков на период по расписанию: учителям остаётся только вписать темы. */
function LessonsFromSchedule() {
  const { db, patch, toast } = useApp();
  const monday = addDays(TODAY, -((new Date(TODAY + "T12:00:00").getDay() + 6) % 7));
  const [from, setFrom] = useState(monday);
  const [to, setTo] = useState(addDays(monday, 4));
  const [cls, setCls] = useState("all");
  const list = useMemo(() => (from && to && from <= to ? lessonsFromSchedule(db, from, to, cls) : []), [db, from, to, cls]);
  const create = () => { if (!list.length) return; patch((d) => ({ ...d, lessons: [...list, ...d.lessons] })); toast(`Создано уроков: ${list.length}`, "success", "Учителя заполнят темы в журнале"); };
  return (
    <Card className="mb-4 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold"><CalendarPlus size={16} className="text-brand" />Создать уроки по расписанию</p>
      <p className="mt-0.5 text-xs text-ink3">Записи в журнале на выбранные даты по расписанию классов. Уже созданные уроки не дублируются.</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Field label="С" className="w-40"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="По" className="w-40"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <Field label="Класс" className="w-36"><Select value={cls} onChange={(e) => setCls(e.target.value)}><option value="all">Все классы</option>{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></Field>
        <Button variant="primary" icon={CalendarPlus} disabled={!list.length} onClick={create}>{list.length ? `Создать ${list.length}` : db.schedule.length ? "Нечего создавать" : "Сначала заполните расписание"}</Button>
      </div>
    </Card>
  );
}

/* ---------------- Lessons ---------------- */
export function LessonsPage() {
  const { db, role } = useApp();
  const { sub, tea } = useMaps();
  const [fc, setFc] = useState("all"), [fst, setFst] = useState("all");
  const data = db.lessons.filter((l) => (fc === "all" || l.classId === fc) && (fst === "all" || l.status === fst)).sort((a, b) => (b.date + b.slot).localeCompare(a.date + a.slot));
  const ST: Record<string, ["ok" | "brand" | "warn", string]> = { conducted: ["ok", "Проведён"], planned: ["brand", "Запланирован"], replaced: ["warn", "Замена"] };
  const cols = useMemo<ColumnDef<Lesson>[]>(() => [
    { id: "d", header: "Дата / время", accessorFn: (l) => l.date + l.slot, cell: ({ row: { original: l } }) => <div><p className="font-medium">{fmtDate(l.date)}</p><p className="tnum text-xs text-ink3">{SLOT_TIMES[l.slot]} · {l.slot + 1} урок</p></div> },
    { accessorKey: "classId", header: "Класс", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { id: "s", header: "Предмет", accessorFn: (l) => sub.get(l.subjectId)?.name, cell: ({ row: { original: l } }) => <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: sub.get(l.subjectId)?.color }} />{sub.get(l.subjectId)?.name}</span> },
    { accessorKey: "topic", header: "Тема урока", cell: ({ getValue }) => getValue() ? <span className="block max-w-64 truncate">{String(getValue())}</span> : <span className="text-ink3">тема не указана</span> },
    { id: "t", header: "Учитель", accessorFn: (l) => tea.get(l.teacherId)?.name, cell: ({ getValue }) => <span className="text-ink2">{String(getValue())}</span> },
    { accessorKey: "status", header: "Статус", cell: ({ row: { original: l } }) => <Badge tone={ST[l.status][0]} dot>{ST[l.status][1]}</Badge> },
  ], [sub, tea]); // eslint-disable-line react-hooks/exhaustive-deps
  const fields: FieldDef[] = [
    { name: "date", label: "Дата", type: "date", required: true }, { name: "slot", label: "Урок №", type: "select", required: true, options: SLOT_TIMES.map((t, i) => ({ value: String(i), label: `${i + 1} (${t})` })) },
    { name: "classId", label: "Класс", type: "select", required: true, options: db.classes.map((c) => ({ value: c.id, label: c.id })) }, { name: "subjectId", label: "Предмет", type: "select", required: true, options: db.subjects.map((s) => ({ value: s.id, label: s.name })) },
    { name: "teacherId", label: "Учитель", type: "select", required: true, options: db.teachers.map((t) => ({ value: t.id, label: t.name })) }, { name: "status", label: "Статус", type: "select", required: true, options: [{ value: "planned", label: "Запланирован" }, { value: "conducted", label: "Проведён" }, { value: "replaced", label: "Замена" }] },
    { name: "topic", label: "Тема урока", required: true, full: true },
  ];
  return <CrudPage<Lesson> coll="lessons" title="Уроки" sub="Журнал проведённых и запланированных уроков" header={["superadmin", "director", "deputy", "admin"].includes(role) ? <LessonsFromSchedule /> : undefined} items={data} columns={cols} fields={fields} name={(l) => l.topic} addLabel="Добавить урок"
    makeNew={() => ({ id: `L-${Date.now() % 100000}`, date: TODAY, classId: db.classes[0]?.id ?? "", subjectId: db.subjects[0]?.id ?? "math", teacherId: (db.teachers[0]?.id ?? ""), topic: "", status: "planned", slot: 0 })}
    toForm={(l) => ({ ...l, slot: String(l.slot) })} fromForm={(v, o) => ({ ...o, ...(v as object), slot: Number(v.slot), id: o.id }) as Lesson} searchText={(l) => `${l.topic} ${l.classId} ${sub.get(l.subjectId)?.name} ${tea.get(l.teacherId)?.name}`}
    filters={<><div className="w-28"><Select value={fc} onChange={(e) => setFc(e.target.value)} aria-label="Класс"><option value="all">Все классы</option>{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></div><div className="w-40"><Select value={fst} onChange={(e) => setFst(e.target.value)} aria-label="Статус"><option value="all">Любой статус</option><option value="conducted">Проведённые</option><option value="planned">Запланированные</option><option value="replaced">Замены</option></Select></div></>}
    exportName="uroki" exportRow={(l) => ({ Дата: fmtDate(l.date), Класс: l.classId, Предмет: sub.get(l.subjectId)?.name ?? "", Тема: l.topic, Учитель: tea.get(l.teacherId)?.name ?? "", Статус: l.status })} />;
}

/* ---------------- Grades ---------------- */
function lastSchoolDays(n: number) { const out: string[] = []; let d = TODAY; while (out.length < n) { const w = new Date(d + "T12:00:00").getDay(); if (w >= 1 && w <= 5) out.unshift(d); d = addDays(d, -1); } return out; }
export function GradesPage() {
  const { db, role, patch, toast } = useApp();
  const { sub } = useMaps();
  const child = db.students.find((s) => s.id === myChildId())!;
  const [cls, setCls] = useState(role === "parent" ? child?.classId ?? (db.classes[0]?.id ?? "") : (db.classes[0]?.id ?? ""));
  const subs = useMemo(() => [...new Set(db.schedule.filter((x) => x.classId === cls).map((x) => x.subjectId))], [db.schedule, cls]);
  const [sj, setSj] = useState("");
  const subjectId = subs.includes(sj) ? sj : subs[0];
  const days = useMemo(() => lastSchoolDays(8), []);
  const students = db.students.filter((s) => s.classId === cls && (role !== "parent" || s.id === myChildId()));
  const cycle = (sid: string, i: number) => {
    const k = `${cls}|${subjectId}|${sid}|${i}`;
    const cur = gradeOf(db, cls, subjectId, sid, i);
    const nxt = cur >= 5 ? 2 : cur + 1;
    patch((d) => ({ ...d, grades: { ...d.grades, [k]: nxt } }));
  };
  const classAvg = avgGrade(students.flatMap((s) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => gradeOf(db, cls, subjectId, s.id, i))));
  return (
    <>
      <PageHeader title="Оценки" sub="Электронный журнал. Нажмите на оценку, чтобы изменить (2→3→4→5)." actions={role !== "parent" && <Button variant="primary" onClick={() => toast("Журнал сохранён", "success", `${cls} · ${sub.get(subjectId)?.name}`)}>Сохранить журнал</Button>} />
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-3.5"><div className="w-32"><Select value={cls} disabled={role === "parent"} onChange={(e) => setCls(e.target.value)} aria-label="Класс">{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></div>
        <div className="w-56"><Select value={subjectId} onChange={(e) => setSj(e.target.value)} aria-label="Предмет">{subs.map((s) => <option key={s} value={s}>{sub.get(s)?.name}</option>)}</Select></div>
        <span className="ml-auto text-sm text-ink2">Средний балл класса: <b className="tnum text-ink">{classAvg.toFixed(2)}</b></span></Card>
      <Card className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead className="bg-slate-50/70 text-xs text-ink2"><tr><th className="px-4 py-2.5 text-left font-medium">Ученик</th>{days.map((d) => <th key={d} className="px-1 py-2.5 text-center font-medium">{d.slice(8)}.{d.slice(5, 7)}</th>)}<th className="px-4 text-right font-medium">Средняя</th></tr></thead><tbody>
        {students.map((s) => { const g = days.map((_, i) => gradeOf(db, cls, subjectId, s.id, i)); const avg = avgGrade(g); return (
          <tr key={s.id} className="border-t border-line2"><td className="px-4 py-2"><div className="flex items-center gap-3"><Avatar name={shortName(s)} size={28} /><span className="font-medium">{shortName(s)}</span></div></td>
            {g.map((v, i) => <td key={i} className="px-1 text-center"><button disabled={role === "parent"} onClick={() => cycle(s.id, i)} aria-label={`Оценка ${v}`} className={`h-8 w-8 rounded-lg text-sm font-semibold transition active:scale-90 ${GRADE_TONE[v]}`}>{v || "·"}</button></td>)}
            <td className={`tnum px-4 text-right font-semibold ${avg >= 4.5 ? "text-ok" : avg < 3.2 ? "text-bad" : ""}`}>{avg.toFixed(2)}</td></tr>); })}</tbody></table></Card>
    </>
  );
}

/* ---------------- Homework ---------------- */
export function HomeworkPage() {
  const { db, role, patch, toast } = useApp();
  const { sub, tea } = useMaps();
  const [fc, setFc] = useState(role === "parent" ? db.students.find((s) => s.id === myChildId())?.classId ?? "all" : "all"), [fst, setFst] = useState("all");
  const data = db.homework.filter((h) => (fc === "all" || h.classId === fc) && (fst === "all" || h.status === fst)).sort((a, b) => b.due.localeCompare(a.due));
  const ST: Record<string, ["ok" | "brand" | "bad", string]> = { active: ["brand", "Активно"], checked: ["ok", "Проверено"], overdue: ["bad", "Просрочено"] };
  const cols = useMemo<ColumnDef<Homework>[]>(() => [
    { accessorKey: "classId", header: "Класс", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { id: "s", header: "Предмет", accessorFn: (h) => sub.get(h.subjectId)?.name, cell: ({ row: { original: h } }) => <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: sub.get(h.subjectId)?.color }} />{sub.get(h.subjectId)?.name}</span> },
    { accessorKey: "title", header: "Задание", cell: ({ getValue }) => <span className="block max-w-72 truncate font-medium">{String(getValue())}</span> },
    { id: "t", header: "Учитель", accessorFn: (h) => tea.get(h.teacherId)?.name, cell: ({ getValue }) => <span className="text-ink2">{String(getValue())}</span> },
    { accessorKey: "due", header: "Срок", cell: ({ getValue }) => <span className="tnum">{fmtDate(String(getValue()))}</span> },
    { id: "sub", header: "Сдали", accessorFn: (h) => h.submitted, cell: ({ row: { original: h } }) => <span className="tnum">{h.submitted}/{db.students.filter((s) => s.classId === h.classId).length}</span> },
    { accessorKey: "status", header: "Статус", cell: ({ row: { original: h } }) => <Badge tone={ST[h.status][0]} dot>{ST[h.status][1]}</Badge> },
  ], [sub, tea, db.students]); // eslint-disable-line react-hooks/exhaustive-deps
  const fields: FieldDef[] = [
    { name: "classId", label: "Класс", type: "select", required: true, options: db.classes.map((c) => ({ value: c.id, label: c.id })) }, { name: "subjectId", label: "Предмет", type: "select", required: true, options: db.subjects.map((s) => ({ value: s.id, label: s.name })) },
    { name: "teacherId", label: "Учитель", type: "select", required: true, options: db.teachers.map((t) => ({ value: t.id, label: t.name })) }, { name: "due", label: "Срок сдачи", type: "date", required: true },
    { name: "title", label: "Задание", type: "textarea", required: true, full: true }, { name: "status", label: "Статус", type: "select", required: true, options: [{ value: "active", label: "Активно" }, { value: "checked", label: "Проверено" }, { value: "overdue", label: "Просрочено" }] },
    { name: "submitted", label: "Сдали, чел.", type: "number", min: 0, max: 40 },
  ];
  return <CrudPage<Homework> coll="homework" title="Домашние задания" sub="Задания по классам и предметам" items={data} columns={cols} fields={fields} name={(h) => h.title} addLabel="Новое задание" noAdd={role === "parent"} noDelete={role === "parent"}
    makeNew={() => ({ id: `HW-${Date.now() % 100000}`, classId: db.classes[0]?.id ?? "", subjectId: db.subjects[0]?.id ?? "math", teacherId: (db.teachers[0]?.id ?? ""), title: "", due: addDays(TODAY, 3), status: "active", submitted: 0 })}
    onSaved={(h, isNew) => { if (!isNew) return; const kids = db.students.filter((s) => s.classId === h.classId); patch((d) => ({ ...d, notifications: [...kids.map((s, i) => ({ id: `N-${Date.now()}-${i}`, studentId: s.id, kind: "Домашнее задание", channel: "telegram" as const, date: TODAY, time: nowHM(), status: "pending" as const, to: s.guardians[0]?.phone ?? "", text: `Новое домашнее задание (${sub.get(h.subjectId)?.name}): ${h.title}. Срок: ${fmtDate(h.due)}` })), ...d.notifications] })); toast(`Родители класса ${h.classId} уведомлены`, "info", `${kids.length} семей`); }}
    searchText={(h) => `${h.title} ${h.classId} ${sub.get(h.subjectId)?.name}`}
    filters={<><div className="w-28"><Select value={fc} disabled={role === "parent"} onChange={(e) => setFc(e.target.value)} aria-label="Класс"><option value="all">Все классы</option>{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></div><div className="w-40"><Select value={fst} onChange={(e) => setFst(e.target.value)} aria-label="Статус"><option value="all">Любой статус</option><option value="active">Активные</option><option value="checked">Проверенные</option><option value="overdue">Просроченные</option></Select></div></>}
    exportName="domashnie-zadaniya" exportRow={(h) => ({ Класс: h.classId, Предмет: sub.get(h.subjectId)?.name ?? "", Задание: h.title, Срок: fmtDate(h.due), Статус: h.status })} />;
}
