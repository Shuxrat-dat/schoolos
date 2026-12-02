"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, Ban, Download, FileSpreadsheet, CheckCircle2, CreditCard, Eye, FileCheck2, FileWarning, Pencil, Plus, Printer, Send, ShieldCheck, Trash2, UserPlus, Utensils, Wallet } from "lucide-react";
import { useApp, remaining, mealEntitled, MANUAL_GATE } from "@/lib/store";
import type { DB, Guardian, Student } from "@/lib/types";
import { Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, PayBadge, Progress, Select, Tabs, Toggle, type MenuItem } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { FormModal, type FieldDef } from "@/components/CrudPage";
import { buildImport, downloadTemplate, readTable, type ImportResult } from "@/lib/importStudents";
import { age, fmtDate, hash, num, uzs, TODAY, addDays, DOW } from "@/lib/utils";
import { canAccess } from "@/lib/app";
import { SLOT_TIMES } from "@/lib/seed";
import { ResultsBlock, ConductBlock, useExtra, setExtra } from "@/lib/extra";

/* ---------- shared helpers ---------- */
export function useMaps() {
  const { db } = useApp();
  return useMemo(() => ({
    stu: new Map(db.students.map((s) => [s.id, s])), tea: new Map(db.teachers.map((t) => [t.id, t])),
    sub: new Map(db.subjects.map((s) => [s.id, s])), gate: new Map([[MANUAL_GATE.id, MANUAL_GATE], ...db.gates.map((g) => [g.id, g] as const)]), cls: new Map(db.classes.map((c) => [c.id, c])),
  }), [db.students, db.teachers, db.subjects, db.gates, db.classes]);
}
// Ученик без указанного родителя: пустой контакт вместо падения страницы.
export const primaryGuardian = (s: Student) => s.guardians.find((g) => g.primary) ?? s.guardians[0] ?? { id: "", name: "", relation: "", phone: "", telegram: false, primary: true };
export const shortName = (s: Student) => `${s.last} ${s.first}`;
export function gradeOf(db: DB, classId: string, subjectId: string, studentId: string, idx: number) {
  const k = `${classId}|${subjectId}|${studentId}|${idx}`;
  // 0 — оценки нет (ничего не выдумываем: показываются только выставленные учителем оценки).
  return db.grades[k] ?? 0;
}
/** Средний балл по выставленным оценкам (пустые не учитываются); 0 — оценок нет. */
export function avgGrade(g: number[]) { const v = g.filter((x) => x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; }
export const GRADE_TONE: Record<number, string> = { 5: "bg-ok-50 text-ok", 4: "bg-sky-50 text-sky", 3: "bg-warn-50 text-warn", 2: "bg-bad-50 text-bad", 0: "bg-slate-100 text-ink3" };

export function PresenceBadge({ s }: { s: Student }) {
  if (s.today.state === "in") return <Badge tone="ok" dot>В школе · {s.today.inAt}</Badge>;
  if (s.today.state === "out") return <Badge tone="sky" dot>Вышел · {s.today.outAt}</Badge>;
  return <Badge tone={s.today.excused ? "gray" : "warn"} dot>{s.today.excused ? "Отсутствует (уваж.)" : "Отсутствует"}</Badge>;
}

export function ReceiptModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { db } = useApp();
  const t = db.txns.find((x) => x.id === id);
  const s = t && db.students.find((x) => x.id === t.studentId);
  return (
    <Modal open={!!t} onClose={onClose} title="Квитанция об оплате" size="sm" footer={<><Button onClick={onClose}>Закрыть</Button><Button variant="primary" icon={Printer} onClick={() => window.print()}>Печать</Button></>}>
      {t && s && (
        <div className="rounded-xl border border-dashed border-line p-4 text-sm">
          <div className="mb-3 flex items-center justify-between"><p className="font-semibold">{db.settings.school}</p><Badge tone="ok">Оплачено</Badge></div>
          <dl className="space-y-2">
            {[["№ квитанции", t.receipt], ["Дата", `${fmtDate(t.date)} ${t.time}`], ["Плательщик", primaryGuardian(s).name], ["Ученик", `${s.fullName} (${s.classId})`], ["Назначение", t.note], ["Способ", t.method], ["Принял", t.by]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4"><dt className="text-ink3">{k}</dt><dd className="text-right font-medium">{v}</dd></div>))}
          </dl>
          <div className="mt-4 flex items-baseline justify-between border-t border-line pt-3"><span className="text-ink2">Сумма</span><span className="tnum text-xl font-semibold">{uzs(t.amount)}</span></div>
        </div>
      )}
    </Modal>
  );
}

export function PaymentModal({ open, onClose, studentId }: { open: boolean; onClose: () => void; studentId?: string }) {
  const { db, addPayment, toast } = useApp();
  const [sid, setSid] = useState(studentId ?? "");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Наличные");
  const [kind, setKind] = useState<"tuition" | "meal" | "other" | "refund">("tuition");
  const [note, setNote] = useState("");
  const [q, setQ] = useState("");
  const [receipt, setReceipt] = useState<string | null>(null);
  const cur = db.students.find((s) => s.id === (studentId ?? sid));
  const list = useMemo(() => (q.length >= 2 ? db.students.filter((s) => s.fullName.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : []), [q, db.students]);
  const amt = Number(amount);
  const err = !cur ? "Выберите ученика" : !(amt > 0) ? "Введите сумму больше 0" : kind === "refund" && amt > cur.paid ? "Возврат больше оплаченной суммы" : "";
  const submit = () => {
    if (err || !cur) { toast(err, "error"); return; }
    const t = addPayment({ studentId: cur.id, amount: amt, method, kind, note });
    toast(kind === "refund" ? "Возврат оформлен" : "Платёж принят", "success", `${uzs(amt)} · ${shortName(cur)} · родителю отправлено уведомление`);
    setAmount(""); setNote(""); setQ(""); setSid(""); onClose(); setReceipt(t.id);
  };
  return (
    <>
      <Modal open={open} onClose={onClose} title="Создать платёж" sub="Ручной ввод: наличные, терминал, перевод" footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" icon={CreditCard} onClick={submit}>Провести платёж</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          {!studentId && (
            <Field label="Ученик *" className="sm:col-span-2">
              {cur ? <div className="flex items-center gap-3 rounded-lg border border-line p-2"><Avatar name={shortName(cur)} size={30} /><span className="text-sm font-medium">{cur.fullName}</span><Badge>{cur.classId}</Badge><button className="ml-auto text-xs text-brand" onClick={() => { setSid(""); setQ(""); }}>Изменить</button></div> : (
                <div className="relative"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Начните вводить ФИО…" />
                  {list.length > 0 && <div className="absolute z-10 mt-1 w-full rounded-xl border border-line bg-white p-1 shadow-xl">{list.map((s) => <button key={s.id} onClick={() => { setSid(s.id); setAmount(String(remaining(s) || s.tuition)); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50"><Avatar name={shortName(s)} size={24} />{s.fullName}<span className="ml-auto text-xs text-ink3">{s.classId}</span></button>)}</div>}
                </div>)}
            </Field>)}
          {cur && <div className="rounded-lg bg-slate-50 p-3 text-sm sm:col-span-2"><div className="flex flex-wrap justify-between gap-2"><span>Индивидуальная стоимость: <b>{uzs(cur.tuition)}</b> / мес</span><span>Остаток: <b className={remaining(cur) ? "text-bad" : "text-ok"}>{uzs(remaining(cur))}</b></span></div></div>}
          <Field label="Сумма, UZS *"><Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="1 500 000" /></Field>
          <Field label="Тип"><Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}><option value="tuition">Оплата обучения</option><option value="meal">Оплата питания</option><option value="other">Прочее</option><option value="refund">Возврат</option></Select></Field>
          <Field label="Способ оплаты"><Select value={method} onChange={(e) => setMethod(e.target.value)}>{["Наличные", "Карта Humo", "Карта Uzcard", "Click", "Payme", "Банковский перевод"].map((m) => <option key={m}>{m}</option>)}</Select></Field>
          <Field label="Комментарий"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Частичная оплата, рассрочка…" /></Field>
          {cur && Number(amount) > 0 && Number(amount) < remaining(cur) && kind === "tuition" && <p className="rounded-lg bg-warn-50 px-3 py-2 text-xs text-warn sm:col-span-2">Частичная оплата: останется {uzs(remaining(cur) - Number(amount))}. Статус будет «Частично».</p>}
        </div>
      </Modal>
      <ReceiptModal id={receipt} onClose={() => setReceipt(null)} />
    </>
  );
}

/* ---------- Students list ---------- */
const CLASS_FIELD = (db: DB): FieldDef => ({ name: "classId", label: "Класс", type: "select", required: true, options: db.classes.map((c) => ({ value: c.id, label: c.id })) });
function studentFields(db: DB): FieldDef[] {
  return [
    { name: "last", label: "Фамилия", required: true }, { name: "first", label: "Имя", required: true }, { name: "patr", label: "Отчество" },
    CLASS_FIELD(db), { name: "birth", label: "Дата рождения", type: "date", required: true },
    { name: "gender", label: "Пол", type: "select", required: true, options: [{ value: "M", label: "Мужской" }, { value: "F", label: "Женский" }] },
    { name: "address", label: "Адрес", full: true },
    { name: "rfid", label: "Номер карты (RFID)", placeholder: "Пусто — присвоить автоматически", hint: "Номер пропуска, как он записан в терминале" },
    { name: "hikId", label: "ID в терминале Hikvision", placeholder: "Employee No.", hint: "Номер человека в терминале распознавания лиц. Пусто — используется ID ученика" },
    { name: "gName", label: "Родитель / представитель (ФИО)", required: true, full: true },
    { name: "gRelation", label: "Кем приходится", type: "select", required: true, options: ["Мать", "Отец", "Опекун", "Бабушка", "Дедушка", "Другое"].map((x) => ({ value: x, label: x })) },
    { name: "gPhone", label: "Телефон родителя", type: "tel", required: true, placeholder: "+998 90 123 45 67" },
    { name: "tuition", label: "Индивидуальная стоимость, UZS/мес", type: "number", required: true, min: 100000, hint: `Стандарт: ${num(db.settings.stdTuition)}` },
    { name: "agreement", label: "Условия договора", type: "select", required: true, options: [{ value: "standard", label: "Стандартные" }, { value: "discount", label: "Со скидкой" }, { value: "custom", label: "Индивидуальный договор" }] },
    { name: "billing", label: "Период оплаты", type: "select", required: true, options: [{ value: "monthly", label: "Ежемесячно" }, { value: "quarterly", label: "Поквартально" }, { value: "yearly", label: "За год" }] },
    { name: "mealPlan", label: "План питания", type: "select", required: true, options: [{ value: "full", label: "Полный (завтрак+обед+полдник)" }, { value: "lunch", label: "Только обед" }, { value: "none", label: "Без питания" }] },
    { name: "medical", label: "Медицинские / диетические ограничения", type: "textarea" },
  ];
}
interface StuForm { last: string; first: string; patr: string; classId: string; birth: string; gender: "M" | "F"; address: string; rfid: string; hikId: string; gName: string; gRelation: string; gPhone: string; tuition: number; agreement: Student["agreement"]; billing: Student["billing"]; mealPlan: Student["mealPlan"]; medical: string }
const toForm = (s: Student): StuForm => ({ last: s.last, first: s.first, patr: s.patr, classId: s.classId, birth: s.birth, gender: s.gender, address: s.address, rfid: s.rfid, hikId: s.hikId ?? "", gName: primaryGuardian(s).name, gRelation: primaryGuardian(s).relation, gPhone: primaryGuardian(s).phone, tuition: s.tuition, agreement: s.agreement, billing: s.billing, mealPlan: s.mealPlan, medical: s.medical });

export function StudentsPage() {
  const { db, upsert, remove, toast, role, patch } = useApp();
  const router = useRouter();
  const [fc, setFc] = useState("all"), [fs, setFs] = useState("all"), [fp, setFp] = useState("all");
  const [form, setForm] = useState<{ s: Student | null; isNew: boolean } | null>(null);
  const [del, setDel] = useState<Student | null>(null);
  const [pay, setPay] = useState<string | null>(null);
  const [imp, setImp] = useState<{ name: string; r: ImportResult } | null>(null);
  const canEdit = ["superadmin", "director", "deputy", "admin"].includes(role);
  const data = useMemo(() => db.students.filter((s) => (fc === "all" || s.classId === fc) && (fs === "all" || (fs === "present" ? s.today.state !== "absent" : fs === "absent" ? s.today.state === "absent" : s.status === fs)) && (fp === "all" || s.payStatus === fp)), [db.students, fc, fs, fp]);

  const columns = useMemo<ColumnDef<Student>[]>(() => [
    { accessorKey: "id", header: "ID", cell: ({ getValue }) => <span className="tnum text-xs text-ink2">{String(getValue())}</span> },
    { id: "name", header: "ФИО", accessorFn: (s) => s.fullName, cell: ({ row: { original: s } }) => (<div className="flex items-center gap-3"><Avatar name={shortName(s)} size={34} /><div><p className="font-medium">{s.last} {s.first}</p><p className="text-xs text-ink3">{s.patr}</p></div></div>) },
    { accessorKey: "classId", header: "Класс", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { accessorKey: "birth", header: "Дата рождения", cell: ({ row: { original: s } }) => <span className="tnum">{fmtDate(s.birth)} <span className="text-xs text-ink3">({age(s.birth)} л.)</span></span> },
    { id: "parent", header: "Родитель", accessorFn: (s) => primaryGuardian(s).name, cell: ({ row: { original: s } }) => <div><p className="max-w-44 truncate">{primaryGuardian(s).name}</p><p className="text-xs text-ink3">{primaryGuardian(s).relation}</p></div> },
    { id: "phone", header: "Телефон", enableSorting: false, accessorFn: (s) => primaryGuardian(s).phone, cell: ({ getValue }) => <span className="tnum whitespace-nowrap">{String(getValue())}</span> },
    { accessorKey: "payStatus", header: "Оплата", cell: ({ row: { original: s } }) => <PayBadge status={s.payStatus} /> },
    { accessorKey: "lessonPct", header: "Посещ. уроков", cell: ({ row: { original: s } }) => <div className="w-24"><div className="mb-1 flex justify-between text-xs"><span className="tnum font-medium">{s.lessonPct}%</span></div><Progress value={s.lessonPct} tone={s.lessonPct >= 90 ? "ok" : s.lessonPct >= 80 ? "warn" : "bad"} /></div> },
    { id: "status", header: "Статус", accessorFn: (s) => s.today.state, cell: ({ row: { original: s } }) => <div className="flex flex-col items-start gap-1">{s.blocked ? <Badge tone="bad" dot>Карта заблокирована</Badge> : <PresenceBadge s={s} />}</div> },
    { id: "_a", header: "", enableSorting: false, cell: ({ row: { original: s } }) => <RowMenu items={[
      { label: "Просмотр профиля", icon: Eye, onClick: () => router.push(`/students/${s.id}`) },
      { label: "Принять платёж", icon: Wallet, onClick: () => setPay(s.id), hidden: !["superadmin", "director", "admin", "accountant"].includes(role) },
      { label: "Редактировать", icon: Pencil, onClick: () => setForm({ s, isNew: false }), hidden: !canEdit },
      { label: s.blocked ? "Разблокировать карту" : "Заблокировать карту", icon: Ban, onClick: () => { upsert("students", { ...s, blocked: !s.blocked }); toast(s.blocked ? "Карта разблокирована" : "Карта заблокирована", "info", shortName(s)); }, hidden: !canEdit },
      { label: "Удалить", icon: Trash2, danger: true, onClick: () => setDel(s), hidden: !canEdit },
    ]} /> },
  ], [role, canEdit, router, upsert, toast]);

  const submit = (v: StuForm) => {
    if (!form) return;
    const base = form.s;
    const maxN = Math.max(0, ...db.students.map((s) => parseInt(s.id.slice(-4)) || 0));
    const g: Guardian = { ...(base ? primaryGuardian(base) : { id: `P-new-${Date.now()}`, telegram: true, primary: true }), name: v.gName, relation: v.gRelation, phone: v.gPhone };
    const tuition = Number(v.tuition);
    const rfid = (v.rfid ?? "").trim() || base?.rfid || `RF-${hash(v.last + v.first + Date.now()).toString(16).toUpperCase().padStart(8, "0").slice(0, 8)}`;
    const hikId = (v.hikId ?? "").trim() || undefined;
    const s: Student = base ? { ...base, ...v, rfid, hikId, tuition, fullName: `${v.last} ${v.first} ${v.patr}`.trim(), discount: tuition < db.settings.stdTuition ? Math.round((1 - tuition / db.settings.stdTuition) * 100) : 0, guardians: base.guardians.map((x) => (x.id === g.id ? g : x)) } : {
      ...v, tuition, id: `S-2026-${String(maxN + 1).padStart(4, "0")}`, fullName: `${v.last} ${v.first} ${v.patr}`.trim(), rfid, hikId, blocked: false, status: "active", guardians: [g],
      discountNote: tuition < db.settings.stdTuition ? "Индивидуальные условия" : "—", discount: tuition < db.settings.stdTuition ? Math.round((1 - tuition / db.settings.stdTuition) * 100) : 0, paid: 0, dueDay: 20, installment: false, payStatus: "pending", lastPay: "", nextPay: "2026-11-20",
      mealPaid: true, mealExempt: false, diet: "", lessonPct: 100, today: { state: "absent" }, enrolled: TODAY, history: [`2026/27 — ${v.classId} класс (зачислен ${fmtDate(TODAY)})`],
    };
    upsert("students", s);
    patch((d) => d);
    toast(form.isNew ? "Ученик добавлен" : "Изменения сохранены", "success", s.fullName);
    setForm(null);
    if (form.isNew) router.push(`/students/${s.id}`);
  };

  return (
    <>
      <PageHeader title="Ученики" sub={`${db.students.length} учеников · ${db.classes.length} классов`} actions={canEdit && <><Button icon={FileSpreadsheet} onClick={() => setImp({ name: "", r: { students: [], classes: [], skipped: [], duplicates: 0 } })}>Загрузить из Excel</Button><Button variant="primary" icon={UserPlus} onClick={() => setForm({ s: null, isNew: true })}>Добавить ученика</Button></>} />
      <DataTable data={data} columns={columns} pageSize={12} onRowClick={(s) => router.push(`/students/${s.id}`)}
        searchText={(s) => `${s.fullName} ${s.id} ${s.rfid} ${primaryGuardian(s).name} ${primaryGuardian(s).phone}`} searchPlaceholder="Поиск: ФИО, ID, RFID, телефон…"
        filters={<>
          <div className="w-28"><Select value={fc} onChange={(e) => setFc(e.target.value)} aria-label="Класс"><option value="all">Все классы</option>{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></div>
          <div className="w-40"><Select value={fs} onChange={(e) => setFs(e.target.value)} aria-label="Статус"><option value="all">Любой статус</option><option value="present">Сегодня в школе</option><option value="absent">Отсутствуют</option><option value="active">Активные</option><option value="suspended">Приостановлены</option></Select></div>
          <div className="w-40"><Select value={fp} onChange={(e) => setFp(e.target.value)} aria-label="Оплата"><option value="all">Любая оплата</option><option value="paid">Оплачено</option><option value="partial">Частично</option><option value="overdue">Просрочено</option><option value="pending">Ожидается</option></Select></div>
        </>}
        exportName="ucheniki" exportRow={(s) => ({ ID: s.id, ФИО: s.fullName, Класс: s.classId, "Дата рождения": fmtDate(s.birth), Родитель: primaryGuardian(s).name, Телефон: primaryGuardian(s).phone, "Стоимость, UZS": s.tuition, "Статус оплаты": s.payStatus, "Посещ. уроков, %": s.lessonPct, RFID: s.rfid })} />
      <FormModal<StuForm & Record<string, unknown>> open={!!form} onClose={() => setForm(null)} title={form?.isNew ? "Новый ученик" : "Редактирование ученика"} sub={form?.s?.fullName}
        fields={studentFields(db)} initial={(form?.s ? toForm(form.s) : { gender: "M", gRelation: "Мать", tuition: db.settings.stdTuition, agreement: "standard", billing: "monthly", mealPlan: "lunch", classId: "1-A", patr: "", address: "", medical: "" }) as never} onSubmit={(v) => submit(v as StuForm)} submitLabel={form?.isNew ? "Добавить" : "Сохранить"} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Удалить ученика?" text={del ? `Профиль «${del.fullName}», история проходов и платежей будут удалены безвозвратно.` : ""} onConfirm={() => { if (del) { remove("students", del.id); toast("Ученик удалён", "info", del.fullName); } }} />
      <PaymentModal open={!!pay} onClose={() => setPay(null)} studentId={pay ?? undefined} key={pay ?? "none"} />
      <ImportModal state={imp} setState={setImp} />
    </>
  );
}

/** Загрузка учеников из Excel/CSV: выбор файла → проверка → добавление. Новые классы создаются автоматически. */
function ImportModal({ state, setState }: { state: { name: string; r: ImportResult } | null; setState: (v: { name: string; r: ImportResult } | null) => void }) {
  const { db, patch, toast } = useApp();
  const [err, setErr] = useState<string | null>(null);
  const pick = (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    readTable(f).then((rows) => setState({ name: f.name, r: buildImport(rows, db) })).catch((e: Error) => setErr(e.message || "Не удалось прочитать файл"));
  };
  const r = state?.r;
  const apply = () => {
    if (!r?.students.length) return;
    patch((d) => ({ ...d, classes: [...d.classes, ...r.classes.filter((c) => !d.classes.some((x) => x.id === c.id))].sort((a, b) => a.grade - b.grade || a.id.localeCompare(b.id)), students: [...r.students, ...d.students] }));
    toast(`Загружено учеников: ${r.students.length}`, "success", r.classes.length ? `Созданы классы: ${r.classes.map((c) => c.id).join(", ")}` : state?.name);
    setState(null); setErr(null);
  };
  return (
    <Modal open={!!state} onClose={() => { setState(null); setErr(null); }} title="Загрузка учеников из файла" sub="Excel (.xlsx) или CSV. Первая строка — заголовки колонок" size="lg"
      footer={<><Button icon={Download} className="mr-auto" onClick={downloadTemplate}>Шаблон</Button><Button onClick={() => { setState(null); setErr(null); }}>Отмена</Button><Button variant="primary" disabled={!r?.students.length} onClick={apply}>Добавить {r?.students.length ? r.students.length : ""}</Button></>}>
      <div className="space-y-4 text-sm">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line p-6 text-center hover:bg-slate-50">
          <FileSpreadsheet size={26} className="text-brand" />
          <span className="font-medium">{state?.name || "Выберите файл"}</span>
          <span className="text-xs text-ink3">Обязательные колонки: Фамилия, Имя, Класс. Также: Отчество, Дата рождения, Пол, Родитель (ФИО), Телефон родителя, Стоимость обучения, ID в терминале, Номер карты, Адрес</span>
          <input type="file" accept=".xlsx,.csv,.txt" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {err && <p role="alert" className="rounded-lg bg-bad-50 px-3 py-2 text-bad">{err}</p>}
        {r && state?.name && <div className="space-y-2">
          <p><b>{r.students.length}</b> учеников будет добавлено{r.classes.length ? <>, новые классы: <b>{r.classes.map((c) => c.id).join(", ")}</b></> : null}.{r.duplicates ? ` Уже есть в базе (пропущены): ${r.duplicates}.` : ""}</p>
          {r.skipped.length > 0 && <div className="max-h-32 overflow-auto rounded-lg bg-warn-50 p-3 text-xs text-warn">{r.skipped.map((x) => <p key={x.row}>Строка {x.row}: {x.reason}</p>)}</div>}
          {r.students.length > 0 && <div className="max-h-56 overflow-auto rounded-lg border border-line"><table className="w-full text-xs"><thead className="bg-slate-50 text-ink2"><tr><th className="px-2 py-1.5 text-left">ФИО</th><th className="px-2 py-1.5 text-left">Класс</th><th className="px-2 py-1.5 text-left">Родитель</th><th className="px-2 py-1.5 text-left">Телефон</th><th className="px-2 py-1.5 text-left">ID в терминале</th></tr></thead>
            <tbody>{r.students.slice(0, 200).map((s) => <tr key={s.id} className="border-t border-line2"><td className="px-2 py-1">{s.fullName}</td><td className="px-2 py-1">{s.classId}</td><td className="px-2 py-1">{s.guardians[0].name}</td><td className="px-2 py-1 tnum">{s.guardians[0]?.phone ?? ""}</td><td className="px-2 py-1 tnum">{s.hikId ?? "—"}</td></tr>)}</tbody></table></div>}
          <p className="text-xs text-ink3">Для турникетов: «ID в терминале» должен совпадать с номером сотрудника (Employee No.), под которым ученик заведён в терминале Hikvision. Если колонки нет — используется ID ученика.</p>
        </div>}
      </div>
    </Modal>
  );
}
import { Dropdown } from "@/components/ui";
import { MoreHorizontal } from "lucide-react";
function RowMenu({ items }: { items: MenuItem[] }) {
  return <div onClick={(e) => e.stopPropagation()} className="flex justify-end"><Dropdown trigger={<span className="grid h-8 w-8 place-items-center rounded-lg text-ink3 hover:bg-slate-100"><MoreHorizontal size={16} /></span>} items={items} /></div>;
}

/* ---------- Student profile ---------- */
type TabId = "info" | "parents" | "attendance" | "finance" | "grades" | "passes" | "meals" | "docs";
const DOCS = ["Договор об обучении", "Свидетельство о рождении", "Медицинская справка (форма 086)", "Паспорт родителя", "Фотография 3×4", "Согласие на обработку данных"];

export function StudentProfile({ id }: { id: string }) {
  const { db, role, upsert, toast, patch } = useApp();
  const router = useRouter();
  const s = db.students.find((x) => x.id === id);
  const [tab, setTab] = useState<TabId>("info");
  const [pay, setPay] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [gForm, setGForm] = useState<{ g: Guardian; isNew: boolean } | null>(null);
  const [edit, setEdit] = useState(false);
  const [card, setCard] = useState(false);
  if (!s) return <><PageHeader title="Ученик не найден" /><EmptyState title="Профиль не существует" action={<Link href="/students"><Button>К списку</Button></Link>} /></>;
  if (!canAccess(role, "/students/" + id) && role !== "teacher" && role !== "accountant" && role !== "admin" && role !== "deputy" && role !== "director" && role !== "superadmin") return <EmptyState title="Нет доступа" />;
  const cls = db.classes.find((c) => c.id === s.classId);
  const tch = db.teachers.find((t) => t.id === cls?.teacherId);
  const med = !["security", "accountant"].includes(role);
  const myTxns = db.txns.filter((t) => t.studentId === s.id);
  const myEvents = db.events.filter((e) => e.studentId === s.id);
  const isStaff = role !== "parent";
  const tabs: { value: TabId; label: string }[] = [
    { value: "info", label: "Общая информация" }, { value: "parents", label: "Родители и контакты" }, { value: "attendance", label: "Посещаемость" }, { value: "finance", label: "Финансы" },
    { value: "grades", label: "Уроки и оценки" }, { value: "passes", label: "История проходов" }, { value: "meals", label: "Питание" }, { value: "docs", label: "Документы" },
  ];
  const gFields: FieldDef[] = [
    { name: "name", label: "ФИО", required: true, full: true }, { name: "relation", label: "Кем приходится", type: "select", required: true, options: ["Мать", "Отец", "Опекун", "Бабушка", "Дедушка", "Дядя", "Тётя", "Другое"].map((x) => ({ value: x, label: x })) },
    { name: "phone", label: "Телефон", type: "tel", required: true, placeholder: "+998 90 123 45 67" },
    { name: "telegram", label: "Подключён к Telegram-боту", type: "checkbox" }, { name: "primary", label: "Основной контакт", type: "checkbox" },
  ];
  const saveGuardian = (v: Guardian) => {
    if (!gForm) return;
    let gs = gForm.isNew ? [...s.guardians, { ...gForm.g, ...v }] : s.guardians.map((x) => (x.id === gForm.g.id ? { ...x, ...v } : x));
    if (v.primary) gs = gs.map((x) => (x.id === gForm.g.id || (gForm.isNew && x === gs[gs.length - 1]) ? x : { ...x, primary: false }));
    upsert("students", { ...s, guardians: gs });
    toast(gForm.isNew ? "Контакт добавлен" : "Контакт обновлён", "success", v.name);
    setGForm(null);
  };

  return (
    <>
      <Link href={role === "parent" ? "/" : "/students"} className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink2 hover:text-ink"><ArrowLeft size={15} />{role === "parent" ? "Назад" : "Все ученики"}</Link>
      <Card className="mb-4 p-5">
        <div className="flex flex-wrap items-center gap-5">
          <Avatar name={shortName(s)} size={72} />
          <div className="min-w-56 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h1 className="text-xl font-semibold">{s.fullName}</h1>{s.blocked && <Badge tone="bad" dot>Карта заблокирована</Badge>}{s.pickupOnly && <Badge tone="warn" dot>Только доверенному лицу</Badge>}</div>
            <p className="mt-1 text-sm text-ink2">ID <span className="tnum font-medium text-ink">{s.id}</span> · RFID <span className="tnum font-medium text-ink">{s.rfid}</span> · {s.classId} класс · {age(s.birth)} лет</p>
            <div className="mt-2.5 flex flex-wrap gap-2"><PresenceBadge s={s} /><PayBadge status={s.payStatus} />{s.today.late && <Badge tone="warn">Опоздал</Badge>}{!mealEntitled(s) && s.today.state !== "absent" && <Badge tone="gray">Без порции</Badge>}</div>
          </div>
          {isStaff && <div className="flex flex-wrap gap-2">
            <Button icon={Wallet} onClick={() => setPay(true)} hidden={!["superadmin", "director", "admin", "accountant"].includes(role)} className={["superadmin", "director", "admin", "accountant"].includes(role) ? "" : "hidden"}>Принять платёж</Button>
            <Button icon={s.blocked ? ShieldCheck : Ban} onClick={() => { upsert("students", { ...s, blocked: !s.blocked }); toast(s.blocked ? "Карта разблокирована" : "Карта заблокирована", "info"); }} className={["superadmin", "director", "admin", "security"].includes(role) ? "" : "hidden"}>{s.blocked ? "Разблокировать" : "Блок карты"}</Button>
            <Button icon={Pencil} onClick={() => setEdit(true)} className={["superadmin", "director", "deputy", "admin"].includes(role) ? "" : "hidden"}>Редактировать</Button>
            <Button icon={Printer} onClick={() => setCard(true)} className={["superadmin", "director", "deputy", "admin", "teacher"].includes(role) ? "" : "hidden"}>Табель (PDF)</Button>
          </div>}
        </div>
      </Card>
      <Card>
        <div className="px-3"><Tabs value={tab} onChange={setTab} tabs={tabs} /></div>
        <div className="p-5">
          {tab === "info" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <dl className="space-y-3 text-sm">
                {[["Дата рождения", `${fmtDate(s.birth)} (${age(s.birth)} лет)`], ["Пол", s.gender === "M" ? "Мужской" : "Женский"], ["Адрес проживания", s.address], ["Класс", `${s.classId} · кабинет ${cls?.room ?? "—"}`], ["Классный руководитель", tch?.name ?? "—"], ["Дата зачисления", fmtDate(s.enrolled)], ["Статус", s.status === "active" ? "Обучается" : "Приостановлен"]].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-6 border-b border-line2 pb-2"><dt className="text-ink3">{k}</dt><dd className="text-right font-medium">{v}</dd></div>))}
              </dl>
              <div className="space-y-4">
                <PickupOnlyPanel s={s} />
                <div className="rounded-xl border border-line p-4"><p className="mb-2 flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={15} className="text-brand" />Медицинские и диетические ограничения</p>
                  {med ? <><p className={s.medical ? "text-sm text-bad" : "text-sm text-ink2"}>{s.medical || "Ограничений не указано"}</p>{s.diet && <p className="mt-1 text-sm text-ink2">{s.diet}</p>}<p className="mt-2 text-xs text-ink3">Данные доступны только авторизованным сотрудникам и родителям</p></> : <p className="text-sm text-ink3">Скрыто: недостаточно прав для роли.</p>}
                </div>
                <div className="rounded-xl border border-line p-4"><p className="mb-2 text-sm font-semibold">История обучения</p><ol className="space-y-2 border-l-2 border-line pl-4">{s.history.map((h) => <li key={h} className="relative text-sm text-ink2"><span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand" />{h}</li>)}</ol></div>
              </div>
            </div>)}

          {tab === "parents" && (
            <div>
              <div className="mb-4"><PickupOnlyPanel s={s} /></div>
              <div className="mb-4 flex items-center justify-between"><p className="text-sm text-ink2">Родители и законные представители ({s.guardians.length}). Уведомления уходят основному контакту и подключённым к Telegram.</p>
                <Button icon={Plus} onClick={() => setGForm({ g: { id: `P-${s.id}-${Date.now()}`, name: "", relation: "Мать", phone: "", telegram: false, primary: false }, isNew: true })} className={isStaff ? "" : "hidden"}>Добавить контакт</Button></div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {s.guardians.map((g) => (
                  <div key={g.id} className="rounded-xl border border-line p-4">
                    <div className="flex items-start gap-3"><Avatar name={g.name} size={40} /><div className="min-w-0 flex-1"><p className="truncate font-medium">{g.name}</p><p className="text-xs text-ink3">{g.relation}</p></div>{g.primary && <Badge tone="brand">Основной</Badge>}</div>
                    <p className="tnum mt-3 text-sm">{g.phone}</p>
                    <div className="mt-2 flex items-center gap-2"><Badge tone={g.telegram ? "ok" : "gray"} dot>{g.telegram ? "Telegram подключён" : "Только SMS"}</Badge></div>
                    {isStaff && <div className="mt-3 flex gap-2 border-t border-line2 pt-3"><Button size="sm" icon={Pencil} onClick={() => setGForm({ g, isNew: false })}>Изменить</Button>
                      <Button size="sm" variant="ghost" icon={Trash2} disabled={s.guardians.length <= 1} onClick={() => { upsert("students", { ...s, guardians: s.guardians.filter((x) => x.id !== g.id) }); toast("Контакт удалён", "info", g.name); }}>Удалить</Button></div>}
                  </div>))}
              </div>
            </div>)}

          {tab === "attendance" && <AttendanceTab s={s} />}

          {tab === "finance" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[["Индивидуальная стоимость", uzs(s.tuition), s.discountNote !== "—" ? s.discountNote : "Стандартные условия"], ["Период оплаты", s.billing === "monthly" ? "Ежемесячно" : s.billing === "quarterly" ? "Поквартально" : "За год", s.installment ? "Рассрочка включена" : "Без рассрочки"], ["Оплачено за период", uzs(s.paid), `Последний платёж: ${fmtDate(s.lastPay)}`], ["Остаток", uzs(remaining(s)), `Следующий платёж: ${fmtDate(s.nextPay)}`]].map(([k, v, h], i) => (
                  <div key={k} className="rounded-xl border border-line p-4"><p className="text-xs text-ink3">{k}</p><p className={`tnum mt-1 text-lg font-semibold ${i === 3 && remaining(s) ? "text-bad" : ""}`}>{v}</p><p className="mt-1 text-xs text-ink2">{h}</p></div>))}
              </div>
              {s.discount > 0 && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand">Скидка {s.discount}% от стандартной стоимости {uzs(db.settings.stdTuition)} · экономия {uzs(db.settings.stdTuition - s.tuition)} в месяц</p>}
              <div><p className="mb-2 text-sm font-semibold">История транзакций</p>
                {myTxns.length === 0 ? <p className="rounded-lg bg-slate-50 px-3 py-6 text-center text-sm text-ink3">В текущем периоде платежей не было (оплата вперёд за {s.billing === "quarterly" ? "квартал" : "год"})</p> : (
                  <table className="w-full text-sm"><thead className="text-left text-xs text-ink3"><tr><th className="py-2">Дата</th><th>Сумма</th><th>Способ</th><th>Квитанция</th><th /></tr></thead><tbody>{myTxns.map((t) => <tr key={t.id} className="border-t border-line2"><td className="py-2.5">{fmtDate(t.date)} {t.time}</td><td className={`tnum font-medium ${t.kind === "refund" ? "text-bad" : "text-ok"}`}>{t.kind === "refund" ? "−" : "+"}{num(t.amount)}</td><td>{t.method}</td><td className="tnum text-xs">{t.receipt}</td><td className="text-right"><Button size="sm" variant="ghost" onClick={() => setReceipt(t.id)}>Квитанция</Button></td></tr>)}</tbody></table>)}
              </div>
            </div>)}

          {tab === "grades" && <GradesTab s={s} />}

          {tab === "passes" && (
            <div>
              <p className="mb-3 text-sm text-ink2">Физические проходы через турникеты. Сегодня и за последние дни.</p>
              <table className="w-full text-sm"><thead className="text-left text-xs text-ink3"><tr><th className="py-2">Дата</th><th>Время</th><th>Событие</th><th>Турникет</th><th>Уведомление</th></tr></thead><tbody>
                {myEvents.map((e) => <tr key={e.id} className="border-t border-line2"><td className="py-2.5">{fmtDate(e.date)}</td><td className="tnum">{e.time}</td><td><Badge tone={e.type === "in" ? "ok" : "sky"}>{e.type === "in" ? "Вход" : "Выход"}</Badge></td><td>{db.gates.find((g) => g.id === e.gate)?.name}</td><td><Badge tone={e.notify === "failed" ? "bad" : e.notify === "pending" ? "warn" : "ok"}>{e.notify === "failed" ? "Ошибка" : e.notify === "pending" ? "В очереди" : e.notify === "sms" ? "SMS" : "Telegram"}</Badge></td></tr>)}
                {[1, 2, 3, 4, 5].map((i) => { const d = addDays(TODAY, -i); const wd = new Date(d + "T12:00:00").getDay(); if (wd === 0 || wd === 6) return null; const a = 7 * 60 + 25 + (hash(s.id + d) % 70); const o = 13 * 60 + 20 + (hash(s.id + d + "o") % 90); const f = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; return (<><tr key={d + "i"} className="border-t border-line2"><td className="py-2.5">{fmtDate(d)}</td><td className="tnum">{f(a)}</td><td><Badge tone="ok">Вход</Badge></td><td>Главный вход A</td><td><Badge tone="ok">Telegram</Badge></td></tr><tr key={d + "o"} className="border-t border-line2"><td className="py-2.5">{fmtDate(d)}</td><td className="tnum">{f(o)}</td><td><Badge tone="sky">Выход</Badge></td><td>Выход</td><td><Badge tone="ok">Telegram</Badge></td></tr></>); })}
              </tbody></table>
            </div>)}

          {tab === "meals" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                <div className="rounded-xl border border-line p-4">
                  <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><Utensils size={15} className="text-brand" />Индивидуальный план питания</p>
                  <div className="space-y-3 text-sm">
                    <Field label="План"><Select value={s.mealPlan} disabled={!isStaff} onChange={(e) => { upsert("students", { ...s, mealPlan: e.target.value as Student["mealPlan"] }); toast("План питания обновлён", "success"); }}><option value="full">Полный: завтрак + обед + полдник</option><option value="lunch">Только обед</option><option value="none">Без питания</option></Select></Field>
                    <div className="flex items-center justify-between"><span>Питание оплачено</span><Toggle checked={s.mealPaid} onChange={(v) => upsert("students", { ...s, mealPaid: v })} label="Питание оплачено" /></div>
                    <div className="flex items-center justify-between"><span>Освобождён от питания (подтверждено)</span><Toggle checked={s.mealExempt} onChange={(v) => upsert("students", { ...s, mealExempt: v })} label="Освобождение" /></div>
                  </div>
                </div>
                <div className={`rounded-xl p-4 text-sm ${mealEntitled(s) ? "bg-ok-50 text-ok" : "bg-slate-50 text-ink2"}`}>
                  <p className="flex items-center gap-2 font-semibold">{mealEntitled(s) ? <CheckCircle2 size={16} /> : <FileWarning size={16} />}{mealEntitled(s) ? "Сегодня положена порция" : "Сегодня порция не положена"}</p>
                  <p className="mt-1">{mealEntitled(s) ? "Ученик в школе, питание оплачено, исключений нет." : s.today.state === "absent" ? "Ученик отсутствует — порция отменена." : s.mealPlan === "none" ? "Нет плана питания." : s.mealExempt ? "Подтверждённое освобождение." : "Питание не оплачено."}</p>
                </div>
              </div>
              <div className="rounded-xl border border-line p-4"><p className="mb-2 text-sm font-semibold">Диетические ограничения</p><p className={`text-sm ${s.diet || s.medical ? "text-bad" : "text-ink2"}`}>{med ? s.diet || s.medical || "Нет ограничений" : "Скрыто"}</p>
                <p className="mb-2 mt-5 text-sm font-semibold">История питания (7 дней)</p>
                <ul className="space-y-1.5 text-sm">{[1, 2, 3, 4, 5, 6, 7].map((i) => { const d = addDays(TODAY, -i); const wd = new Date(d + "T12:00:00").getDay(); if (wd === 0 || wd === 6) return null; const got = s.mealPlan !== "none" && !s.mealExempt && hash(s.id + d) % 12 > 0; return <li key={d} className="flex justify-between"><span className="text-ink2">{DOW[wd]}, {fmtDate(d)}</span><Badge tone={got ? "ok" : "gray"}>{got ? (s.mealPlan === "full" ? "Завтрак, обед, полдник" : "Обед") : "Не питался"}</Badge></li>; })}</ul></div>
            </div>)}

          {tab === "docs" && <DocsTab s={s} canEdit={isStaff} />}
        </div>
      </Card>
      <PaymentModal open={pay} onClose={() => setPay(false)} studentId={s.id} key={"p" + pay} />
      <ReceiptModal id={receipt} onClose={() => setReceipt(null)} />
      <ReportCardModal open={card} onClose={() => setCard(false)} s={s} />
      <FormModal<Guardian & Record<string, unknown>> open={!!gForm} onClose={() => setGForm(null)} title={gForm?.isNew ? "Новый контакт" : "Редактирование контакта"} sub={shortName(s)} fields={gFields} initial={(gForm?.g ?? {}) as never} onSubmit={(v) => saveGuardian(v as Guardian)} />
      <FormModal<StuForm & Record<string, unknown>> open={edit} onClose={() => setEdit(false)} title="Редактирование ученика" sub={s.fullName} fields={studentFields(db)} initial={toForm(s) as never}
        onSubmit={(v) => { const t = Number(v.tuition); upsert("students", { ...s, ...(v as StuForm), rfid: String(v.rfid ?? "").trim() || s.rfid, hikId: String(v.hikId ?? "").trim() || undefined, tuition: t, fullName: `${v.last} ${v.first} ${v.patr}`.trim(), discount: t < db.settings.stdTuition ? Math.round((1 - t / db.settings.stdTuition) * 100) : 0, guardians: s.guardians.map((g) => (g.id === primaryGuardian(s).id ? { ...g, name: v.gName as string, relation: v.gRelation as string, phone: v.gPhone as string } : g)) }); patch((d) => d); toast("Профиль обновлён", "success"); setEdit(false); }} />
      <span className="hidden">{String(router)}</span>
    </>
  );
}

function AttendanceTab({ s }: { s: Student }) {
  const days = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => addDays(TODAY, -i)).filter((d) => { const w = new Date(d + "T12:00:00").getDay(); return w >= 1 && w <= 5; });
  const stBadge = (st: string) => st === "present" ? <Badge tone="ok">Присутствовал</Badge> : st === "late" ? <Badge tone="warn">Опоздал</Badge> : st === "excused" ? <Badge tone="gray">Уважительная</Badge> : <Badge tone="bad">Отсутствовал</Badge>;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line p-4"><p className="text-xs text-ink3">Посещаемость уроков (семестр)</p><p className="tnum mt-1 text-2xl font-semibold">{s.lessonPct}%</p><Progress value={s.lessonPct} className="mt-2" tone={s.lessonPct >= 90 ? "ok" : "warn"} /></div>
        <div className="rounded-xl border border-line p-4"><p className="text-xs text-ink3">Присутствие в школе сегодня (турникет)</p><div className="mt-2"><PresenceBadge s={s} /></div><p className="mt-2 text-xs text-ink2">Вход: {s.today.inAt ?? "—"} · Выход: {s.today.outAt ?? "—"}</p></div>
        <div className="rounded-xl bg-brand-50 p-4 text-sm text-brand">Это два разных показателя: <b>присутствие в школе</b> фиксирует турникет, <b>посещаемость уроков</b> отмечает учитель.</div>
      </div>
      <table className="w-full text-sm"><thead className="text-left text-xs text-ink3"><tr><th className="py-2">Дата</th><th>Турникет (физически)</th><th>Уроки (отмечает учитель)</th></tr></thead><tbody>
        {days.map((d) => { const h = hash(s.id + d) % 100; const isToday = d === TODAY; const abs = isToday ? s.today.state === "absent" : h < 6; const lt = isToday ? !!s.today.late : h >= 6 && h < 14;
          const lessonSt = abs ? (h % 2 ? "excused" : "absent") : lt ? "late" : "present"; return (
          <tr key={d} className="border-t border-line2"><td className="py-2.5">{DOW[new Date(d + "T12:00:00").getDay()]}, {fmtDate(d)}</td>
            <td>{abs ? <span className="text-ink3">не входил</span> : <span className="tnum">вход {isToday ? s.today.inAt : `0${7 + (h % 2)}:${String(10 + (h % 50)).padStart(2, "0")}`}</span>}</td><td>{stBadge(lessonSt)}</td></tr>); })}
      </tbody></table>
    </div>
  );
}

function GradesTab({ s }: { s: Student }) {
  const { db } = useApp();
  const subs = [...new Set(db.schedule.filter((x) => x.classId === s.classId).map((x) => x.subjectId))];
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><thead className="text-left text-xs text-ink3"><tr><th className="py-2">Предмет</th><th>Учитель</th><th colSpan={6}>Последние оценки</th><th className="text-right">Средняя</th></tr></thead><tbody>
      {subs.map((sid) => { const sub = db.subjects.find((x) => x.id === sid)!; const sch = db.schedule.find((x) => x.classId === s.classId && x.subjectId === sid)!; const tch = db.teachers.find((t) => t.id === sch.teacherId); const g = [0, 1, 2, 3, 4, 5].map((i) => gradeOf(db, s.classId, sid, s.id, i)); const avg = avgGrade(g);
        return <tr key={sid} className="border-t border-line2"><td className="py-2.5"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: sub.color }} />{sub.name}</td><td className="text-ink2">{tch?.name}</td>{g.map((v, i) => <td key={i}><span className={`inline-grid h-7 w-7 place-items-center rounded-md text-xs font-semibold ${GRADE_TONE[v]}`}>{v || "·"}</span></td>)}<td className="tnum text-right font-semibold">{avg.toFixed(2)}</td></tr>; })}
    </tbody></table><p className="mt-3 text-xs text-ink3">Расписание уроков {SLOT_TIMES[0]}–{SLOT_TIMES[5]}. Оценки по 5-балльной шкале.</p><ResultsBlock studentId={s.id} /><ConductBlock studentId={s.id} /></div>
  );
}

/* ---------- Безопасный выход: галочка в профиле ---------- */
function PickupOnlyPanel({ s }: { s: Student }) {
  const { role, upsert, toast } = useApp();
  const x = useExtra();
  const people = [...s.guardians.map((g) => ({ id: g.id, name: g.name, relation: g.relation })), ...(x.trusted[s.id] ?? [])];
  const can = ["superadmin", "director", "admin", "parent"].includes(role);
  return (
    <div className={`rounded-xl border p-4 ${s.pickupOnly ? "border-warn/40 bg-warn-50/60" : "border-line"}`}>
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#b5651d]" checked={!!s.pickupOnly} disabled={!can}
          onChange={(e) => { upsert("students", { ...s, pickupOnly: e.target.checked }); toast(e.target.checked ? "Включено: отдавать только доверенному лицу" : "Ограничение снято", e.target.checked ? "success" : "info", e.target.checked ? "Турникет не выпустит ученика самостоятельно" : s.fullName); }} />
        <span><span className="block text-sm font-semibold">Отдавать только доверенному лицу</span>
          <span className="mt-0.5 block text-xs text-ink2">{s.pickupOnly ? "Самостоятельный выход через турникет заблокирован. Ребёнка выдаёт охрана по коду родителя или после звонка." : "Ученик может выходить из школы самостоятельно через турникет."}</span></span>
      </label>
      {s.pickupOnly && (<div className="mt-3 border-t border-warn/20 pt-3"><p className="mb-2 text-xs font-medium text-ink2">Могут забирать ({people.length}):</p>
        <div className="flex flex-wrap gap-1.5">{people.map((p) => <Badge key={p.id} tone="gray">{p.name.split(" ").slice(0, 2).join(" ")} · {p.relation.toLowerCase()}</Badge>)}</div>
        <Link href="/pickup" className="mt-2 inline-block text-xs font-medium text-brand hover:underline">Добавить доверенное лицо или создать код →</Link></div>)}
    </div>
  );
}

/* ---------- Табель успеваемости (печать / PDF) ---------- */
function ReportCardModal({ open, onClose, s }: { open: boolean; onClose: () => void; s: Student }) {
  const { db, patch, toast } = useApp();
  const x = useExtra();
  const cls = db.classes.find((c) => c.id === s.classId);
  const tch = db.teachers.find((t) => t.id === cls?.teacherId);
  // Подпись директора: активная учётная запись с ролью «Директор», иначе сотрудник с этой должностью.
  const director = db.users.find((u) => u.role === "director" && u.status === "active")?.name ?? db.staff.find((x) => x.position === "Директор")?.name ?? "";
  const subs = [...new Set(db.schedule.filter((a) => a.classId === s.classId).map((a) => a.subjectId))];
  const rows = subs.map((sid) => { const g = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => gradeOf(db, s.classId, sid, s.id, i)); const avg = avgGrade(g); return { name: db.subjects.find((z) => z.id === sid)!.name, avg, q: Math.round(avg) }; });
  const gpa = rows.reduce((a, r) => a + r.avg, 0) / Math.max(1, rows.length);
  const points = x.conduct.filter((c) => c.studentId === s.id).reduce((a, c) => a + c.points, 0);
  const awards = x.conduct.filter((c) => c.studentId === s.id && c.award);
  const missed = Math.round(((100 - s.lessonPct) / 100) * 240);
  const comment = gpa >= 4.5 ? `${s.first} показывает отличные результаты, проявляет самостоятельность и интерес к учёбе.` : gpa >= 3.8 ? `${s.first} учится хорошо и стабильно. Рекомендуем больше практиковаться по предметам с оценкой «3».` : `${s.first} нуждается в дополнительной поддержке. Предлагаем консультации учителей-предметников.`;
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Табель успеваемости" sub="I четверть 2026/27 · в окне печати выберите «Сохранить как PDF»"
      footer={<><Button onClick={onClose}>Закрыть</Button><Button icon={Send} onClick={() => { patch((d) => ({ ...d, notifications: [{ id: `N-${Date.now()}`, studentId: s.id, kind: "Сообщение администрации", channel: "telegram", date: TODAY, time: "12:00", status: "pending", to: s.guardians[0]?.phone ?? "", text: `Табель ${s.first} за I четверть: средний балл ${gpa.toFixed(2)}. PDF во вложении.` }, ...d.notifications] })); toast("Табель отправлен родителю в Telegram", "success"); }}>Отправить родителю</Button><Button variant="primary" icon={Printer} onClick={() => window.print()}>Печать / PDF</Button></>}>
      <div className="print-area rounded-lg border border-line bg-white p-6 text-sm text-ink">
        <div className="flex items-start justify-between border-b-2 border-ink pb-3"><div><p className="font-serif text-lg font-semibold">{db.settings.school}</p><p className="text-xs text-ink2">г. Ташкент · лицензия № 0042-2024</p></div><div className="text-right"><p className="font-serif text-base font-semibold">ТАБЕЛЬ УСПЕВАЕМОСТИ</p><p className="text-xs text-ink2">I четверть · 2026/27 учебный год</p></div></div>
        <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1"><p>Ученик: <b>{s.fullName}</b></p><p>Класс: <b>{s.classId}</b></p><p>ID: {s.id}</p><p>Классный руководитель: {tch?.name}</p></div>
        <table className="mt-4 w-full border-collapse"><thead><tr className="bg-slate-100 text-left text-xs"><th className="border border-line px-2 py-1.5">Предмет</th><th className="border border-line px-2 py-1.5 text-center">Средний балл</th><th className="border border-line px-2 py-1.5 text-center">Оценка за четверть</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.name}><td className="border border-line px-2 py-1">{r.name}</td><td className="tnum border border-line px-2 py-1 text-center">{r.avg.toFixed(2)}</td><td className="border border-line px-2 py-1 text-center font-semibold">{r.q}</td></tr>)}</tbody></table>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center"><div className="rounded border border-line p-2"><p className="tnum text-lg font-semibold">{gpa.toFixed(2)}</p><p className="text-xs text-ink2">средний балл</p></div><div className="rounded border border-line p-2"><p className="tnum text-lg font-semibold">{s.lessonPct}%</p><p className="text-xs text-ink2">посещаемость · пропущено {missed} ур.</p></div><div className="rounded border border-line p-2"><p className="tnum text-lg font-semibold">{points > 0 ? "+" : ""}{points}</p><p className="text-xs text-ink2">баллы поведения</p></div></div>
        {awards.length > 0 && <p className="mt-3">Достижения: {awards.map((a) => a.kind).join(", ")}.</p>}
        <p className="mt-3"><b>Характеристика:</b> {comment}</p>
        <div className="mt-8 grid grid-cols-2 gap-8 text-xs text-ink2"><p className="border-t border-ink pt-1">Классный руководитель: {tch?.name}</p><p className="border-t border-ink pt-1">Директор: {director}</p></div>
      </div>
    </Modal>
  );
}

