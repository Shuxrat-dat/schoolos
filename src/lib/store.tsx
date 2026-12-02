"use client";
/**
 * Состояние приложения в браузере.
 *
 * Данные школы хранятся на сервере (data/state.json). После входа браузер получает их копию (с учётом роли),
 * а каждое изменение отправляет на сервер в виде небольших операций (lib/sync.ts). Раз в 3 секунды браузер
 * спрашивает сервер, не изменилось ли что-то (проходы через турникеты, правки других сотрудников), и обновляется.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { DB, Role, Lang, Student, Notification, Txn, AttStatus, AppUser } from "./types";
import { buildEmpty } from "./seed";
import { nowHM, monthLabel, isoLocal, TODAY } from "./utils";
import { setSessionScope } from "./app";
import { diff, type Op } from "./sync";
import { applyPass, computeStats, mealEntitled, payStatusFor, today, MANUAL_GATE, type Stats } from "./logic";
import { demoExtra, emptyExtra, getExtra, replaceExtra, subscribeExtra, type Extra } from "./extra";

export { periodCost, remaining, payStatusFor, mealEntitled, computeStats, LATE_AFTER, MANUAL_GATE, findStudentByHik, applyPass, applyHikEvents } from "./logic";
export type { Stats, HikEventDTO, HikBatchResult } from "./logic";

export type ToastKind = "success" | "error" | "info" | "warn";
export interface ToastItem { id: number; msg: string; kind: ToastKind; sub?: string }
export type Coll = "students" | "teachers" | "subjects" | "rooms" | "staff" | "users" | "discounts" | "homework" | "lessons" | "mailings" | "schedule" | "classes";

/** Пароль: от 8 символов, буквы и цифры. Возвращает текст ошибки или null. (Та же проверка повторяется на сервере.) */
export function passwordProblem(pw: string) {
  if (pw.length < 8) return "Пароль должен быть не короче 8 символов";
  if (!/[A-Za-zА-Яа-яЁё]/.test(pw) || !/\d/.test(pw)) return "Пароль должен содержать буквы и цифры";
  return null;
}

interface Ctx {
  db: DB; stats: Stats; role: Role; me: AppUser | null; needsSetup: boolean;
  /** Связь с сервером: false — изменения копятся и будут отправлены, когда связь восстановится. */
  online: boolean;
  login: (email: string, password: string) => Promise<string | null>; logout: () => void;
  setupAdmin: (p: { school: string; name: string; email: string; password: string; mode: "empty" | "demo" }) => Promise<string | null>;
  /** Пароль другого пользователя (руководитель). Возвращает текст ошибки или null. */
  setUserPassword: (userId: string, password: string, mustChange?: boolean) => Promise<string | null>;
  /** Смена собственного пароля. Возвращает текст ошибки или null. */
  changePassword: (current: string, password: string) => Promise<string | null>;
  lang: Lang; setLang: (l: Lang) => void; hydrated: boolean;
  toasts: ToastItem[]; toast: (msg: string, kind?: ToastKind, sub?: string) => void; dismissToast: (id: number) => void;
  upsert: <T extends { id: string }>(c: Coll, item: T) => void; remove: (c: Coll, id: string) => void;
  patch: (fn: (d: DB) => DB) => void;
  simulatePass: (studentId?: string, forceType?: "in" | "out", viaPickup?: boolean) => { student: Student; type: "in" | "out" } | null;
  addPayment: (p: { studentId: string; amount: number; method: string; note?: string; kind?: Txn["kind"] }) => Txn;
  saveAttendance: (key: string, map: Record<string, AttStatus>, meta: { classId: string; subjectId: string; text: string }) => void;
  retryNotification: (id: string) => void; toggleGate: (id: string) => void;
  generateKitchenPlan: () => void; unread: number; markRead: () => void;
  sidebarCollapsed: boolean; setSidebarCollapsed: (b: boolean) => void;
  /** Принудительно получить свежие данные с сервера. */
  refresh: () => void;
}
const C = createContext<Ctx | null>(null);
export const useApp = () => { const c = useContext(C); if (!c) throw new Error("no provider"); return c; };

