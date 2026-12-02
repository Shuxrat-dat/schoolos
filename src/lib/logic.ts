/**
 * Общая бизнес-логика SchoolOS: работает и в браузере, и на сервере (без React и без браузерных API).
 * Сервер проводит здесь события турникетов, браузер — ручные действия пользователей.
 */
import type { DB, Gate, Notification, PassEvent, Student } from "./types";
import { fmtDate, isoLocal } from "./utils";

/** Сегодняшняя дата по часам устройства (вычисляется при каждом вызове: сервер работает круглосуточно). */
export const today = () => isoLocal(new Date());

/** Стоимость текущего периода оплаты: месяц, квартал (3 мес.) или учебный год (10 мес.). */
export const periodCost = (s: Student) => s.tuition * (s.billing === "quarterly" ? 3 : s.billing === "yearly" ? 10 : 1);
export const remaining = (s: Student) => Math.max(0, periodCost(s) - s.paid);
/** Статус оплаты по сумме, внесённой за текущий период. */
export function payStatusFor(s: Student, paid: number): Student["payStatus"] {
  if (paid >= periodCost(s)) return "paid";
  const late = s.payStatus === "overdue" || (!!s.nextPay && s.nextPay < today());
  if (late) return "overdue";
  return paid > 0 ? "partial" : "pending";
}
export const mealEntitled = (s: Student) => s.today.state !== "absent" && s.mealPlan !== "none" && !s.mealExempt && s.mealPaid && s.status === "active";

export function computeStats(db: DB) {
  const T = today();
  const st = db.students;
  const total = st.length;
  const present = st.filter((s) => s.today.state !== "absent").length;
  const inSchool = st.filter((s) => s.today.state === "in").length;
  const exited = st.filter((s) => s.today.state === "out").length;
  const late = st.filter((s) => s.today.late && s.today.state !== "absent").length;
  const month = T.slice(0, 7);
  const monthPaid = db.txns.filter((t) => t.date.startsWith(month)).reduce((a, t) => a + (t.kind === "refund" ? -t.amount : t.amount), 0);
  const debt = st.filter((s) => s.payStatus === "overdue").reduce((a, s) => a + remaining(s), 0);
  const debtors = st.filter((s) => s.payStatus === "overdue").length;
  const expected = st.filter((s) => s.payStatus === "pending" || s.payStatus === "partial").reduce((a, s) => a + remaining(s), 0);
  const rate = Math.round((monthPaid / Math.max(1, monthPaid + expected + debt)) * 1000) / 10;
  const entitled = st.filter(mealEntitled).length;
  const excusedAbs = st.filter((s) => s.today.state === "absent" && s.today.excused).length;
  const cancelled = st.filter((s) => s.today.state === "absent" && s.mealPlan !== "none" && !s.mealExempt && s.mealPaid).length;
  const blocked = st.filter((s) => s.blocked).length;
  const gatesErr = db.gates.filter((g) => !g.online).length;
  const entries = db.events.filter((e) => e.type === "in" && e.date === T).length;
  const exits = db.events.filter((e) => e.type === "out" && e.date === T).length;
  return { total, present, absent: total - present, inSchool, exited, late, monthPaid, debt, debtors, expected, rate, entitled, excusedAbs, cancelled, blocked, gatesErr, entries, exits, teachers: db.teachers.length };
}
export type Stats = ReturnType<typeof computeStats>;

/** Новый учебный день: сбрасываем присутствие, счётчики турникетов и порции кухни. Журналы не трогаем. */
export function rollover(d: DB): DB {
  const T = today();
  if (d.day === T) return d;
  return {
    ...d, day: T,
    students: d.students.map((s) => ({ ...s, today: { state: "absent" as const } })),
    gates: d.gates.map((g) => ({ ...g, today: 0 })),
    kitchen: { ...d.kitchen, prepared: {}, served: {}, planGeneratedAt: null },
  };
}

/* ---------- проходы через турникеты ---------- */
/** Опозданием считается вход позже этого времени (HH:MM). */
export const LATE_AFTER = "08:35";
/** Проход, зарегистрированный охраной вручную (карта забыта, лицо не распознано, выдача ребёнка на посту). */
export const MANUAL_GATE: Gate = { id: "manual", name: "Пост охраны (вручную)", kind: "in", online: true, firmware: "—", lastPing: "—", today: 0 };
/** Событие терминала Hikvision в том виде, в каком его отдаёт очередь сервера. */
export interface HikEventDTO { seq: number; ip: string; date: string; time: string; employeeNo: string; cardNo: string; name: string; attendance?: string }
const norm = (v?: string) => (v ?? "").trim().toLowerCase();
/** Ученик по номеру из терминала: поле «ID в терминале», затем ID ученика, затем номер карты. */
export function findStudentByHik(students: Student[], employeeNo: string, cardNo: string): Student | undefined {
  const e = norm(employeeNo), c = norm(cardNo);
  if (e) { const s = students.find((x) => norm(x.hikId) === e) ?? students.find((x) => norm(x.id) === e); if (s) return s; }
  if (c) return students.find((x) => norm(x.rfid) === c || norm(x.hikId) === c);
  return undefined;
}
const secs = (t: string) => { const [h, m, x] = t.split(":").map(Number); return h * 3600 + m * 60 + (x || 0); };

