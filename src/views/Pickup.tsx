"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Ban, Check, KeyRound, Phone, Plus, QrCode, ShieldCheck, Trash2, UserCheck, Users, XCircle } from "lucide-react";
import { useApp } from "@/lib/store";
import { setExtra, useExtra, type Pickup, type Trusted } from "@/lib/extra";
import { Avatar, Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Select, Segmented, StatCard } from "@/components/ui";
import { hash, nowHM, TODAY } from "@/lib/utils";
import { myChildId } from "@/lib/app";
import type { Student } from "@/lib/types";
import { shortName, PresenceBadge } from "./Students";

/** Все, кто может забрать ребёнка: законные представители + добавленные родителем доверенные лица. */
function useTrusted(s: Student | undefined) {
  const x = useExtra();
  return useMemo<Trusted[]>(() => !s ? [] : [
    ...s.guardians.map((g) => ({ id: g.id, name: g.name, relation: g.relation, phone: g.phone, doc: "Паспорт · в профиле" })),
    ...(x.trusted[s.id] ?? []),
  ], [s, x.trusted]);
}

/** Визуальный QR-образ кода выхода (сканер поста охраны считывает код из него). */
function FakeQR({ code, size = 132 }: { code: string; size?: number }) {
  const n = 21, c = size / n;
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const on = (x: number, y: number) => {
    if (finder(x, y)) { const lx = x >= n - 7 ? x - (n - 7) : x, ly = y >= n - 7 ? y - (n - 7) : y; return lx === 0 || lx === 6 || ly === 0 || ly === 6 || (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4); }
    return hash(code + x + ":" + y) % 2 === 0;
  };
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`QR-код ${code}`} className="rounded-md bg-white p-1">
      {Array.from({ length: n * n }, (_, i) => { const x = i % n, y = Math.floor(i / n); return on(x, y) ? <rect key={i} x={x * c} y={y * c} width={c} height={c} fill="#1d2433" /> : null; })}
    </svg>
  );
}

const ST: Record<Pickup["status"], ["ok" | "warn" | "bad", string]> = { pending: ["warn", "Ожидает"], done: ["ok", "Выдан"], denied: ["bad", "Отказ"] };

export function PickupPage() {
  const { role } = useApp();
  const [mode, setMode] = useState<"post" | "log" | "parent">(role === "parent" ? "parent" : "post");
  return (
    <>
      <PageHeader title="Безопасный выход" sub="Ребёнка отдают только доверенному лицу: по одноразовому коду из Telegram-бота и сверке с фото"
        actions={role !== "parent" ? <Segmented value={mode} onChange={setMode} options={[{ value: "post", label: "Пост охраны" }, { value: "log", label: "Коды и журнал" }, { value: "parent", label: "Код по звонку родителя" }]} /> : undefined} />
      {mode === "post" && <GuardPost />}
      {mode === "log" && <PickupLog />}
      {mode === "parent" && <ParentPanel />}
    </>
  );
}