/* ---------- Документы ученика ---------- */
const MAX_DOC_BYTES = 1.5 * 1024 * 1024;
function DocsTab({ s, canEdit }: { s: Student; canEdit: boolean }) {
  const { toast } = useApp();
  const x = useExtra();
  const mine = x.docs[s.id] ?? {};
  const attach = (name: string, f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_DOC_BYTES) { toast("Файл слишком большой", "error", "Максимум 1,5 МБ: сохраните скан в PDF или JPG меньшего размера"); return; }
    const r = new FileReader();
    r.onload = () => {
      setExtra((e) => ({ ...e, docs: { ...e.docs, [s.id]: { ...(e.docs[s.id] ?? {}), [name]: { file: f.name, size: f.size, date: TODAY, dataUrl: String(r.result) } } } }));
      toast("Документ загружен", "success", `${name}: ${f.name}`);
    };
    r.onerror = () => toast("Не удалось прочитать файл", "error", f.name);
    r.readAsDataURL(f);
  };
  const removeDoc = (name: string) => { setExtra((e) => { const cur = { ...(e.docs[s.id] ?? {}) }; delete cur[name]; return { ...e, docs: { ...e.docs, [s.id]: cur } }; }); toast("Документ удалён", "info", name); };
  return (
    <ul className="divide-y divide-line2">
      {DOCS.map((d) => { const doc = mine[d]; return (
        <li key={d} className="flex flex-wrap items-center gap-3 py-3"><span className={`grid h-9 w-9 place-items-center rounded-lg ${doc ? "bg-ok-50 text-ok" : "bg-warn-50 text-warn"}`}>{doc ? <FileCheck2 size={17} /> : <FileWarning size={17} />}</span>
          <div className="min-w-0 flex-1"><p className="text-sm font-medium">{d}</p><p className="truncate text-xs text-ink3">{doc ? `${doc.file} · ${Math.max(1, Math.round(doc.size / 1024))} КБ · загружен ${fmtDate(doc.date)}` : "Не предоставлен"}</p></div>
          {doc?.dataUrl && <a href={doc.dataUrl} download={doc.file} className="text-sm font-medium text-brand hover:underline">Скачать</a>}
          {canEdit && <label className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-line bg-white px-2.5 text-[13px] font-medium shadow-sm hover:bg-slate-50">{doc ? "Заменить" : "Загрузить"}<input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={(e) => { attach(d, e.target.files?.[0]); e.target.value = ""; }} /></label>}
          {canEdit && doc && <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Удалить: ${d}`} onClick={() => removeDoc(d)} />}</li>); })}
    </ul>
  );
}