/**
 * Проводит один проход через базу: событие в журнал, присутствие ученика, счётчик турникета, уведомления родителю.
 * Проходы за прошлые дни попадают только в журнал и не меняют сегодняшнее присутствие.
 */
export function applyPass(x: DB, sid: string, type: "in" | "out", gateId: string, date: string, time: string, idSuffix = ""): DB {
  const s = x.students.find((st) => st.id === sid);
  if (!s) return x;
  const hm = time.slice(0, 5);
  const isToday = date === today();
  const isLate = isToday && type === "in" && hm > LATE_AFTER && s.today.state === "absent";
  const stamp = `${Date.now()}${idSuffix}`;
  const ev: PassEvent = { id: `E-${stamp}`, studentId: s.id, type, date, time, gate: gateId, rfid: s.rfid, notify: isToday ? "pending" : "sent" };
  const gateName = x.gates.find((g) => g.id === gateId)?.name ?? MANUAL_GATE.name;
  const g0 = s.guardians.find((g) => g.primary) ?? s.guardians[0];
  const nts: Notification[] = [];
  if (isToday && g0) {
    // Уведомление ставится в очередь; статус доставки обновляет сервер отправки (Telegram/SMS).
    nts.push({ id: `N-${stamp}`, studentId: s.id, kind: type === "in" ? "Вход" : "Выход", channel: "telegram", date, time: hm, status: "pending", to: g0.phone, text: type === "in"
      ? `Уважаемый родитель!\nВаш ребёнок ${s.last} ${s.first} пришёл в школу (${gateName}).\nВремя: ${hm}\nДата: ${fmtDate(date)}`
      : `Ваш ребёнок ${s.last} ${s.first} покинул территорию школы.\nВремя: ${hm}` });
    if (isLate) nts.push({ id: `N-${stamp}L`, studentId: s.id, kind: "Опоздание", channel: "telegram", date, time: hm, status: "pending", to: g0.phone, text: `Ваш ребёнок ${s.last} ${s.first} опоздал на занятия. Время входа: ${hm}` });
  }
  return {
    ...x,
    students: !isToday ? x.students : x.students.map((st) => st.id !== sid ? st : { ...st, today: type === "in" ? { ...st.today, state: "in" as const, inAt: st.today.inAt ?? hm, outAt: undefined, late: st.today.late ?? isLate, excused: false } : { ...st.today, state: "out" as const, outAt: hm } }),
    events: [ev, ...x.events], notifications: [...nts, ...x.notifications],
    gates: !isToday ? x.gates : x.gates.map((gt) => gt.id === gateId ? { ...gt, today: gt.today + 1, lastPing: hm } : gt),
  };
}

/** Итог переноса пачки событий терминалов — для подсказок охране. */
export interface HikBatchResult { applied: { name: string; type: "in" | "out"; gate: string; time: string; today: boolean; alert?: string }[]; unknown: string[]; newGates: string[] }

/**
 * Переносит события терминалов в базу. Направление берётся из настройки турникета (вход/выход) по IP терминала.
 * Новый терминал добавляется автоматически: направление — из режима учёта (checkIn/checkOut), иначе «вход».
 * Повторное распознавание того же ученика на том же направлении в течение 60 секунд не считается новым проходом.
 */
export function applyHikEvents(d: DB, events: HikEventDTO[], cursor: number, out?: HikBatchResult, queue?: string): DB {
  const T = today();
  let x: DB = { ...d, hikCursor: cursor, hikQueue: queue ?? d.hikQueue };
  events.forEach((e, i) => {
    let gate = x.gates.find((g) => g.ip && g.ip === e.ip);
    if (!gate) {
      gate = { id: `G-${e.ip}`, name: `Терминал ${e.ip}`, kind: e.attendance === "checkOut" ? "out" : "in", online: true, firmware: "—", lastPing: e.time.slice(0, 5), today: 0, ip: e.ip, model: "Hikvision" };
      x = { ...x, gates: [...x.gates, gate] };
      out?.newGates.push(gate.name);
    }
    const s = findStudentByHik(x.students, e.employeeNo, e.cardNo);
    if (!s) { out?.unknown.push(e.employeeNo || e.cardNo); return; }
    const type = gate.kind;
    const prev = x.events.find((ev) => ev.studentId === s.id && ev.date === e.date);
    if (prev && prev.type === type && Math.abs(secs(prev.time) - secs(e.time)) < 60) return;
    x = applyPass(x, s.id, type, gate.id, e.date, e.time, `-${e.seq}-${i}`);
    // Терминал уже открыл турникет — проход фиксируем, но предупреждаем охрану о нарушении правил.
    const alert = s.blocked ? "доступ ученика заблокирован в системе" : s.status !== "active" ? "ученик не числится активным" : type === "out" && s.pickupOnly ? "ребёнка отдают только доверенному лицу" : undefined;
    out?.applied.push({ name: `${s.last} ${s.first}`, type, gate: gate.name, time: e.time.slice(0, 5), today: e.date === T, alert });
  });
  return x;
}