/* ---------------- Пост охраны ---------------- */
function GuardPost() {
  const { db, simulatePass, patch, toast } = useApp();
  const x = useExtra();
  const [code, setCode] = useState("");
  const [checked, setChecked] = useState(false);
  const [deny, setDeny] = useState(false);
  const [reason, setReason] = useState("Лицо не совпадает с фото");
  const [manual, setManual] = useState(false);
  const p = code.length === 6 ? x.pickups.find((a) => a.code === code) : undefined;
  const s = p ? db.students.find((a) => a.id === p.studentId) : undefined;
  const expired = p && p.status === "pending" && nowHM() > p.until;
  const problem = !p ? (code.length === 6 ? "Код не найден. Попросите родителя создать новый код в боте." : null)
    : p.status === "done" ? `Код уже использован в ${p.handledAt}.` : p.status === "denied" ? "По этому коду уже был отказ." : expired ? `Код истёк в ${p.until}.` : s && s.today.state !== "in" ? (s.today.state === "out" ? `Ученик уже покинул школу в ${s.today.outAt}.` : "Ученика сегодня нет в школе.") : s?.blocked ? "Карта ученика заблокирована — свяжитесь с администрацией." : null;
  const notifyParent = (st: Student, text: string) => patch((d) => ({ ...d, notifications: [{ id: `N-${Date.now()}`, studentId: st.id, kind: "Выход", channel: "telegram", date: TODAY, time: nowHM(), status: "pending", to: (st.guardians.find((g) => g.primary) ?? st.guardians[0]).phone, text }, ...d.notifications] }));
  const reset = () => { setCode(""); setChecked(false); };
  const release = () => {
    if (!p || !s) return;
    const r = simulatePass(s.id, "out", true);
    if (!r) return;
    setExtra((e) => ({ ...e, pickups: e.pickups.map((a) => (a.id === p.id ? { ...a, status: "done", handledAt: nowHM(), by: "Пост охраны" } : a)) }));
    notifyParent(s, `${shortName(s)} передан(а) доверенному лицу: ${p.personName} (${p.relation.toLowerCase()}). Время: ${nowHM()}`);
    toast("Ребёнок выдан", "success", `${shortName(s)} → ${p.personName}`);
    reset();
  };
  const refuse = () => {
    if (!p || !s) return;
    setExtra((e) => ({ ...e, pickups: e.pickups.map((a) => (a.id === p.id ? { ...a, status: "denied", handledAt: nowHM(), reason, by: "Пост охраны" } : a)) }));
    notifyParent(s, `⚠️ Охрана НЕ выдала ${s.first}: ${reason.toLowerCase()}. Человек: ${p.personName}. Пожалуйста, свяжитесь со школой.`);
    toast("Выдача отклонена, родитель предупреждён", "warn", reason);
    setDeny(false); reset();
  };
  const pending = x.pickups.filter((a) => a.status === "pending");
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <Card className="p-5">
          <p className="flex items-center gap-2 text-sm font-semibold"><KeyRound size={16} className="text-brand" />Введите код или отсканируйте QR</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input inputMode="numeric" maxLength={6} value={code} autoFocus aria-label="Код выхода" placeholder="••••••"
              onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setChecked(false); }}
              className="tnum h-14 w-56 rounded-lg border-2 border-line bg-white text-center font-serif text-3xl tracking-[.35em] focus:border-brand focus:outline-none" />
            <Button icon={QrCode} onClick={() => { const a = pending[0]; if (a) { setCode(a.code); toast("QR считан", "info", `Код ${a.code}`); } else toast("Нет активных кодов", "info"); }}>Сканировать QR</Button>
            <Button variant="ghost" icon={Users} onClick={() => setManual(true)}>Без кода</Button>
          </div>
          {code.length > 0 && code.length < 6 && <p className="mt-2 text-xs text-ink3">Ещё {6 - code.length} цифр…</p>}
        </Card>

        {problem && (
          <Card className="anim-up flex items-start gap-3 border-bad/30 bg-bad-50 p-5 text-bad"><XCircle size={22} className="shrink-0" /><div><p className="font-semibold">Выдавать нельзя</p><p className="mt-0.5 text-sm">{problem}</p></div></Card>
        )}

        {p && s && !problem && (
          <Card className="anim-up overflow-hidden">
            <div className="grid gap-px bg-line xl:grid-cols-2">
              <div className="bg-white p-5"><p className="text-xs font-semibold uppercase tracking-wider text-ink3">Ученик</p>
                <div className="mt-3 flex items-center gap-4"><Avatar name={shortName(s)} size={64} /><div><p className="font-serif text-lg font-semibold">{s.fullName}</p><p className="text-sm text-ink2">{s.classId} класс</p><div className="mt-1.5"><PresenceBadge s={s} /></div></div></div></div>
              <div className="bg-white p-5"><p className="text-xs font-semibold uppercase tracking-wider text-ink3">Забирает</p>
                <div className="mt-3 flex items-center gap-4"><div className="relative"><Avatar name={p.personName} size={64} /><span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-ok text-white"><ShieldCheck size={13} /></span></div>
                  <div><p className="font-serif text-lg font-semibold">{p.personName}</p><p className="text-sm text-ink2">{p.relation}</p><p className="tnum mt-1 flex items-center gap-1 text-sm text-ink2"><Phone size={13} />{p.phone}</p></div></div></div>
            </div>
            <div className="space-y-3 p-5">
              <div className="flex flex-wrap gap-2 text-xs"><Badge tone="ok" dot>Код действителен до {p.until}</Badge><Badge tone="brand">Создан родителем в {p.created}</Badge>{s.medical && <Badge tone="warn">Мед.: {s.medical}</Badge>}</div>
              <label className="flex items-center gap-3 rounded-lg border border-line p-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={checked} onChange={(e) => setChecked(e.target.checked)} />Я сверил лицо с фото и проверил документ</label>
              <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" icon={Ban} onClick={() => setDeny(true)}>Отказать</Button><Button variant="primary" size="lg" icon={UserCheck} disabled={!checked} onClick={release}>Выдать ребёнка</Button></div>
            </div>
          </Card>
        )}
      </div>

      <Card className="h-fit"><CardHeader title="Ожидают выдачи" sub="Активные коды на сегодня" />
        <ul className="px-3 pb-3">{pending.length === 0 && <li className="py-6 text-center text-sm text-ink3">Нет активных кодов</li>}
          {pending.map((a) => { const st = db.students.find((q) => q.id === a.studentId)!; return (
            <li key={a.id}><button onClick={() => { setCode(a.code); setChecked(false); }} className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 ${code === a.code ? "bg-brand-50" : ""}`}>
              <Avatar name={shortName(st)} size={30} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{shortName(st)} <span className="text-ink3">· {st.classId}</span></p><p className="truncate text-xs text-ink3">{a.relation}: {a.personName.split(" ").slice(0, 2).join(" ")}</p></div><span className="tnum text-xs text-ink3">до {a.until}</span></button></li>); })}
        </ul></Card>

      <Modal open={deny} onClose={() => setDeny(false)} title="Отказать в выдаче" sub="Родитель получит срочное уведомление" footer={<><Button onClick={() => setDeny(false)}>Отмена</Button><Button variant="danger" onClick={refuse}>Отказать</Button></>}>
        <Field label="Причина"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{["Лицо не совпадает с фото", "Нет документа", "Человек в неадекватном состоянии", "Ребёнок не узнаёт человека", "Другое"].map((r) => <option key={r}>{r}</option>)}</Select></Field>
      </Modal>
      <ManualModal open={manual} onClose={() => setManual(false)} />
    </div>
  );
}

/* ---- Выдача без кода: только после звонка основному родителю ---- */
function ManualModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, simulatePass, toast } = useApp();
  const [q, setQ] = useState(""), [sid, setSid] = useState(""), [pid, setPid] = useState(""), [called, setCalled] = useState(false);
  const s = db.students.find((a) => a.id === sid);
  const people = useTrusted(s);
  const hits = q.length >= 2 ? db.students.filter((a) => a.fullName.toLowerCase().includes(q.toLowerCase())).slice(0, 5) : [];
  const close = () => { setQ(""); setSid(""); setPid(""); setCalled(false); onClose(); };
  const person = people.find((a) => a.id === pid);
  return (
    <Modal open={open} onClose={close} title="Выдача без кода" sub="Только лицам из списка доверенных и после звонка основному родителю"
      footer={<><Button onClick={close}>Отмена</Button><Button variant="primary" icon={UserCheck} disabled={!s || !person || !called || s.today.state !== "in"} onClick={() => { if (!s || !person) return; if (simulatePass(s.id, "out", true)) { setExtra((e) => ({ ...e, pickups: [{ id: `PK-${Date.now()}`, code: "—", studentId: s.id, personId: person.id, personName: person.name, relation: person.relation, phone: person.phone, created: nowHM(), until: nowHM(), status: "done", handledAt: nowHM(), by: "Пост охраны (звонок)" }, ...e.pickups] })); toast("Выдано после подтверждения по телефону", "success", `${shortName(s)} → ${person.name}`); close(); } }}>Выдать</Button></>}>
      {!s ? (<div className="relative"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ФИО ученика…" autoFocus />{hits.length > 0 && <div className="absolute z-10 mt-1 w-full rounded-xl border border-line bg-white p-1 shadow-xl">{hits.map((h) => <button key={h.id} onClick={() => setSid(h.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50">{h.fullName}<span className="ml-auto text-xs text-ink3">{h.classId}</span></button>)}</div>}</div>) : (
        <div className="space-y-4">
          <div className="flex items-center gap-3"><Avatar name={shortName(s)} size={40} /><div className="flex-1"><p className="font-medium">{s.fullName}</p><p className="text-xs text-ink3">{s.classId}</p></div><PresenceBadge s={s} /></div>
          <div><p className="mb-2 text-xs font-medium text-ink2">Кто пришёл</p><div className="grid gap-2 sm:grid-cols-2">{people.map((a) => <button key={a.id} onClick={() => setPid(a.id)} className={`flex items-center gap-2 rounded-lg border p-2.5 text-left text-sm ${pid === a.id ? "border-brand bg-brand-50" : "border-line hover:bg-slate-50"}`}><Avatar name={a.name} size={30} /><span className="min-w-0"><span className="block truncate font-medium">{a.name}</span><span className="text-xs text-ink3">{a.relation}</span></span></button>)}</div></div>
          <div className="flex items-center justify-between rounded-lg bg-warn-50 p-3 text-sm text-warn"><span className="flex items-center gap-2"><Phone size={15} />Позвоните: {(s.guardians.find((g) => g.primary) ?? s.guardians[0]).phone}</span><Button size="sm" icon={called ? Check : Phone} onClick={() => setCalled(true)} disabled={called}>{called ? "Подтвердил" : "Родитель подтвердил"}</Button></div>
        </div>)}
    </Modal>
  );
}

/* ---------------- Журнал ---------------- */
function PickupLog() {
  const { db } = useApp();
  const x = useExtra();
  const [f, setF] = useState<"all" | Pickup["status"]>("all");
  const rows = x.pickups.filter((p) => f === "all" || p.status === f);
  const cnt = (s: Pickup["status"]) => x.pickups.filter((p) => p.status === s).length;
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Ожидают" value={cnt("pending")} sub="активные коды" icon={KeyRound} tone="warn" /><StatCard label="Выдано сегодня" value={cnt("done")} sub="с проверкой" icon={UserCheck} tone="ok" delay={40} />
        <StatCard label="Отказов" value={cnt("denied")} sub="родители предупреждены" icon={AlertTriangle} tone="bad" delay={80} /><StatCard label="Доверенных лиц" value={db.students.reduce((a, s) => a + s.guardians.length, 0) + Object.values(x.trusted).reduce((a, t) => a + t.length, 0)} sub="во всей школе" icon={ShieldCheck} tone="brand" delay={120} />
      </div>
      <Card className="overflow-hidden"><div className="flex items-center justify-between border-b border-line px-4 py-3"><p className="text-sm font-semibold">Журнал выдачи за {TODAY.split("-").reverse().join(".")}</p><Segmented value={f} onChange={setF} options={[{ value: "all", label: "Все" }, { value: "pending", label: "Ожидают" }, { value: "done", label: "Выданы" }, { value: "denied", label: "Отказы" }]} /></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead className="bg-slate-50/70 text-left text-xs text-ink2"><tr>{["Ученик", "Кто забирает", "Код", "Создан", "Обработан", "Статус"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
          <tbody>{rows.map((p) => { const s = db.students.find((a) => a.id === p.studentId)!; return (
            <tr key={p.id} className="border-t border-line2"><td className="px-4 py-2.5"><Link href={`/students/${s.id}`} className="flex items-center gap-2 font-medium hover:underline"><Avatar name={shortName(s)} size={26} />{shortName(s)} <span className="text-ink3">· {s.classId}</span></Link></td>
              <td className="px-4"><p>{p.personName}</p><p className="text-xs text-ink3">{p.relation}</p></td><td className="tnum px-4 font-mono">{p.code}</td><td className="tnum px-4">{p.created}</td><td className="px-4"><span className="tnum">{p.handledAt ?? "—"}</span>{p.by && <span className="block text-xs text-ink3">{p.by}</span>}</td>
              <td className="px-4"><Badge tone={ST[p.status][0]} dot>{ST[p.status][1]}</Badge>{p.reason && <span className="mt-0.5 block text-xs text-bad">{p.reason}</span>}</td></tr>); })}</tbody></table></div></Card>
    </>
  );
}

/* ---------------- Кабинет родителя ---------------- */
function ParentPanel() {
  const { db, role, toast } = useApp();
  const x = useExtra();
  const [sid, setSid] = useState(() => myChildId() || db.students[0]?.id || "");
  const s = db.students.find((a) => a.id === sid)!;
  const people = useTrusted(s);
  const [pid, setPid] = useState("");
  const [until, setUntil] = useState("18:00");
  const [add, setAdd] = useState(false);
  const [nf, setNf] = useState({ name: "", relation: "Бабушка", phone: "", doc: "" });
  const person = people.find((a) => a.id === pid) ?? people[0];
  const mine = x.pickups.filter((p) => p.studentId === s.id && p.status === "pending");
  const create = () => {
    if (!person) return;
    const code = String(100000 + Math.floor(Math.random() * 900000));
    setExtra((e) => ({ ...e, pickups: [{ id: `PK-${Date.now()}`, code, studentId: s.id, personId: person.id, personName: person.name, relation: person.relation, phone: person.phone, created: nowHM(), until, status: "pending" }, ...e.pickups] }));
    toast("Код создан и отправлен в Telegram", "success", `${code} для ${person.name}`);
  };
  const extraIds = new Set((x.trusted[s.id] ?? []).map((t) => t.id));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5">
        {role !== "parent" && <Field label="Ученик" className="mb-4"><Select value={sid} onChange={(e) => { setSid(e.target.value); setPid(""); }}>{db.students.filter((a) => a.today.state === "in").slice(0, 60).map((a) => <option key={a.id} value={a.id}>{a.fullName} · {a.classId}</option>)}</Select></Field>}
        <div className="flex items-center justify-between"><p className="text-sm font-semibold">Кто может забрать {s.first}</p><Button size="sm" icon={Plus} onClick={() => setAdd(true)}>Добавить</Button></div>
        <ul className="mt-3 space-y-2">{people.map((a) => (
          <li key={a.id} className={`flex items-center gap-3 rounded-lg border p-2.5 ${person?.id === a.id ? "border-brand bg-brand-50" : "border-line"}`}>
            <button onClick={() => setPid(a.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><Avatar name={a.name} size={36} /><span className="min-w-0"><span className="block truncate text-sm font-medium">{a.name}</span><span className="text-xs text-ink3">{a.relation} · {a.phone}</span></span></button>
            {extraIds.has(a.id) ? <Button size="sm" variant="ghost" icon={Trash2} aria-label="Удалить доверенное лицо" onClick={() => { setExtra((e) => ({ ...e, trusted: { ...e.trusted, [s.id]: (e.trusted[s.id] ?? []).filter((t) => t.id !== a.id) } })); toast("Доверенное лицо удалено", "info", a.name); }} /> : <Badge>Представитель</Badge>}</li>))}</ul>
        <div className="mt-5 grid gap-3 sm:grid-cols-2"><Field label="Кто заберёт сегодня"><Select value={person?.id} onChange={(e) => setPid(e.target.value)}>{people.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
          <Field label="Действует до"><Select value={until} onChange={(e) => setUntil(e.target.value)}>{["12:00", "14:00", "15:00", "16:00", "17:00", "18:00"].map((t) => <option key={t}>{t}</option>)}</Select></Field></div>
        <Button variant="primary" icon={KeyRound} className="mt-4 w-full" onClick={create}>Создать код выхода</Button>
      </Card>
      <div className="space-y-4">
        <Card className="p-5"><p className="text-sm font-semibold">Так это выглядит в Telegram</p>
          {mine.length === 0 ? <p className="mt-6 py-8 text-center text-sm text-ink3">Создайте код — он появится здесь</p> : mine.slice(0, 2).map((p) => (
            <div key={p.id} className="mt-3 rounded-2xl bg-[#e7ebf0] p-3"><div className="max-w-[92%] rounded-2xl rounded-tl-sm bg-white p-3 text-[13px] shadow-sm">
              <p>🔐 Код выхода для <b>{s.first}</b></p><p className="mt-1">Забирает: {p.personName} ({p.relation.toLowerCase()})</p><p>Действует сегодня до {p.until}</p>
              <div className="mt-3 flex items-center gap-4"><FakeQR code={p.code} /><div><p className="text-xs text-ink3">Код для охраны</p><p className="tnum font-serif text-3xl font-semibold tracking-widest">{p.code}</p></div></div>
              <p className="mt-2 text-[11px] text-ink3">Покажите QR или назовите код на посту охраны. Код одноразовый.</p></div></div>))}
        </Card>
        <Card className="p-5 text-sm text-ink2"><p className="mb-2 font-semibold text-ink">Почему это безопасно</p><ul className="space-y-1.5"><li>• Код одноразовый и действует ограниченное время.</li><li>• Охрана видит фото и сверяет документ.</li><li>• Без кода — только после звонка основному родителю.</li><li>• О каждой выдаче и отказе родитель узнаёт мгновенно.</li></ul></Card>
      </div>
      <Modal open={add} onClose={() => setAdd(false)} title="Новое доверенное лицо" sub={`Сможет забирать: ${s.fullName}`} footer={<><Button onClick={() => setAdd(false)}>Отмена</Button><Button variant="primary" onClick={() => { if (!nf.name.trim() || nf.phone.replace(/\D/g, "").length < 9) { toast("Укажите ФИО и телефон", "error"); return; } const t: Trusted = { id: `TR-${Date.now()}`, ...nf, doc: nf.doc || "—" }; setExtra((e) => ({ ...e, trusted: { ...e.trusted, [s.id]: [...(e.trusted[s.id] ?? []), t] } })); setPid(t.id); toast("Доверенное лицо добавлено", "success", nf.name); setNf({ name: "", relation: "Бабушка", phone: "", doc: "" }); setAdd(false); }}>Добавить</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="ФИО" className="sm:col-span-2"><Input value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} /></Field><Field label="Кем приходится"><Select value={nf.relation} onChange={(e) => setNf({ ...nf, relation: e.target.value })}>{["Бабушка", "Дедушка", "Тётя", "Дядя", "Брат/сестра (18+)", "Няня", "Водитель семьи"].map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Телефон"><Input value={nf.phone} onChange={(e) => setNf({ ...nf, phone: e.target.value })} placeholder="+998 90 123 45 67" /></Field><Field label="Документ (серия и номер)" className="sm:col-span-2"><Input value={nf.doc} onChange={(e) => setNf({ ...nf, doc: e.target.value })} placeholder="AA 1234567" /></Field></div>
      </Modal>
    </div>
  );
}
