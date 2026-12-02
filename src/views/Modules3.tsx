"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Award, BellRing, BookOpen, CalendarCheck, Check, CheckCircle2, ChevronLeft, ChevronRight, MessageCircle, UserRound, Utensils, CreditCard, GraduationCap, Home, KeyRound, Loader2, LogOut, Phone, Plus, ShieldCheck, Star, ThumbsDown, ThumbsUp, Trophy, UserPlus, Users, Wallet, X } from "lucide-react";
import { useApp, remaining } from "@/lib/store";
import { CONDUCT_KINDS, setExtra, useExtra, type Lead, type LeadStage } from "@/lib/extra";
import type { Student } from "@/lib/types";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Progress, Select, StatCard, Toggle } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { addDays, fmtDate, hash, nowHM, num, TODAY, uzs } from "@/lib/utils";
import { myChildId, myChildIds } from "@/lib/app";
import { SLOT_TIMES } from "@/lib/seed";
import { avgGrade, gradeOf, shortName, PresenceBadge } from "./Students";
import { AppHeader, BottomNav, PhoneFrame } from "./Apps";

/** День недели TODAY в нумерации расписания: 1 = понедельник … 7 = воскресенье. */
const todayDow = () => { const d = new Date(TODAY + "T12:00:00").getDay(); return d === 0 ? 7 : d; };

/* =============== Приём новых учеников =============== */
const STAGES: { s: LeadStage; label: string; next?: string }[] = [
  { s: "new", label: "Заявки", next: "Назначить пробный день" }, { s: "trial", label: "Пробный день", next: "Перейти к договору" },
  { s: "contract", label: "Договор", next: "Зачислить" }, { s: "enrolled", label: "Зачислены" },
];
const SOURCES = ["Instagram", "Сайт", "Telegram", "Рекомендация", "День открытых дверей"];