function readLS(key: string): string | null {
  if (typeof window === "undefined") return null;
  try { return localStorage.getItem(key); } catch { return null; }
}
const noopSubscribe = () => () => {};
const LEADERS: Role[] = ["superadmin", "director", "admin"];
const PASS_WATCHERS: Role[] = ["superadmin", "director", "deputy", "admin", "security"];

async function api<T>(url: string, body?: unknown): Promise<{ ok: boolean; status: number; data: T }> {
  const r = await fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  const data = r.status === 204 ? (null as T) : ((await r.json().catch(() => ({}))) as T);
  return { ok: r.ok, status: r.status, data };
}

type Phase = "boot" | "auth" | "ready" | "down";
interface StateResp { version: number; mode: "empty" | "demo" | null; me: AppUser; db: DB; extra: Extra | null }
interface SyncState { version: number; db: DB | null; extra: Extra | null; inflight: boolean; mode: StateResp["mode"] }
const NO_SYNC: SyncState = { version: -1, db: null, extra: null, inflight: false, mode: null };

function BootScreen() {
  return <div className="grid min-h-screen place-items-center bg-bg" aria-busy="true" aria-label="Загрузка"><div className="skel h-10 w-40" /></div>;
}
function DownScreen({ retry }: { retry: () => void }) {
  return (
    <div className="grid min-h-screen place-items-center bg-bg p-6">
      <div className="max-w-md rounded-2xl border border-line bg-card p-6 text-center shadow-sm">
        <p className="text-lg font-semibold">Сервер SchoolOS недоступен</p>
        <p className="mt-2 text-sm text-ink2">Проверьте, что компьютер-сервер включён и это устройство подключено к сети школы. Страница обновится автоматически.</p>
        <button type="button" onClick={retry} className="mt-4 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">Повторить</button>
      </div>
    </div>
  );
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("boot");
  const [needsSetup, setNeedsSetup] = useState(false);
  const [db, setDb] = useState<DB>(() => buildEmpty(""));
  const [me, setMe] = useState<AppUser | null>(null);
  const [online, setOnline] = useState(true);
  const [lang, setLangS] = useState<Lang>(() => (readLS("schoolos:lang") as Lang) || "ru");
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => readLS("schoolos:sidebar") === "1");
  const tid = useRef(0);

  const role: Role = me?.role ?? "parent";
  setSessionScope({ childIds: me?.studentIds ?? [], teacherId: me?.teacherId });

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((msg: string, kind: ToastKind = "success", sub?: string) => {
    const id = ++tid.current;
    setToasts((t) => [...t.slice(-3), { id, msg, kind, sub }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  /* ---------- синхронизация с сервером ---------- */
  // Последние данные, подтверждённые сервером; разница с текущими — это несохранённые изменения.
  const sync = useRef<SyncState>({ ...NO_SYNC });
  const dbRef = useRef(db);
  const meRef = useRef(me);
  useEffect(() => { dbRef.current = db; }, [db]);
  useEffect(() => { meRef.current = me; }, [me]);
  const extraTick = useSyncExternalStore(subscribeExtra, getExtra, () => null);

  const pending = useCallback(() => {
    const s = sync.current;
    return s.inflight || (!!s.db && dbRef.current !== s.db) || (!!s.extra && getExtra() !== s.extra);
  }, []);

  /** Новые проходы с турникетов, пришедшие с сервера, — подсказки охране и администрации. */
  const announce = useCallback((prev: DB | null, next: DB) => {
    if (!prev || !PASS_WATCHERS.includes(meRef.current?.role ?? "parent")) return;
    const known = new Set(prev.events.slice(0, 400).map((e) => e.id));
    const T = today();
    const fresh = next.events.slice(0, 50).filter((e) => !known.has(e.id) && e.date === T && e.gate !== MANUAL_GATE.id);
    const stu = new Map(next.students.map((s) => [s.id, s]));
    const gates = new Map(next.gates.map((g) => [g.id, g.name]));
    next.gates.filter((g) => !prev.gates.some((x) => x.id === g.id)).forEach((g) => toast(`Подключён новый терминал: ${g.name}`, "info", "Задайте название и направление на странице «Турникеты»"));
    if (!fresh.length) return;
    fresh.forEach((e) => {
      const s = stu.get(e.studentId);
      if (!s) return;
      // Терминал уже открыл турникет — проход зафиксирован, но охрану предупреждаем о нарушении правил.
      const alert = s.blocked ? "доступ ученика заблокирован в системе" : s.status !== "active" ? "ученик не числится активным" : e.type === "out" && s.pickupOnly ? "ребёнка отдают только доверенному лицу" : "";
      if (alert) toast(`Внимание: ${s.last} ${s.first} — ${alert}`, "warn", `${gates.get(e.gate) ?? "Терминал"} · ${e.time.slice(0, 5)}`);
    });
    if (fresh.length <= 3) fresh.forEach((e) => { const s = stu.get(e.studentId); if (s) toast(`${e.type === "in" ? "Вход" : "Выход"}: ${s.last} ${s.first}`, "success", `${gates.get(e.gate) ?? "Терминал"} · ${e.time.slice(0, 5)}`); });
    else toast(`С терминалов получено проходов: ${fresh.length}`, "info");
    setUnread((u) => u + fresh.length);
  }, [toast]);

  const signedOut = useCallback((setup: boolean) => {
    sync.current = { ...NO_SYNC };
    replaceExtra(null); setMe(null); setNeedsSetup(setup);
    setDb((d) => buildEmpty(d.settings.school));
    setPhase("auth");
  }, []);

  /** Получить данные с сервера. force — даже если версия не изменилась и есть неотправленные правки. */
  const pull = useCallback(async (force = false): Promise<boolean> => {
    const s = sync.current;
    for (let attempt = 0; attempt < 2; attempt++) {
      let r;
      try { r = await api<StateResp | { setup?: boolean; error?: string }>(`/api/state?since=${force ? -1 : s.version}`); }
      catch { setOnline(false); return false; }
      setOnline(true);
      if (r.status === 204) return true;
      // Сессия закрыта (смена пароля, блокировка, истёк срок) или база ещё не настроена.
      if (r.status === 401 || r.status === 409) { signedOut(r.status === 409); return false; }
      if (!r.ok) return false;
      const j = r.data as StateResp;
      setMe(j.me);
      // Пока в браузере есть неотправленные изменения, чужие данные не применяем — сначала отправим свои.
      if (pending() && !force) return true;
      const prev = s.db;
      s.version = j.version; s.mode = j.mode; s.db = j.db;
      dbRef.current = j.db; setDb(j.db);
      replaceExtra(j.extra); s.extra = getExtra();
      announce(prev, j.db);
      // База только что создана: данные модулей заполняет руководитель (чистые или демонстрационные).
      if (!j.extra && LEADERS.includes(j.me.role) && attempt === 0) {
        const init = j.mode === "demo" ? demoExtra() : emptyExtra();
        await api("/api/state", { target: "extra", init }).catch(() => {});
        force = true;
        continue;
      }
      setPhase("ready");
      return true;
    }
    return false;
  }, [announce, pending, signedOut]);

  /** Отправить несохранённые изменения на сервер. */
  const push = useCallback(async () => {
    const s = sync.current;
    if (s.inflight || !s.db) return;
    const curDb = dbRef.current, curEx = getExtra();
    const dbOps: Op[] = diff(s.db as unknown as Record<string, unknown>, curDb as unknown as Record<string, unknown>);
    const exOps: Op[] = s.extra && curEx ? diff(s.extra as unknown as Record<string, unknown>, curEx as unknown as Record<string, unknown>) : [];
    if (!dbOps.length && !exOps.length) { s.db = curDb; if (curEx) s.extra = curEx; return; }
    s.inflight = true;
    try {
      if (dbOps.length) { const r = await api("/api/state", { target: "db", ops: dbOps }); if (r.status === 401) { s.inflight = false; signedOut(false); return; } if (!r.ok) throw new Error(String(r.status)); }
      if (exOps.length) { const r = await api("/api/state", { target: "extra", ops: exOps }); if (!r.ok) throw new Error(String(r.status)); }
      s.db = curDb; if (curEx) s.extra = curEx;
      setOnline(true);
    } catch { setOnline(false); }
    finally { s.inflight = false; }
    await pull();
  }, [pull, signedOut]);

  // Изменения отправляются через 0,4 с после последней правки.
  useEffect(() => {
    if (phase !== "ready" || !pending()) return;
    const t = setTimeout(() => { void push(); }, 400);
    return () => clearTimeout(t);
  }, [db, extraTick, phase, push, pending]);

  // Первый запуск: кто вошёл и нужна ли первичная настройка.
  const boot = useCallback(async () => {
    try {
      const r = await api<{ setup: boolean; school: string; user: AppUser | null }>("/api/auth/status");
      if (!r.ok) throw new Error(String(r.status));
      setOnline(true);
      setNeedsSetup(r.data.setup);
      setDb((d) => ({ ...d, settings: { ...d.settings, school: r.data.school } }));
      if (r.data.user) { setMe(r.data.user); if (await pull(true)) return; }
      setPhase((p) => (p === "ready" ? p : "auth"));
    } catch { setPhase("down"); }
  }, [pull]);
  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => { void boot(); }, 0);
    return () => clearTimeout(t);
  }, [hydrated, boot]);

  // Опрос сервера каждые 3 секунды; экран «Сервер недоступен» повторяет попытку сам.
  useEffect(() => {
    if (phase === "down") { const t = setInterval(() => { void boot(); }, 5000); return () => clearInterval(t); }
    if (phase !== "ready") return;
    const t1 = setInterval(() => { if (pending()) void push(); else void pull(); }, 3000);
    // Приложение не перезагружали после полуночи (компьютер охраны): начинаем новый учебный день.
    const t2 = setInterval(() => { if (isoLocal(new Date()) !== TODAY && !pending()) window.location.reload(); }, 60000);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, [phase, pull, push, boot, pending]);

  // Предупреждение при закрытии вкладки с неотправленными изменениями.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (pending()) e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [pending]);

  /* ---------- вход и пароли ---------- */
  const login = useCallback<Ctx["login"]>(async (email, password) => {
    try {
      const r = await api<{ user?: AppUser; error?: string }>("/api/auth/login", { email, password });
      if (!r.ok || !r.data.user) return r.data.error ?? "Не удалось войти";
      setMe(r.data.user);
      await pull(true);
      return null;
    } catch { return "Сервер недоступен. Проверьте подключение к сети школы"; }
  }, [pull]);
  const logout = useCallback(() => {
    void api("/api/auth/logout", {}).catch(() => {});
    signedOut(false);
  }, [signedOut]);
  const setupAdmin = useCallback<Ctx["setupAdmin"]>(async (p) => {
    try {
      const r = await api<{ user?: AppUser; error?: string }>("/api/auth/setup", p);
      if (!r.ok || !r.data.user) return r.data.error ?? "Не удалось сохранить";
      setNeedsSetup(false); setMe(r.data.user);
      await pull(true);
      return null;
    } catch { return "Сервер недоступен"; }
  }, [pull]);
  const setUserPassword = useCallback<Ctx["setUserPassword"]>(async (userId, password, mustChange = true) => {
    try {
      // Новый пользователь мог ещё не дойти до сервера — сначала отправляем несохранённые изменения.
      for (let i = 0; i < 10 && pending(); i++) { await push(); if (pending()) await new Promise((r) => setTimeout(r, 300)); }
      const r = await api<{ error?: string }>("/api/auth/password", { userId, password, mustChange });
      if (!r.ok) return r.data.error ?? "Не удалось сохранить пароль";
      await pull(true);
      return null;
    } catch { return "Сервер недоступен"; }
  }, [pull, push, pending]);
  const changePassword = useCallback<Ctx["changePassword"]>(async (current, password) => {
    try {
      const r = await api<{ error?: string }>("/api/auth/password", { current, password });
      if (!r.ok) return r.data.error ?? "Не удалось сохранить пароль";
      await pull(true);
      return null;
    } catch { return "Сервер недоступен"; }
  }, [pull]);

  useEffect(() => { if (hydrated) try { localStorage.setItem("schoolos:sidebar", sidebarCollapsed ? "1" : "0"); } catch { /* */ } }, [sidebarCollapsed, hydrated]);
  useEffect(() => { if (hydrated) try { localStorage.setItem("schoolos:lang", lang); } catch { /* */ } }, [lang, hydrated]);

  /* ---------- действия с данными (изменения уходят на сервер автоматически) ---------- */
  const stats = useMemo(() => computeStats(db), [db]);
  const patch = useCallback((fn: (d: DB) => DB) => setDb((d) => fn(d)), []);
  const upsert = useCallback<Ctx["upsert"]>((c, item: { id: string }) => setDb((d) => {
    const arr = d[c] as unknown as { id: string }[];
    const i = arr.findIndex((x) => x.id === item.id);
    const next = i >= 0 ? arr.map((x, k) => (k === i ? item : x)) : [item, ...arr];
    return { ...d, [c]: next };
  }), []);
  const remove = useCallback<Ctx["remove"]>((c, id) => setDb((d) => ({ ...d, [c]: (d[c] as unknown as { id: string }[]).filter((x) => x.id !== id) })), []);

  const simulatePass = useCallback<Ctx["simulatePass"]>((studentId, forceType, viaPickup) => {
    // Ручная регистрация охраной: карта забыта, терминал не распознал лицо, выдача ребёнка на посту.
    const s = studentId ? db.students.find((x) => x.id === studentId) : undefined;
    if (!s) return null;
    if (s.blocked) { toast(`Доступ запрещён: карта ${s.rfid} заблокирована`, "error", s.last + " " + s.first); return null; }
    if (s.status !== "active") { toast(`Проход запрещён: ${s.last} ${s.first} — ${s.status === "transferred" ? "переведён из школы" : "обучение приостановлено"}`, "error"); return null; }
    const type: "in" | "out" = forceType ?? (s.today.state === "in" ? "out" : "in");
    if (type === "out" && s.pickupOnly && !viaPickup) { toast(`Выход заблокирован: ${s.last} ${s.first} отдают только доверенному лицу`, "error", "Выдача — через пост охраны по коду родителя или после звонка"); return null; }
    const time = `${nowHM()}:${String(new Date().getSeconds()).padStart(2, "0")}`;
    setDb((x) => applyPass(x, s.id, type, MANUAL_GATE.id, today(), time));
    setUnread((u) => u + 1);
    toast(type === "in" ? `Вход: ${s.last} ${s.first}` : `Выход: ${s.last} ${s.first}`, "success", `${MANUAL_GATE.name} · ${time.slice(0, 5)} · уведомление родителю поставлено в очередь`);
    return { student: s, type };
  }, [db, toast]);

  const addPayment = useCallback<Ctx["addPayment"]>((p) => {
    const T = today(), stamp = Date.now();
    // Номер квитанции уникален и при одновременной работе нескольких касс.
    const rc = `RC-${T.slice(2, 4)}${T.slice(5, 7)}-${String(stamp).slice(-7)}`;
    const t: Txn = { id: `TX-${stamp}`, studentId: p.studentId, amount: p.amount, date: T, time: nowHM(), method: p.method, kind: p.kind ?? "tuition", note: p.note || `Оплата обучения, ${monthLabel()}`, receipt: rc, by: me ? `${me.name} (касса)` : "Касса" };
    setDb((d) => {
      const s = d.students.find((x) => x.id === p.studentId);
      const students = d.students.map((x) => {
        if (x.id !== p.studentId) return x;
        if (t.kind === "refund") { const paid = Math.max(0, x.paid - p.amount); return { ...x, paid, payStatus: payStatusFor(x, paid) }; }
        // Оплата питания и прочие платежи не влияют на статус оплаты обучения.
        if (t.kind !== "tuition") return { ...x, lastPay: T };
        const paid = x.paid + p.amount;
        return { ...x, paid, payStatus: payStatusFor(x, paid), lastPay: T };
      });
      const g0 = s?.guardians.find((g) => g.primary) ?? s?.guardians[0];
      const n: Notification[] = g0 ? [{ id: `N-${stamp}P`, studentId: p.studentId, kind: t.kind === "refund" ? "Возврат" : "Оплата получена", channel: "telegram", date: T, time: nowHM(), status: "pending", to: g0.phone, text: t.kind === "refund" ? `Возврат ${p.amount.toLocaleString("ru-RU")} UZS оформлен. Документ ${rc}.` : `Оплата ${p.amount.toLocaleString("ru-RU")} UZS получена. Квитанция ${rc}. Спасибо!` }] : [];
      return { ...d, students, txns: [t, ...d.txns], notifications: [...n, ...d.notifications] };
    });
    return t;
  }, [me]);

  const saveAttendance = useCallback<Ctx["saveAttendance"]>((key, map, meta) => {
    setDb((d) => ({ ...d, att: { ...d.att, [key]: map }, attLog: [{ id: `AL-${Date.now()}`, date: today(), time: nowHM(), user: me?.name ?? "—", classId: meta.classId, subjectId: meta.subjectId, text: meta.text }, ...d.attLog] }));
  }, [me]);

  const retryNotification = useCallback((id: string) => {
    setDb((d) => ({ ...d, notifications: d.notifications.map((n) => (n.id === id ? { ...n, status: "pending" as const } : n)) }));
    toast("Поставлено в очередь на повторную отправку", "info");
  }, [toast]);
  /** Турникет без IP — отметка вручную «работает / не работает». Терминал с IP — немедленная проверка связи (сервер проверяет и сам каждые 30 с). */
  const toggleGate = useCallback((id: string) => {
    const g = db.gates.find((x) => x.id === id);
    if (g?.ip) {
      fetch(`/api/hik/ping?ip=${encodeURIComponent(g.ip)}`, { cache: "no-store" }).then((r) => r.json()).then((j: { ok: boolean; ms?: number }) => {
        setDb((d) => ({ ...d, gates: d.gates.map((x) => (x.id === id ? { ...x, online: j.ok, lastPing: j.ok ? nowHM() : x.lastPing } : x)) }));
        toast(j.ok ? `${g.name}: на связи` : `${g.name}: нет связи`, j.ok ? "success" : "error", j.ok ? `Ответ за ${j.ms} мс · ${g.ip}` : `Проверьте питание и сетевой кабель терминала ${g.ip}`);
      }).catch(() => toast("Сервер приложения недоступен", "error"));
      return;
    }
    setDb((d) => ({ ...d, gates: d.gates.map((x) => (x.id === id ? { ...x, online: !x.online, lastPing: nowHM() } : x)) }));
  }, [db.gates, toast]);

  const generateKitchenPlan = useCallback(() => {
    setDb((d) => {
      const prepared: Record<string, number> = {};
      d.classes.forEach((c) => { prepared[c.id] = d.students.filter((s) => s.classId === c.id && mealEntitled(s)).length; });
      return { ...d, kitchen: { ...d.kitchen, prepared, planGeneratedAt: nowHM() } };
    });
  }, []);

  const setLang = useCallback((l: Lang) => setLangS(l), []);
  const markRead = useCallback(() => setUnread(0), []);
  const refresh = useCallback(() => { void pull(true); }, [pull]);

  const value: Ctx = { db, stats, role, me: phase === "ready" ? me : null, needsSetup, online, login, logout, setupAdmin, setUserPassword, changePassword, lang, setLang, hydrated, toasts, toast, dismissToast, upsert, remove, patch, simulatePass, addPayment, saveAttendance, retryNotification, toggleGate, generateKitchenPlan, unread, markRead, sidebarCollapsed, setSidebarCollapsed, refresh };
  if (!hydrated || phase === "boot") return <C.Provider value={value}><BootScreen /></C.Provider>;
  if (phase === "down") return <C.Provider value={value}><DownScreen retry={() => { void boot(); }} /></C.Provider>;
  return (
    <C.Provider value={value}>
      {children}
      {!online && phase === "ready" && <div role="status" className="fixed bottom-4 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-bad px-4 py-2 text-sm font-medium text-white shadow-lg">Нет связи с сервером — изменения будут сохранены, когда связь восстановится</div>}
    </C.Provider>
  );
}