export function AdmissionsPage() {
  const { db } = useApp();
  const x = useExtra();
  const [add, setAdd] = useState(false);
  const [enroll, setEnroll] = useState<Lead | null>(null);
  const [lost, setLost] = useState<Lead | null>(null);
  const [lostReason, setLostReason] = useState("Дорого");
  const leads = x.leads;
  const active = leads.filter((l) => l.stage !== "lost");
  const enrolled = leads.filter((l) => l.stage === "enrolled").length;
  const conv = Math.round((enrolled / Math.max(1, leads.length)) * 100);
  const setStage = (l: Lead, stage: LeadStage, extra: Partial<Lead> = {}) => setExtra((e) => ({ ...e, leads: e.leads.map((a) => (a.id === l.id ? { ...a, stage, ...extra } : a)) }));
  const advance = (l: Lead) => { if (l.stage === "new") setStage(l, "trial", { trialDate: addDays(TODAY, 2) }); else if (l.stage === "trial") setStage(l, "contract"); else if (l.stage === "contract") setEnroll(l); };
  const bySource = SOURCES.map((s) => ({ s, n: leads.filter((l) => l.source === s).length }));
  return (
    <>
      <PageHeader title="Приём новых учеников" sub="Заявка → пробный день → договор → зачисление. При зачислении ученик сам появляется в базе" actions={<Button variant="primary" icon={UserPlus} onClick={() => setAdd(true)}>Новая заявка</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Заявок в воронке" value={active.length - enrolled} sub={`всего за сезон ${leads.length}`} icon={Users} />
        <StatCard label="Пробные дни" value={leads.filter((l) => l.stage === "trial").length} sub="на этой неделе" icon={CalendarCheck} tone="sky" delay={40} />
        <StatCard label="Зачислено" value={enrolled} sub={`конверсия ${conv}%`} icon={GraduationCap} tone="ok" delay={80} />
        <StatCard label="Ожидаемый доход" value={<span className="text-[22px]">{uzs(leads.filter((l) => l.stage === "contract").reduce((a, l) => a + l.tuition, 0), true)}</span>} sub="в месяц по договорам в работе" icon={Wallet} tone="warn" delay={120} />
      </div>
      <div className="grid gap-3 lg:grid-cols-4">{STAGES.map((st) => { const list = leads.filter((l) => l.stage === st.s); return (
        <div key={st.s} className="rounded-xl bg-slate-100/70 p-3"><p className="mb-3 flex items-center justify-between px-1 text-sm font-semibold">{st.label}<span className="tnum rounded-md bg-white px-1.5 text-xs text-ink2">{list.length}</span></p>
          <div className="space-y-2.5">{list.map((l) => (
            <Card key={l.id} className="p-3.5">
              <div className="flex items-start gap-2.5"><Avatar name={l.child} size={32} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{l.child}</p><p className="text-xs text-ink3">в {l.grade} класс · {l.source}</p></div></div>
              <p className="mt-2 text-xs text-ink2">{l.parent} · <span className="tnum">{l.phone}</span></p>
              {l.trialDate && st.s === "trial" && <p className="mt-1 text-xs text-sky">Пробный день: {fmtDate(l.trialDate)}</p>}
              {l.note && <p className="mt-1 text-xs italic text-ink3">{l.note}</p>}
              {st.s === "enrolled" ? (l.studentId ? <Link href={`/students/${l.studentId}`} className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">Открыть профиль ученика<ChevronRight size={12} /></Link> : <Badge tone="ok" className="mt-2.5">Учится в школе</Badge>) : (
                <div className="mt-3 flex gap-1.5"><Button size="sm" variant={st.s === "contract" ? "primary" : "secondary"} className="flex-1" onClick={() => advance(l)}>{st.next}</Button><Button size="sm" variant="ghost" icon={X} aria-label="Отказ" onClick={() => setLost(l)} /></div>)}
            </Card>))}
            {!list.length && <p className="py-6 text-center text-xs text-ink3">Пусто</p>}</div></div>); })}</div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Откуда приходят заявки" /><ul className="space-y-2 px-5 pb-5">{bySource.map((b) => <li key={b.s} className="flex items-center gap-3 text-sm"><span className="w-44">{b.s}</span><Progress value={(b.n / Math.max(1, leads.length)) * 100 * 2.5} className="flex-1" /><span className="tnum w-6 text-right">{b.n}</span></li>)}</ul></Card>
        <Card><CardHeader title="Отказы" sub="Почему не дошли до зачисления" /><ul className="divide-y divide-line2 px-5 pb-3">{leads.filter((l) => l.stage === "lost").map((l) => <li key={l.id} className="flex items-center gap-3 py-2 text-sm"><span className="flex-1">{l.child} <span className="text-ink3">· {l.grade} кл.</span></span><span className="text-xs text-bad">{l.note || "Без причины"}</span><Button size="sm" variant="ghost" onClick={() => setStage(l, "new")}>Вернуть</Button></li>)}</ul></Card>
      </div>
      <NewLead open={add} onClose={() => setAdd(false)} />
      {enroll && <EnrollModal lead={enroll} onClose={() => setEnroll(null)} />}
      <Modal open={!!lost} onClose={() => setLost(null)} title="Отметить отказ" sub={lost?.child} footer={<><Button onClick={() => setLost(null)}>Отмена</Button><Button variant="danger" onClick={() => { if (lost) setStage(lost, "lost", { note: lostReason }); setLost(null); }}>Отказ</Button></>}>
        <Field label="Причина"><Select value={lostReason} onChange={(e) => setLostReason(e.target.value)}>{["Дорого", "Выбрали другую школу", "Далеко от дома", "Не прошёл пробный день", "Переезд", "Другое"].map((r) => <option key={r}>{r}</option>)}</Select></Field>
      </Modal>
      <span className="hidden">{db.students.length}</span>
    </>
  );
}

function NewLead({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useApp();
  const [f, setF] = useState({ child: "", grade: "1", parent: "", phone: "", source: "Instagram", note: "" });
  return (
    <Modal open={open} onClose={onClose} title="Новая заявка на поступление" footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" onClick={() => {
      if (f.child.trim().split(/\s+/).length < 2 || !f.parent.trim() || f.phone.replace(/\D/g, "").length < 9) { toast("Укажите фамилию и имя ребёнка, родителя и телефон", "error"); return; }
      const g = Number(f.grade);
      setExtra((e) => ({ ...e, leads: [{ id: `LD-${Date.now()}`, child: f.child.trim(), birth: `${2019 - g + 1}-06-01`, grade: g, parent: f.parent.trim(), phone: f.phone, source: f.source, stage: "new", created: TODAY, tuition: 2000000, note: f.note }, ...e.leads] }));
      toast("Заявка добавлена", "success", `${f.child} · ${g} класс`); setF({ ...f, child: "", parent: "", phone: "", note: "" }); onClose();
    }}>Добавить</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Ребёнок (Фамилия Имя)" className="sm:col-span-2"><Input value={f.child} onChange={(e) => setF({ ...f, child: e.target.value })} placeholder="Каримов Самир" /></Field>
        <Field label="В какой класс"><Select value={f.grade} onChange={(e) => setF({ ...f, grade: e.target.value })}>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i + 1}>{i + 1} класс</option>)}</Select></Field>
        <Field label="Источник"><Select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <Field label="Родитель"><Input value={f.parent} onChange={(e) => setF({ ...f, parent: e.target.value })} /></Field><Field label="Телефон"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+998 90 123 45 67" /></Field>
        <Field label="Комментарий" className="sm:col-span-2"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field></div>
    </Modal>
  );
}

function EnrollModal({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const { db, upsert, toast } = useApp();
  const opts = db.classes.filter((c) => c.grade === lead.grade);
  const [cls, setCls] = useState(opts[0]?.id ?? (db.classes[0]?.id ?? ""));
  const [tuition, setTuition] = useState(String(lead.tuition));
  const [billing, setBilling] = useState<Student["billing"]>("monthly");
  const [gender, setGender] = useState<Student["gender"]>(/(а|я)$/.test(lead.child.split(/\s+/)[0] ?? "") ? "F" : "M");
  const go = () => {
    const t = Number(tuition) || 2000000;
    const maxN = Math.max(0, ...db.students.map((s) => parseInt(s.id.slice(-4)) || 0));
    const id = `S-2026-${String(maxN + 1).padStart(4, "0")}`;
    // ФИО целиком: фамилия, имя и отчество (если указано) — ничего не обрезаем.
    const [last, first = "", ...rest] = lead.child.trim().split(/\s+/);
    const patr = rest.join(" ");
    const std = db.settings.stdTuition;
    const s: Student = {
      id, last, first, patr, fullName: lead.child.trim(), classId: cls, birth: lead.birth, gender, address: "—",
      rfid: `RF-${hash(id + "rf").toString(16).toUpperCase().padStart(8, "0").slice(0, 8)}`, blocked: false, status: "active",
      guardians: [{ id: `P-${id}-1`, name: lead.parent, relation: "Родитель", phone: lead.phone, telegram: true, primary: true }],
      tuition: t, agreement: t === std ? "standard" : t < std ? "discount" : "custom", discountNote: t < std ? "Условия при поступлении" : "—", discount: t < std ? Math.round((1 - t / std) * 100) : 0, billing,
      paid: 0, dueDay: 20, installment: false, payStatus: "pending", lastPay: "", nextPay: "2026-12-05",
      mealPlan: "lunch", mealPaid: true, mealExempt: false, medical: "", diet: "", lessonPct: 100, today: { state: "absent" }, pickupOnly: lead.grade <= 4,
      enrolled: TODAY, history: [`2026/27 — зачислен в ${cls} (${fmtDate(TODAY)}), источник: ${lead.source}`],
    };
    upsert("students", s);
    setExtra((e) => ({ ...e, leads: e.leads.map((a) => (a.id === lead.id ? { ...a, stage: "enrolled", studentId: id } : a)) }));
    toast("Ученик зачислен и добавлен в базу", "success", `${lead.child} → ${cls} · ID ${id}`);
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Зачисление" sub={`${lead.child} · ${lead.grade} класс`} footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" icon={GraduationCap} onClick={go}>Зачислить</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Класс"><Select value={cls} onChange={(e) => setCls(e.target.value)}>{(opts.length ? opts : db.classes).map((c) => <option key={c.id}>{c.id}</option>)}</Select></Field>
        <Field label="Пол"><Select value={gender} onChange={(e) => setGender(e.target.value as Student["gender"])}><option value="M">Мужской</option><option value="F">Женский</option></Select></Field>
        <Field label="Период оплаты"><Select value={billing} onChange={(e) => setBilling(e.target.value as Student["billing"])}><option value="monthly">Ежемесячно</option><option value="quarterly">Поквартально</option><option value="yearly">За год</option></Select></Field>
        <Field label="Индивидуальная стоимость, UZS/мес" className="sm:col-span-2" hint={`Стандарт ${num(db.settings.stdTuition)}`}><Input type="number" value={tuition} onChange={(e) => setTuition(e.target.value)} /></Field>
      </div>
      <p className="mt-4 rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand">Будет создан профиль ученика, RFID-карта и контакт родителя. Для 1–4 классов включится «Отдавать только доверенному лицу».</p>
    </Modal>
  );
}

/* =============== Поведение и достижения =============== */
export function BehaviorPage() {
  const { db, patch, toast } = useApp();
  const x = useExtra();
  const [fc, setFc] = useState("all");
  const [add, setAdd] = useState(false);
  const recs = x.conduct.filter((c) => fc === "all" || db.students.find((s) => s.id === c.studentId)?.classId === fc);
  const totals = useMemo(() => { const m: Record<string, number> = {}; recs.forEach((c) => (m[c.studentId] = (m[c.studentId] ?? 0) + c.points)); return Object.entries(m).map(([id, p]) => ({ s: db.students.find((a) => a.id === id)!, p })).filter((r) => r.s).sort((a, b) => b.p - a.p); }, [recs, db.students]);
  const plus = recs.filter((c) => c.points > 0).length, minus = recs.filter((c) => c.points < 0).length, awards = recs.filter((c) => c.award).length;
  const cols = useMemo<ColumnDef<(typeof x.conduct)[number]>[]>(() => [
    { accessorKey: "date", header: "Дата", cell: ({ getValue }) => <span className="tnum">{fmtDate(String(getValue()))}</span> },
    { id: "s", header: "Ученик", accessorFn: (c) => db.students.find((s) => s.id === c.studentId)?.fullName, cell: ({ row: { original: c } }) => { const s = db.students.find((a) => a.id === c.studentId); return s ? <Link href={`/students/${s.id}`} className="font-medium hover:underline">{shortName(s)} <span className="text-ink3">· {s.classId}</span></Link> : "—"; } },
    { accessorKey: "kind", header: "Событие", cell: ({ row: { original: c } }) => <span className="flex items-center gap-1.5">{c.award && <Award size={14} className="text-warn" />}{c.kind}{c.note && <span className="text-ink3">· {c.note}</span>}</span> },
    { accessorKey: "points", header: "Баллы", cell: ({ getValue }) => { const v = Number(getValue()); return <Badge tone={v > 0 ? "ok" : "bad"}>{v > 0 ? "+" : ""}{v}</Badge>; } },
    { accessorKey: "by", header: "Учитель", cell: ({ getValue }) => <span className="text-ink2">{String(getValue())}</span> },
  ], [db.students]);
  return (
    <>
      <PageHeader title="Поведение и достижения" sub="Баллы за поступки, грамоты и портфолио. Всё видно в профиле ученика и в табеле" actions={<><div className="w-32"><Select value={fc} onChange={(e) => setFc(e.target.value)} aria-label="Класс"><option value="all">Вся школа</option>{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></div><Button variant="primary" icon={Plus} onClick={() => setAdd(true)}>Добавить запись</Button></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Поощрений" value={plus} sub="записей с плюсом" icon={ThumbsUp} tone="ok" /><StatCard label="Замечаний" value={minus} sub="записей с минусом" icon={ThumbsDown} tone="bad" delay={40} />
        <StatCard label="Наград и грамот" value={awards} sub="олимпиады, сертификаты" icon={Trophy} tone="warn" delay={80} /><StatCard label="Лидер" value={<span className="text-[20px]">{totals[0] ? shortName(totals[0].s) : "—"}</span>} sub={totals[0] ? `+${totals[0].p} баллов · ${totals[0].s.classId}` : ""} icon={Star} tone="brand" delay={120} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <Card className="h-fit"><CardHeader title="Рейтинг" sub={fc === "all" ? "Вся школа" : `Класс ${fc}`} />
          <ol className="px-4 pb-4">{totals.slice(0, 10).map((r, i) => <li key={r.s.id} className="flex items-center gap-3 border-t border-line2 py-2 first:border-0"><span className={`tnum grid h-6 w-6 place-items-center rounded-full text-xs font-semibold ${i < 3 ? "bg-warn-50 text-warn" : "text-ink3"}`}>{i + 1}</span><Avatar name={shortName(r.s)} size={28} /><Link href={`/students/${r.s.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">{shortName(r.s)} <span className="text-ink3">· {r.s.classId}</span></Link><span className={`tnum text-sm font-semibold ${r.p >= 0 ? "text-ok" : "text-bad"}`}>{r.p > 0 ? "+" : ""}{r.p}</span></li>)}</ol>
          {totals.some((r) => r.p < 0) && <div className="border-t border-line px-4 py-3"><p className="mb-1 text-xs font-medium text-bad">Требуют внимания</p>{totals.filter((r) => r.p < 0).slice(-3).reverse().map((r) => <p key={r.s.id} className="text-sm">{shortName(r.s)} <span className="text-ink3">· {r.p}</span></p>)}</div>}</Card>
        <DataTable data={recs} columns={cols} pageSize={12} initialSort={[{ id: "date", desc: true }]} searchText={(c) => `${db.students.find((s) => s.id === c.studentId)?.fullName} ${c.kind}`} exportName="povedenie" exportRow={(c) => ({ Дата: fmtDate(c.date), Ученик: db.students.find((s) => s.id === c.studentId)?.fullName ?? "", Событие: c.kind, Баллы: c.points, Учитель: c.by })} />
      </div>
      <AddConduct open={add} onClose={() => setAdd(false)} onSaved={(s, kind, pts, notify) => { if (notify) patch((d) => ({ ...d, notifications: [{ id: `N-${Date.now()}`, studentId: s.id, kind: "Сообщение администрации", channel: "telegram", date: TODAY, time: nowHM(), status: "pending", to: s.guardians[0]?.phone ?? "", text: pts > 0 ? `🎉 ${s.first} получил(а) поощрение: «${kind}» (+${pts}).` : `Замечание для ${s.first}: «${kind}». Пожалуйста, обсудите это дома.` }, ...d.notifications] })); toast(pts > 0 ? "Поощрение записано" : "Замечание записано", pts > 0 ? "success" : "warn", `${shortName(s)}: ${kind}${notify ? " · родитель уведомлён" : ""}`); }} />
    </>
  );
}
function AddConduct({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (s: Student, kind: string, pts: number, notify: boolean) => void }) {
  const { db, role, me } = useApp();
  const [q, setQ] = useState(""), [sid, setSid] = useState(""), [k, setK] = useState(0), [note, setNote] = useState(""), [notify, setNotify] = useState(true);
  const s = db.students.find((a) => a.id === sid);
  const hits = q.length >= 2 ? db.students.filter((a) => a.fullName.toLowerCase().includes(q.toLowerCase())).slice(0, 5) : [];
  const [kind, pts, award] = CONDUCT_KINDS[k];
  const close = () => { setQ(""); setSid(""); setNote(""); onClose(); };
  return (
    <Modal open={open} onClose={close} title="Запись о поведении" footer={<><Button onClick={close}>Отмена</Button><Button variant="primary" disabled={!s} onClick={() => { if (!s) return; setExtra((e) => ({ ...e, conduct: [{ id: `CD-${Date.now()}`, studentId: s.id, points: pts, kind, note, date: TODAY, by: me?.name ?? (role === "teacher" ? "Учитель" : "Администрация"), award }, ...e.conduct] })); onSaved(s, kind, pts, notify); close(); }}>Сохранить</Button></>}>
      <div className="space-y-4">
        <Field label="Ученик">{s ? <div className="flex items-center gap-2 rounded-lg border border-line p-2"><Avatar name={shortName(s)} size={26} /><span className="text-sm font-medium">{s.fullName}</span><button className="ml-auto text-xs text-brand" onClick={() => setSid("")}>Изменить</button></div> : <div className="relative"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ФИО ученика…" autoFocus />{hits.length > 0 && <div className="absolute z-10 mt-1 w-full rounded-xl border border-line bg-white p-1 shadow-xl">{hits.map((h) => <button key={h.id} onClick={() => setSid(h.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50">{h.fullName}<span className="ml-auto text-xs text-ink3">{h.classId}</span></button>)}</div>}</div>}</Field>
        <div className="grid gap-2 sm:grid-cols-2">{CONDUCT_KINDS.map(([n, p], i) => <button key={n} onClick={() => setK(i)} className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm ${k === i ? "border-brand bg-brand-50" : "border-line hover:bg-slate-50"}`}>{n}<span className={`tnum font-semibold ${p > 0 ? "text-ok" : "text-bad"}`}>{p > 0 ? "+" : ""}{p}</span></button>)}</div>
        <Field label="Комментарий"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Например: городской этап, 2 место" /></Field>
        <label className="flex items-center gap-2 text-sm"><Toggle checked={notify} onChange={setNotify} label="Уведомить родителя" />Уведомить родителя в Telegram</label>
      </div>
    </Modal>
  );
}

/* =============== Мобильный кабинет родителя + онлайн-оплата =============== */
export function ParentAppPage() {
  const { db, role } = useApp();
  const mine = myChildIds();
  const [sid, setSid] = useState(() => myChildId() || db.students[0]?.id || "");
  const s = db.students.find((a) => a.id === sid) ?? (role === "parent" ? undefined : db.students[0]);
  const options = role === "parent" ? db.students.filter((a) => mine.includes(a.id)) : [...db.students].sort((a, b) => a.fullName.localeCompare(b.fullName));
  if (!s) return <EmptyState title="К учётной записи не привязан ребёнок" text="Обратитесь в администрацию школы, чтобы привязать ученика к вашему аккаунту." />;
  return (
    <>
      <PageHeader title="Кабинет родителя" sub="Мобильное приложение для родителей: всё о ребёнке в телефоне, включая оплату и безопасный выход" />
      <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
        <div className="mx-auto w-full max-w-[390px]"><PhoneApp s={s} key={s.id} /></div>
        <div className="space-y-4">
          {(role !== "parent" || options.length > 1) && <Card className="p-5"><Field label={role === "parent" ? "Ребёнок" : "Ученик"}><Select value={s.id} onChange={(e) => setSid(e.target.value)}>{options.map((d) => <option key={d.id} value={d.id}>{d.fullName} · {d.classId}{remaining(d) ? ` — к оплате ${num(remaining(d))}` : ""}</option>)}</Select></Field>{role !== "parent" && <p className="mt-2 text-xs text-ink3">Так кабинет выглядит у родителя выбранного ученика.</p>}</Card>}
          <Card className="p-5"><p className="text-sm font-semibold">Что внутри</p><ul className="mt-3 space-y-2 text-sm text-ink2">
            {[[Home, "Главная: где ребёнок сейчас, следующий урок, новости школы"], [BookOpen, "Учёба: оценки по предметам и домашние задания"], [CreditCard, "Оплата через Click, Payme или карту, квитанция сразу"], [ShieldCheck, "Безопасный выход: доверенные лица и одноразовый код"], [Trophy, "Достижения: грамоты, баллы поведения, результаты олимпиад"]].map(([I, t]) => { const Ic = I as typeof Home; return <li key={String(t)} className="flex gap-2.5"><Ic size={16} className="mt-0.5 shrink-0 text-brand" />{String(t)}</li>; })}</ul>
            </Card>
        </div>
      </div>
    </>
  );
}

type PMain = "home" | "diary" | "pay" | "profile";
type PScreen = null | "grades" | "att" | "sched" | "meal" | "msgs";
/** Мобильное приложение родителя (по макету): плитки разделов, «Сегодня в школе», нижняя навигация. */
function PhoneApp({ s }: { s: Student }) {
  const { db, role, logout } = useApp();
  const [tab, setTab] = useState<PMain>("home");
  const [screen, setScreen] = useState<PScreen>(null);
  const todayMsgs = db.notifications.filter((n) => n.studentId === s.id && n.date === TODAY);
  const go = (t: PMain) => { setTab(t); setScreen(null); };
  const lessons = db.schedule.filter((a) => a.classId === s.classId && a.day === todayDow()).sort((a, b) => a.slot - b.slot);
  const now = nowHM();
  const attended = s.today.state === "absent" ? 0 : lessons.filter((l) => SLOT_TIMES[l.slot] < now && (!s.today.outAt || SLOT_TIMES[l.slot] < s.today.outAt)).length;
  const tiles: [Exclude<PScreen, null> | "pay", typeof Home, string, string][] = [
    ["grades", BookOpen, "Оценки", "bg-ok-50 text-ok"], ["att", ShieldCheck, "Посещаемость", "bg-brand-50 text-brand"], ["sched", CalendarCheck, "Расписание", "bg-sky-50 text-sky"],
    ["meal", Utensils, "Питание", "bg-warn-50 text-warn"], ["pay", Wallet, "Оплаты", "bg-brand-50 text-brand"], ["msgs", MessageCircle, "Сообщения", "bg-ok-50 text-ok"],
  ];
  const back = <button onClick={() => setScreen(null)} className="mb-3 flex items-center gap-1 text-sm font-semibold text-brand"><ChevronLeft size={16} />Назад</button>;
  const sub = (id: string) => db.subjects.find((z) => z.id === id);
  return (
    <PhoneFrame nav={<BottomNav<PMain> value={tab} onChange={go} items={[["home", Home, "Главная"], ["diary", BookOpen, "Дневник"], ["pay", Wallet, "Оплаты", remaining(s) ? 1 : 0], ["profile", UserRound, "Профиль"]]} />}>
      <AppHeader subtitle="Кабинет родителя" right={<button onClick={() => { setTab("home"); setScreen("msgs"); }} aria-label="Уведомления" className="relative grid h-9 w-9 place-items-center rounded-xl text-ink2 hover:bg-slate-100"><BellRing size={19} />{todayMsgs.length > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-bad" />}</button>} />
      {tab === "home" && screen === null && (<div className="space-y-3">
        <button onClick={() => go("profile")} className="flex w-full items-center gap-3 rounded-2xl border border-line/80 bg-white p-3.5 text-left shadow-card"><Avatar name={shortName(s)} size={48} /><div className="flex-1"><p className="font-bold">{s.last} {s.first}</p><p className="text-sm text-ink2">{s.classId} класс</p></div><ChevronRight size={18} className="text-ink3" /></button>
        <div className="grid grid-cols-3 gap-2.5">{tiles.map(([k, I, l, tone]) => (
          <button key={k} onClick={() => (k === "pay" ? go("pay") : setScreen(k))} className="relative flex flex-col items-center gap-2 rounded-2xl border border-line/80 bg-white px-1 py-3.5 text-center text-xs font-semibold text-ink2 shadow-card">
            <span className={`grid h-10 w-10 place-items-center rounded-full ${tone}`}><I size={18} /></span>{l}
            {k === "msgs" && todayMsgs.length > 0 && <span className="absolute right-2 top-2 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[10px] font-bold text-white">{todayMsgs.length}</span>}
          </button>))}</div>
        <Tile><p className="mb-2 text-sm font-bold">Сегодня в школе</p>
          <ul className="space-y-2">
            <li className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm"><span className={`grid h-6 w-6 place-items-center rounded-full text-white ${s.today.state === "absent" ? "bg-slate-300" : "bg-ok"}`}><CheckCircle2 size={14} /></span>{s.today.state === "absent" ? "Ещё не пришёл" : `Пришёл в ${s.today.inAt} (турникет)`}</li>
            {s.today.state !== "absent" && <li className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm"><span className="grid h-6 w-6 place-items-center rounded-full bg-ok text-white"><CheckCircle2 size={14} /></span>Посетил {attended} {attended === 1 ? "урок" : attended >= 2 && attended <= 4 ? "урока" : "уроков"}</li>}
            {s.today.state === "out" && <li className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm"><span className="grid h-6 w-6 place-items-center rounded-full bg-sky text-white"><CheckCircle2 size={14} /></span>Ушёл в {s.today.outAt}</li>}
          </ul></Tile>
      </div>)}
      {tab === "home" && screen === "grades" && <>{back}<PStudy s={s} /></>}
      {tab === "home" && screen === "att" && <>{back}<div className="space-y-3"><Tile><p className="text-xs text-ink3">Сегодня</p><div className="mt-1"><PresenceBadge s={s} /></div></Tile><Tile><p className="text-xs text-ink3">Посещаемость уроков за семестр</p><p className="tnum mt-1 text-3xl font-bold">{s.lessonPct}%</p><Progress value={s.lessonPct} className="mt-2" tone={s.lessonPct >= 90 ? "ok" : "warn"} /></Tile></div></>}
      {tab === "home" && screen === "sched" && <>{back}<Tile><p className="mb-1 text-sm font-bold">Сегодня</p>{lessons.length ? <ul className="divide-y divide-line2">{lessons.map((l) => <li key={l.id} className="flex justify-between py-2 text-sm"><span className="font-semibold">{sub(l.subjectId)?.name}</span><span className="tnum text-xs text-ink3">{SLOT_TIMES[l.slot]} · каб. {l.room}</span></li>)}</ul> : <p className="py-2 text-sm text-ink3">Уроков нет — выходной</p>}</Tile></>}
      {tab === "home" && screen === "meal" && <>{back}<div className="space-y-3"><Tile><p className="text-xs text-ink3">План питания</p><p className="mt-1 font-bold">{s.mealPlan === "full" ? "Завтрак, обед и полдник" : s.mealPlan === "lunch" ? "Только обед" : "Без питания"}</p><p className="mt-1 text-sm text-ink2">{s.mealExempt ? "Освобождён от питания" : s.mealPaid ? "Питание оплачено" : "Питание не оплачено"}</p></Tile>{(() => { const m = db.kitchen.menu[TODAY]; return m ? <Tile><p className="mb-1 text-sm font-bold">Меню на сегодня</p><p className="text-sm text-ink2"><b>Обед:</b> {m.lunch || "—"}</p>{s.mealPlan === "full" && <p className="mt-1 text-sm text-ink2"><b>Завтрак:</b> {m.breakfast || "—"}</p>}</Tile> : <Tile><p className="text-sm text-ink3">Меню на сегодня ещё не опубликовано</p></Tile>; })()}{s.diet && <Tile className="border-warn/40 bg-warn-50"><p className="text-sm text-warn">{s.diet}</p></Tile>}</div></>}
      {tab === "home" && screen === "msgs" && <>{back}<div className="space-y-2.5">{db.notifications.filter((n) => n.studentId === s.id).slice(0, 12).map((n) => <Tile key={n.id}><p className="whitespace-pre-line text-[13px]">{n.text}</p><p className="mt-1 text-[11px] text-ink3">{fmtDate(n.date)} {n.time} · {n.kind}</p></Tile>)}</div></>}
      {tab === "diary" && <PStudy s={s} />}
      {tab === "pay" && <PPay s={s} />}
      {tab === "profile" && <div className="space-y-4"><PExit s={s} /><PMerits s={s} />{role === "parent" && <Button className="w-full" icon={LogOut} onClick={logout}>Выйти</Button>}</div>}
    </PhoneFrame>
  );
}
const Tile = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <div className={`rounded-2xl border border-line bg-white p-3.5 ${className}`}>{children}</div>;

function PStudy({ s }: { s: Student }) {
  const { db } = useApp();
  const subs = [...new Set(db.schedule.filter((a) => a.classId === s.classId).map((a) => a.subjectId))];
  const hw = db.homework.filter((h) => h.classId === s.classId && h.status !== "checked").slice(0, 4);
  return (
    <div className="space-y-3">
      <Tile><p className="mb-2 text-xs text-ink3">Средний балл по предметам</p>{subs.map((sid) => { const g = [4, 5, 6, 7].map((i) => gradeOf(db, s.classId, sid, s.id, i)); const avg = avgGrade(g); return <div key={sid} className="flex items-center gap-2 py-1 text-sm"><span className="flex-1 truncate">{db.subjects.find((z) => z.id === sid)?.name}</span><Progress value={(avg / 5) * 100} className="w-16" tone={avg >= 4 ? "ok" : "warn"} /><span className="tnum w-8 text-right font-semibold">{avg.toFixed(1)}</span></div>; })}</Tile>
      <Tile><p className="mb-2 text-xs text-ink3">Домашние задания</p>{hw.length ? hw.map((h) => <div key={h.id} className="border-t border-line2 py-1.5 text-sm first:border-0"><p>{h.title}</p><p className="text-[11px] text-ink3">{db.subjects.find((z) => z.id === h.subjectId)?.name} · до {fmtDate(h.due)}</p></div>) : <p className="text-sm text-ink3">Заданий нет</p>}</Tile>
      <Tile><p className="text-xs text-ink3">Посещаемость уроков</p><p className="tnum mt-1 font-serif text-2xl font-semibold">{s.lessonPct}%</p></Tile>
    </div>
  );
}

function PPay({ s }: { s: Student }) {
  const { db, toast } = useApp();
  const [step, setStep] = useState<"idle" | "choose" | "redirected">("idle");
  const st = db.settings;
  const providers = [
    ...(st.paymentMerchant ? [["Payme", "#33cccc"]] : []),
    ...(st.clickService && st.clickMerchant ? [["Click", "#0aa1e6"]] : []),
  ] as [string, string][];
  const [prov, setProv] = useState(providers[0]?.[0] ?? "Payme");
  const due = remaining(s);
  const amount = due || s.tuition;
  const online = !!st.paymentsOn && providers.length > 0;
  // Переход на защищённую страницу оплаты. Платёж фиксируется по подтверждению платёжной системы (callback на сервер школы).
  const pay = () => {
    const url = prov === "Payme"
      ? `https://checkout.paycom.uz/${btoa(`m=${st.paymentMerchant};ac.student_id=${s.id};a=${amount * 100};l=ru`)}`
      : `https://my.click.uz/services/pay?service_id=${encodeURIComponent(st.clickService ?? "")}&merchant_id=${encodeURIComponent(st.clickMerchant ?? "")}&amount=${amount}&transaction_param=${encodeURIComponent(s.id)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    setStep("redirected");
    toast(`Открыта страница оплаты ${prov}`, "info", `${uzs(amount)} · платёж отразится после подтверждения`);
  };
  const hist = db.txns.filter((t) => t.studentId === s.id).slice(0, 4);
  return (
    <div className="space-y-3">
      <Tile className={due ? "border-bad/30 bg-bad-50" : ""}><p className="text-xs text-ink3">{due ? "К оплате сейчас" : "Задолженности нет"}</p><p className="tnum mt-1 font-serif text-3xl font-semibold">{num(due)} <span className="text-base">UZS</span></p><p className="mt-1 text-xs text-ink2">Стоимость {num(s.tuition)}/мес{s.discount ? ` · скидка ${s.discount}%` : ""}</p></Tile>
      {step === "idle" && (online
        ? <Button variant="primary" size="lg" className="w-full" icon={CreditCard} onClick={() => setStep("choose")}>{due ? `Оплатить ${num(due)}` : `Оплатить следующий период · ${num(s.tuition)}`}</Button>
        : <Tile className="text-center text-sm text-ink2">Оплата принимается в кассе школы. Онлайн-оплата появится, когда школа подключит Click или Payme.</Tile>)}
      {step === "choose" && (<Tile className="anim-up"><p className="mb-2 text-sm font-semibold">Способ оплаты</p>
        <div className="space-y-2">{providers.map(([p, c]) => <button key={p} onClick={() => setProv(p)} className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm ${prov === p ? "border-brand bg-brand-50" : "border-line"}`}><span className="grid h-7 w-10 place-items-center rounded-md text-[10px] font-bold text-white" style={{ background: c }}>{p}</span><span className="flex-1 font-medium">{p}<span className="block text-[11px] font-normal text-ink3">Uzcard, Humo, Visa</span></span>{prov === p && <Check size={16} className="text-brand" />}</button>)}</div>
        <p className="mt-3 text-xs text-ink3">Данные карты вводятся на защищённой странице платёжной системы, школа их не получает.</p>
        <div className="mt-3 flex gap-2"><Button className="flex-1" onClick={() => setStep("idle")}>Отмена</Button><Button variant="primary" className="flex-1" onClick={pay}>Перейти к оплате</Button></div></Tile>)}
      {step === "redirected" && <Tile className="anim-up flex flex-col items-center py-6 text-center"><Loader2 size={28} className="animate-spin text-brand" /><p className="mt-2 font-serif text-lg font-semibold">Ожидаем подтверждение</p><p className="text-sm text-ink2">{uzs(amount)} · {prov}</p><p className="mt-1 text-xs text-ink3">Завершите оплату в открывшемся окне. Квитанция придёт в Telegram.</p><Button size="sm" className="mt-3" onClick={() => setStep("idle")}>Закрыть</Button></Tile>}
      <p className="px-1 pt-1 text-xs font-semibold text-ink3">История платежей</p>
      {hist.length ? hist.map((t) => <Tile key={t.id} className="flex items-center justify-between py-2.5"><div><p className="text-sm font-medium">{t.method}</p><p className="text-[11px] text-ink3">{fmtDate(t.date)} · {t.receipt}</p></div><p className="tnum font-semibold text-ok">+{num(t.amount)}</p></Tile>) : <p className="px-1 text-sm text-ink3">Оплата вперёд за {s.billing === "quarterly" ? "квартал" : "год"}</p>}
    </div>
  );
}

function PExit({ s }: { s: Student }) {
  const { upsert, toast } = useApp();
  const x = useExtra();
  const people = [...s.guardians.map((g) => ({ id: g.id, name: g.name, relation: g.relation, phone: g.phone })), ...(x.trusted[s.id] ?? [])];
  const [pid, setPid] = useState(people[0]?.id ?? "");
  const mine = x.pickups.find((p) => p.studentId === s.id && p.status === "pending");
  const create = () => {
    const p = people.find((a) => a.id === pid); if (!p) return;
    const code = String(100000 + Math.floor(Math.random() * 900000));
    setExtra((e) => ({ ...e, pickups: [{ id: `PK-${Date.now()}`, code, studentId: s.id, personId: p.id, personName: p.name, relation: p.relation, phone: p.phone, created: nowHM(), until: "18:00", status: "pending" }, ...e.pickups] }));
    toast("Код выхода создан", "success", `${code} · ${p.name}`);
  };
  return (
    <div className="space-y-3">
      <Tile className={s.pickupOnly ? "border-warn/40 bg-warn-50" : ""}><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">Отдавать только доверенному лицу</p><p className="mt-0.5 text-xs text-ink2">{s.pickupOnly ? "Ребёнок не выйдет сам через турникет" : "Ребёнок может уходить сам"}</p></div><Toggle checked={!!s.pickupOnly} label="Только доверенному лицу" onChange={(v) => { upsert("students", { ...s, pickupOnly: v }); toast(v ? "Включено: только доверенному лицу" : "Ограничение снято", "info"); }} /></div></Tile>
      <Tile><p className="mb-2 text-xs text-ink3">Кто может забрать</p>{people.map((p) => <button key={p.id} onClick={() => setPid(p.id)} className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left ${pid === p.id ? "bg-brand-50" : ""}`}><Avatar name={p.name} size={28} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.name}</span><span className="text-[11px] text-ink3">{p.relation}</span></span>{pid === p.id && <Check size={15} className="text-brand" />}</button>)}<Link href="/pickup" className="mt-1 inline-block px-2 text-xs text-brand">+ добавить доверенное лицо</Link></Tile>
      {mine ? <Tile className="text-center"><p className="text-xs text-ink3">Код для охраны · действует до {mine.until}</p><p className="tnum mt-1 font-serif text-4xl font-semibold tracking-[.25em]">{mine.code}</p><p className="mt-1 text-xs text-ink2">Забирает: {mine.personName}</p></Tile>
        : <Button variant="primary" size="lg" className="w-full" icon={KeyRound} onClick={create}>Создать код выхода</Button>}
      <p className="flex items-center gap-1.5 px-1 text-[11px] text-ink3"><Phone size={11} />Без кода охрана выдаст ребёнка только после звонка вам</p>
      <span className="hidden"><LogOut /></span>
    </div>
  );
}
function PMerits({ s }: { s: Student }) {
  const x = useExtra();
  const rec = x.conduct.filter((c) => c.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date));
  const total = rec.reduce((a, c) => a + c.points, 0);
  const res = x.results.filter((r) => r.studentId === s.id);
  return (
    <div className="space-y-3">
      <Tile className="text-center"><p className="text-xs text-ink3">Баллы поведения</p><p className={`tnum font-serif text-4xl font-semibold ${total >= 0 ? "text-ok" : "text-bad"}`}>{total > 0 ? "+" : ""}{total}</p></Tile>
      {rec.filter((c) => c.award).map((c) => <Tile key={c.id} className="flex items-center gap-3 border-warn/30 bg-warn-50"><Award className="text-warn" size={22} /><div><p className="text-sm font-semibold">{c.kind}</p><p className="text-[11px] text-ink3">{fmtDate(c.date)}{c.note && ` · ${c.note}`}</p></div></Tile>)}
      {res.map((r) => { const z = x.quizzes.find((q) => q.id === r.quizId); return <Tile key={r.id} className="flex items-center justify-between"><div><p className="text-sm font-medium">{z?.title}</p><p className="text-[11px] text-ink3">{fmtDate(r.date)}</p></div><Badge tone={r.score / r.total >= 0.8 ? "ok" : "warn"}>{r.score}/{r.total}{r.place ? ` · ${r.place} место` : ""}</Badge></Tile>; })}
      {rec.filter((c) => !c.award).slice(0, 5).map((c) => <Tile key={c.id} className="flex items-center justify-between py-2.5"><span className="text-sm">{c.kind}</span><span className={`tnum text-sm font-semibold ${c.points > 0 ? "text-ok" : "text-bad"}`}>{c.points > 0 ? "+" : ""}{c.points}</span></Tile>)}
    </div>
  );
}
